import {canonical,checkEdit} from '../../../lib/edit-guard.mjs';
import {commitOperation} from '../../../lib/operation.mjs';
import {sha} from '../../../lib/backup.mjs';
import {recordStockHistory} from '../../../lib/stock.mjs';
import {readState,saveState,body} from '../../../lib/storage';
import {upgradeOrganisation} from '../../../lib/organisation.mjs';
import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { emptyHangar, upgradeSpending } from '../../../lib/spending.mjs';
import { apply, validate, readableActivity } from '../../../lib/domain.mjs';
import { reconcile } from '../../../lib/reconcile.mjs';
import { cleanInventory, splitSeekerPropSet } from '../../../lib/inventory-cleanup.mjs';

export const dynamic = 'force-dynamic';
export const json = (value: unknown, status = 200) =>
 Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });

export async function identity() {
 return await getChatGPTUser() || (import.meta.env.DEV ? { userId: 'local-qa' } : null);
}

function stateResponse(state: any, revision: number, replayed=false, allowContextUndo=false) {
 const { undoId, ...data } = state;
 return json({ data, revision, replayed, canUndo: Boolean(undoId), undoTarget:allowContextUndo&&!replayed?undoId||null:null });
}

async function save(owner:string,revision:number,state:any,snapshotId?:string){return saveState(owner,revision,state,{snapshotId});}

export async function row(owner: string) {
 const db = env.DB!;
 const select = db.prepare('SELECT * FROM hangars WHERE owner=?').bind(owner);
 let current = await select.first<any>();
 if (!current) {
  await db.prepare('INSERT OR IGNORE INTO hangars (owner,data,revision) VALUES (?,?,0)')
   .bind(owner, JSON.stringify({...upgradeOrganisation(emptyHangar()),categoryWorkflowRevision:1})).run();
  current = await select.first<any>();
 }
 for (let attempt = 0; current && attempt < 4; attempt++) {
  const before = await readState(current);
  if(current.preserve_data||before.activity?.some((entry:any)=>!readableActivity(entry)))return {data:before,revision:current.revision};
  const data = splitSeekerPropSet(upgradeOrganisation(upgradeSpending(cleanInventory(reconcile(before)))));
  if (data === before) return { data, revision: current.revision };
  if (!before.inventoryCleanupRevision) delete data.undoId;
  if (await save(owner, current.revision, data, crypto.randomUUID())) {
   return { data, revision: current.revision + 1 };
  }
  current = await select.first<any>();
 }
 throw Error('Your hangar changed while opening. Reload to try again.');
}

export async function GET() {
 const user = await identity();
 if (!user) return json({ error: 'Sign in to open your hangar' }, 401);
 try {
  const { data, revision } = await row(user.userId);
  return stateResponse(data, revision);
 } catch (error) {
  return json({error:error instanceof Error?error.message:'Unable to load your hangar. Please retry.'},503);
 }
}

export async function POST(request: Request) {
 const user = await identity();
 if (!user) return json({ error: 'Sign in required' }, 401);
 const origin = request.headers.get('origin');
 if (origin && new URL(origin).host !== new URL(request.url).host) {
  return json({ error: 'Invalid origin' }, 403);
 }
 try {
  const raw = await body(request,2000000);
  
  const { revision, command, operationId } = JSON.parse(raw);
  const owner = user.userId;
  if(typeof operationId!=='string'||!operationId.match(/^[a-zA-Z0-9-]{16,100}$/))return json({error:'Reload the app before saving: a stable operation ID is required.'},400);
  if(command.type==='restore')return json({error:'Use Settings → Restore backup.'},400);
  const result=await commitOperation({id:operationId,digest:await sha(canonical(command)),revision,
   lookup:async(id:string)=>env.DB!.prepare('SELECT digest FROM hangar_operations WHERE owner=? AND id=?').bind(owner,id).first(),
   read:()=>row(owner),
   execute:async(data:any)=>{
    checkEdit(data,command,true);
    let next,snapshotId;
    if(command.type==='undo'){
     if(command.target!==undefined&&command.target!==data.undoId)throw Error('A later change replaced this undo target. No action was reversed.');
     if(!data.undoId)throw Error('There is no action to undo.');
     const snapshot=await env.DB!.prepare('SELECT * FROM hangar_revisions WHERE owner=? AND id=?').bind(owner,data.undoId).first<any>();
     if(!snapshot)throw Error('The previous action is unavailable.');
     next=validate(await readState(snapshot));recordStockHistory(data,next,{type:'undo'});
    }else{next=apply(data,command);if(command.type==='stock'&&command.action==='install')next.stockHistory.at(-1).operationId=operationId;snapshotId=crypto.randomUUID();next.undoId=snapshotId;next.inventoryCleanupRevision=data.inventoryCleanupRevision;}
    return {data:next,snapshotId};
   },
   save:(revision:number,prepared:any,operation:any)=>saveState(owner,revision,prepared.data,{snapshotId:prepared.snapshotId,operation})
  });
  return stateResponse(result.data,result.revision,result.replayed,command.type!=='undo');
 } catch (error) {
  return json({ error: error instanceof Error ? error.message : 'Unable to save' }, 400);
 }
}
