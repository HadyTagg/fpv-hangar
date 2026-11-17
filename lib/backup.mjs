import {readableActivity,validate,net,total,owned} from './domain.mjs';
import {categoryAmounts} from './spending.mjs';
import {refundShares} from './category-spending.mjs';
export const LIMITS={records:1500000,manifest:1700000,asset:8000000,file:64000000,chunk:500000};
export const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const bytes=s=>new TextEncoder().encode(s).length;
export const photoPath=h=>'/api/photos/'+h;
export const photoHash=s=>typeof s==='string'&&/^\/api\/photos\/[a-f0-9]{64}$/.test(s)?s.slice(-64):null;
export async function sha(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
export function walkPhotos(value,fn){if(!value||typeof value!=='object')return;for(const k of Object.keys(value)){if(k==='photo'&&typeof value[k]==='string'&&value[k])fn(value,k);else walkPhotos(value[k],fn);}}
export function photoRefs(s){const out=new Set();walkPhotos(s,(o,k)=>{const h=photoHash(o[k]);if(h)out.add(h);});return [...out].sort();}
export function validatePhoto(s){if(typeof s!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s)||bytes(s)>LIMITS.asset)throw Error('Photo must be a PNG, JPEG or WebP, no larger than 8 MB encoded. Upload the original again if needed.');const base=s.split(',')[1];if(base.length%4)throw Error('Damaged image encoding');const b=atob(base.slice(0,32));if(!(b.startsWith('\x89PNG\r\n\x1a\n')||b.startsWith('\xff\xd8\xff')||b.startsWith('RIFF')&&b.slice(8,12)==='WEBP'))throw Error('Damaged image header');}
export function summary(s){const categories=Object.create(null);let gross=0,refunds=0;for(const p of s.purchases){gross+=total(p);for(const [k,v] of Object.entries(categoryAmounts(p)))categories[k]=(categories[k]||0)+v;for(const shares of refundShares(p))for(const[k,v]of Object.entries(shares))categories[k]=(categories[k]||0)-v;refunds+=p.refunds.reduce((a,r)=>a+r.amount,0);}const spend=s.purchases.reduce((a,p)=>a+net(p),0);if(gross-refunds!==spend||Object.values(categories).reduce((a,v)=>a+v,0)!==spend)throw Error('Financial totals do not reconcile');return {aircraft:s.aircraft.length,items:s.items.length,units:s.items.reduce((a,i)=>a+owned(i),0),purchases:s.purchases.length,refunds:s.purchases.reduce((a,p)=>a+p.refunds.length,0),gross,refunded:refunds,spend,categories:Object.fromEntries(Object.entries(categories).sort()),photos:(()=>{const values=new Set();walkPhotos(s,(o,k)=>values.add(o[k]));return values.size;})()};}
// Add only missing schema defaults. Never run historical stock/category cleanup on a restore.
export function validateBackupState(s){
 if(!s||typeof s!=='object')throw Error('Invalid backup records');
 const safe=(o,depth=0)=>{if(depth>60)throw Error('Backup nesting is too deep');if(o&&typeof o==='object'){for(const k of Object.keys(o)){if(['__proto__','constructor','prototype'].includes(k))throw Error('Unsafe backup key');safe(o[k],depth+1);}}};safe(s);
 if(Array.isArray(s.items))for(const i of s.items)if(i.availableUsed===undefined)i.availableUsed=i.condition==='Used'?i.available:0;
 validate(s);
 const bad=s.activity.findIndex(entry=>!readableActivity(entry));
 if(bad>=0)throw Error(`Recent activity entry ${bad+1} has an invalid ID, description or date. Choose an intact backup.`);
 for(const i of s.items){if(i.assignment){const a=i.assignment;if(!['shared','unallocated','aircraft','project'].includes(a.type)||a.type==='aircraft'&&!s.aircraft.some(x=>x.id===a.id)||a.type==='project'&&!(s.projects||[]).some(x=>x.id===a.id))throw Error('Invalid stock reservation');}}
 if(s.spendingCategoryCatalog){const ids=new Set();for(const c of s.spendingCategoryCatalog){if(!c.id||ids.has(c.id)||typeof c.name!=='string'||!c.name.trim())throw Error('Invalid spending category');ids.add(c.id);}}
 walkPhotos(s,(o,k)=>{if(!photoHash(o[k]))validatePhoto(o[k]);});
 summary(s);return s;
}
/** @param {any} state @param {(hash:string)=>Promise<string>} readPhoto */
export async function pack(state,readPhoto=async(hash)=>{throw Error('Photo unavailable')}){
 const data=structuredClone(state);delete data.undoId;const assets={};const jobs=[];walkPhotos(data,(o,k)=>jobs.push([o,k,o[k]]));
 for(const[o,k,v]of jobs){const h=photoHash(v);const value=h?(assets[h]||await readPhoto(h)):v;validatePhoto(value);const digest=await sha(value);if(h&&digest!==h)throw Error('Stored photo failed its integrity check');assets[digest]=value;o[k]=photoPath(digest);}
 validateBackupState(data);const recordText=JSON.stringify(data);if(bytes(recordText)>LIMITS.records)throw Error('Records exceed the 1.5 MB safety limit (photos are stored separately).');
 const assetsInfo=Object.fromEntries(Object.keys(assets).sort().map(h=>[h,bytes(assets[h])]));
 const manifest=backupManifest(data,assetsInfo);
 if(bytes(JSON.stringify(manifest))>LIMITS.manifest)throw Error('Backup index exceeds the supported 1.7 MB metadata limit. Nothing was changed.');
 const checksum=await sha(JSON.stringify(manifest));const backup={...manifest,checksum,photos:assets};if(bytes(JSON.stringify(backup))>LIMITS.file)throw Error('Backup exceeds the supported 64 MB file limit. Nothing has been changed.');return backup;
}
// The browser and API must accept the same manifest, even for direct API callers.
export async function validateManifest(manifest){
 if(!manifest||manifest.format!=='fpv-hangar'||manifest.formatVersion!==2)throw Error('Unsupported backup version. Update FPV Hangar before restoring.');
 const {checksum,...unsigned}=manifest;
 if(!checksum||await sha(JSON.stringify(unsigned))!==checksum)throw Error('Backup integrity check failed. Use an intact copy.');
 if(typeof manifest.createdAt!=='string'||!Number.isFinite(Date.parse(manifest.createdAt)))throw Error('Invalid backup timestamp');
 if(!manifest.assets||typeof manifest.assets!=='object'||Array.isArray(manifest.assets))throw Error('Invalid photo manifest');
 validateBackupState(manifest.data);
 // V2 data references photos by hash; inline photos belong to legacy JSON only.
 let inline=false;walkPhotos(manifest.data,(o,k)=>{if(!photoHash(o[k]))inline=true;});
 if(inline||JSON.stringify(photoRefs(manifest.data))!==JSON.stringify(Object.keys(manifest.assets).sort()))throw Error('Photo manifest does not match records');
 for(const [hash,n] of Object.entries(manifest.assets))if(!/^[a-f0-9]{64}$/.test(hash)||!Number.isSafeInteger(n)||n<=0||n>LIMITS.asset)throw Error('Invalid photo size');
 if(JSON.stringify(summary(manifest.data))!==JSON.stringify(manifest.summary))throw Error('Backup totals or record counts do not match');
 if(bytes(JSON.stringify(unsigned))>LIMITS.manifest||bytes(JSON.stringify(manifest.data))>LIMITS.records||completeBackupBytes(manifest)>LIMITS.file)throw Error('Backup exceeds supported limits');
 return manifest;
}
// Data URLs contain ASCII without JSON escapes. Count the exact envelopes as well
// as their payloads, without ever assembling a photo-heavy backup in a Worker.
export function completeBackupBytes(manifest){
 return bytes(JSON.stringify({...manifest,photos:Object.fromEntries(Object.keys(manifest.assets).map(hash=>[hash,'']))}))+Object.values(manifest.assets).reduce((n,size)=>n+size,0);
}
export function backupManifest(data,assets,createdAt=new Date().toISOString()){
 return {format:'fpv-hangar',formatVersion:2,createdAt,serverHistoryIncluded:false,data,assets,summary:summary(data)};
}
export async function unpack(input){
 if(input?.format==='fpv-hangar'){
  const {photos,...manifest}=input;await validateManifest(manifest);
  const refs=photoRefs(manifest.data);if(JSON.stringify(refs)!==JSON.stringify(Object.keys(photos||{}).sort()))throw Error('Missing or unexpected backup photos');
  for(const h of refs){validatePhoto(photos[h]);if(bytes(photos[h])!==manifest.assets[h]||await sha(photos[h])!==h)throw Error('Photo integrity check failed');}
  if(JSON.stringify(summary(manifest.data))!==JSON.stringify(manifest.summary))throw Error('Backup totals or record counts do not match');
  if(bytes(JSON.stringify(manifest))>LIMITS.manifest||bytes(JSON.stringify(manifest.data))>LIMITS.records||bytes(JSON.stringify(input))>LIMITS.file)throw Error('Backup exceeds supported limits');return input;
 }
 const packed=await pack(input);return {...packed,legacy:true};
}
export function restoreManifest(b){const {photos,legacy,...m}=b;return m;}
