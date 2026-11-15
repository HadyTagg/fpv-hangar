import {identity,json,row} from '../state/route';
import {db,bucket,prefix,assetKey,readState,saveState,body,verifyAssets} from '../../../lib/storage';
import {LIMITS,bytes,sha,canonical,summary,photoRefs,validatePhoto,validateBackupState} from '../../../lib/backup.mjs';
export const dynamic='force-dynamic';
const validId=(id:string)=>/^[a-zA-Z0-9-]{16,80}$/.test(id);
async function sessionKey(owner:string,id:string){if(!validId(id))throw Error('Invalid restore session');return (await prefix(owner))+'restores/'+id;}
export async function GET(request:Request){const u=await identity();if(!u)return json({error:'Sign in required'},401);try{const id=new URL(request.url).searchParams.get('recovery');if(id){const r=await db().prepare('SELECT * FROM hangar_revisions WHERE owner=? AND id=?').bind(u.userId,id).first<any>();if(!r)throw Error('Recovery copy not found');return json({data:await readState(r),created:r.created});}const rows=await db().prepare("SELECT id,created,kind,summary FROM hangar_revisions WHERE owner=? ORDER BY CASE WHEN kind='before-restore' THEN 0 ELSE 1 END,created DESC LIMIT 30 OFFSET ?").bind(u.userId,Math.max(0,Math.min(100000,Number(new URL(request.url).searchParams.get('offset'))||0))).all();return json({copies:rows.results,hasMore:rows.results.length===30,limits:LIMITS});}catch(e:any){return json({error:e.message},400);}}
export async function POST(request:Request){const u=await identity();if(!u)return json({error:'Sign in required'},401);const origin=request.headers.get('origin');if(origin&&new URL(origin).host!==new URL(request.url).host)return json({error:'Invalid origin'},403);try{
 const input=JSON.parse(await body(request,1800000));const {op,id}=input;const key=await sessionKey(u.userId,id);
 const receipt=await db().prepare('SELECT * FROM hangar_restores WHERE owner=? AND id=?').bind(u.userId,id).first<any>();if(receipt)return json({done:true,revision:receipt.revision,recoveryId:receipt.recovery_id});
 if(op==='begin'){
  // Opportunistically discard only expired temporary uploads; never recovery states/photos.
  try{const listing=await bucket().list({prefix:(await prefix(u.userId))+'restores/',limit:1000});const expired=listing.objects.filter(o=>o.uploaded.getTime()<Date.now()-86400000).map(o=>o.key);if(expired.length)await bucket().delete(expired);}catch{console.warn('Temporary upload cleanup deferred.');}

  const m=input.manifest,{checksum,...unsigned}=m;if(m.format!=='fpv-hangar'||m.formatVersion!==2||await sha(JSON.stringify(unsigned))!==checksum)throw Error('Backup manifest integrity check failed');
  validateBackupState(m.data);if(bytes(JSON.stringify(m.data))>LIMITS.records)throw Error('Records exceed the 1.5 MB limit');
  if(JSON.stringify(photoRefs(m.data))!==JSON.stringify(Object.keys(m.assets).sort()))throw Error('Photo manifest does not match records');let size=bytes(JSON.stringify(m));for(const[h,n]of Object.entries(m.assets)){if(!/^[a-f0-9]{64}$/.test(h)||!Number.isSafeInteger(n)||Number(n)<=0||Number(n)>LIMITS.asset)throw Error('Invalid photo size');size+=Number(n);}if(size>LIMITS.file)throw Error('Backup exceeds 64 MB');
  if(JSON.stringify(summary(m.data))!==JSON.stringify(m.summary))throw Error('Record totals failed verification');
  const current=await row(u.userId);if(current.revision!==input.revision)return json({error:'Another window changed your hangar. Reload and review the preview again.'},409);
  const old=await bucket().get(key);if(old){const existing:any=await old.json();if(existing.manifest.checksum!==m.checksum||existing.revision!==input.revision)throw Error('Restore session mismatch; choose the backup again');}else await bucket().put(key,JSON.stringify({manifest:m,revision:input.revision,expires:Date.now()+86400000}));
  return json({ready:true});
 }
 const object=await bucket().get(key);if(!object)throw Error('Restore session expired. Select your backup again.');const session:any=await object.json();if(session.expires<Date.now())throw Error('Restore session expired. Select your backup again.');
 if(op==='chunk'){
  const expected=session.manifest.assets[input.hash];if(!expected||!Number.isInteger(input.index)||input.index<0||input.index>=Math.ceil(expected/LIMITS.chunk))throw Error('Invalid photo chunk');
  const expectedSize=Math.min(LIMITS.chunk,expected-input.index*LIMITS.chunk);if(typeof input.value!=='string'||bytes(input.value)!==expectedSize)throw Error('Incomplete photo chunk');
  await bucket().put(key+'/'+input.hash+'/'+input.index,input.value);return json({received:true});
 }
 if(op!=='commit')throw Error('Unknown backup operation');
 const current=await row(u.userId);if(current.revision!==session.revision)return json({error:'Your records changed during upload. Nothing was replaced. Reload and review again.'},409);
 for(const[h,n]of Object.entries(session.manifest.assets)){
  const stored=await bucket().get(await assetKey(u.userId,h));if(stored){const value=await stored.text();if(bytes(value)!==n||await sha(value)!==h)throw Error('A stored photo failed verification. Retry with a complete backup.');continue;}
  let value='';for(let i=0;i<Math.ceil(Number(n)/LIMITS.chunk);i++){const c=await bucket().get(key+'/'+h+'/'+i);if(!c)throw Error('Upload was interrupted. Press Retry restore to send the missing data.');value+=await c.text();}
  validatePhoto(value);if(bytes(value)!==n||await sha(value)!==h)throw Error('Photo integrity check failed. Retry with the original backup.');await bucket().put(await assetKey(u.userId,h),value);
 }
 const next=session.manifest.data;validateBackupState(next);await verifyAssets(u.userId,next);if(JSON.stringify(summary(next))!==JSON.stringify(session.manifest.summary))throw Error('Totals changed during validation');
 // Compare data, not the backup creation timestamp, to avoid reapplying the same state.
 const compare=(s:any)=>{const {undoId,...rest}=s;return canonical(rest);};if(await sha(compare(next))===await sha(compare(current.data)))return json({error:'This backup already matches your current records. No restoration is needed.'},409);
 const recoveryId=crypto.randomUUID();delete next.undoId;
 try{if(!await saveState(u.userId,session.revision,next,{snapshotId:recoveryId,kind:'before-restore',beforeSummary:summary(current.data),restoreId:id,digest:session.manifest.checksum,preserve:1}))return json({error:'Concurrent change detected. Nothing was replaced. Reload and review again.'},409);}catch(e){const done=await db().prepare('SELECT * FROM hangar_restores WHERE owner=? AND id=?').bind(u.userId,id).first<any>();if(done)return json({done:true,revision:done.revision,recoveryId:done.recovery_id});throw e;}
 // Staging is disposable after the receipt and atomic commit exist. Recovery data is never deleted here.
 try{const staged=[key];for(const[h,n]of Object.entries(session.manifest.assets))for(let i=0;i<Math.ceil(Number(n)/LIMITS.chunk);i++)staged.push(key+'/'+h+'/'+i);await bucket().delete(staged);}catch{console.warn('Restore completed; temporary upload cleanup will be retried later.');}
 // Immutable R2 data was fully validated before the single transactional pointer switch.
 return json({done:true,revision:session.revision+1,recoveryId,verified:summary(next)});
 }catch(e:any){return json({error:e.message||'Restore failed. Current records have not been replaced; retry or use another backup.'},400);}}
