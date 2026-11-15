import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {seed} from '../../../lib/seed.mjs';
import {apply} from '../../../lib/domain.mjs';
import {reconcile} from '../../../lib/reconcile.mjs';
export const dynamic='force-dynamic';
const json=(value:any,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
async function identity(){return await getChatGPTUser()||(import.meta.env.DEV?{userId:'local-qa'}:null)}
async function row(owner:string){
 await env.DB!.prepare('INSERT OR IGNORE INTO hangars (owner,data,revision) VALUES (?,?,0)').bind(owner,JSON.stringify(seed())).run();
 for(let attempt=0;attempt<4;attempt++){
  const r=await env.DB!.prepare('SELECT data,revision FROM hangars WHERE owner=?').bind(owner).first<any>();
  const before=JSON.parse(r.data),data=reconcile(before);
  if(data===before)return r;
  const result=await env.DB!.batch([
   env.DB!.prepare('INSERT INTO hangar_revisions (id,owner,data,created) SELECT ?,owner,data,? FROM hangars WHERE owner=? AND revision=?').bind(crypto.randomUUID(),new Date().toISOString(),owner,r.revision),
   env.DB!.prepare('UPDATE hangars SET data=?,revision=revision+1 WHERE owner=? AND revision=?').bind(JSON.stringify(data),owner,r.revision)
  ]);
  if(result[1].meta.changes)return {data:JSON.stringify(data),revision:r.revision+1};
 }
 throw Error('Your hangar changed during reconciliation. Reload to try again.');
}
export async function GET(){const u=await identity();if(!u)return json({error:'Sign in to open your hangar'},401);const r=await row(u.userId);return json({data:JSON.parse(r.data),revision:r.revision})}
export async function POST(req:Request){const u=await identity();if(!u)return json({error:'Sign in required'},401);if(req.headers.get('origin')&&new URL(req.headers.get('origin')!).host!==new URL(req.url).host)return json({error:'Invalid origin'},403);try{const raw=await req.text();if(raw.length>4000000)return json({error:'Backup is too large'},413);const b=JSON.parse(raw),r=await row(u.userId);if(b.revision!==r.revision)return json({error:'Another window changed your hangar. Reload before saving.'},409);const data=apply(JSON.parse(r.data),b.command);const result=await env.DB!.batch([env.DB!.prepare('INSERT INTO hangar_revisions (id,owner,data,created) SELECT ?,owner,data,? FROM hangars WHERE owner=? AND revision=?').bind(crypto.randomUUID(),new Date().toISOString(),u.userId,r.revision),env.DB!.prepare('UPDATE hangars SET data=?,revision=revision+1 WHERE owner=? AND revision=?').bind(JSON.stringify(data),u.userId,r.revision)]);if(!result[1].meta.changes)return json({error:'Concurrent change detected. Reload and try again.'},409);return json({data,revision:r.revision+1});}catch(e:any){return json({error:e.message||'Unable to save'},400)}}
