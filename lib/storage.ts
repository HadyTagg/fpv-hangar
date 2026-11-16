import {env} from 'cloudflare:workers';
import {sha,bytes,LIMITS,photoPath,photoRefs,validatePhoto,backupManifest,completeBackupBytes,validateBackupState,walkPhotos} from './backup.mjs';
export const db=()=>env.DB!;
export const bucket=()=>{if(!env.BUCKET)throw Error('Private file storage is unavailable. Please retry later.');return env.BUCKET;};
export const prefix=async(owner:string)=>'hangars/'+await sha(owner)+'/';
export const assetKey=async(owner:string,h:string)=>(await prefix(owner))+'photos/'+h;
export async function readState(row:any){if(!row.object_key)return JSON.parse(row.data);const object=await bucket().get(row.object_key);if(!object)throw Error('Saved records are unavailable. Please retry; do not overwrite them.');const text=await object.text();if(object.customMetadata?.sha256&&await sha(text)!==object.customMetadata.sha256)throw Error('Saved records failed their integrity check. Use a server recovery copy.');return JSON.parse(text);}
export async function currentRow(owner:string){return db().prepare('SELECT * FROM hangars WHERE owner=?').bind(owner).first<any>();}
export async function externalise(owner:string,state:any){const tasks:any[]=[];walkPhotos(state,(o:any,k:string)=>{if(o[k].startsWith('data:'))tasks.push([o,k,o[k]]);});for(const[o,k,value]of tasks){validatePhoto(value);const h=await sha(value);await bucket().put(await assetKey(owner,h),value);o[k]=photoPath(h);}return state;}
export async function writeObject(owner:string,state:any){validateBackupState(state);await externalise(owner,state);const text=JSON.stringify(state);if(bytes(text)>LIMITS.records)throw Error('Records exceed the 1.5 MB safety limit; photos do not count towards this limit.');const assets:Record<string,number>={};for(const h of photoRefs(state)){const asset=await bucket().head(await assetKey(owner,h));if(!asset)throw Error('A referenced photo is missing. Nothing was saved.');assets[h]=asset.size;}
 // Exclude the internal undo pointer just as portable backups do.
 const data={...state};delete data.undoId;const manifest=backupManifest(data,assets);
 if(bytes(JSON.stringify(manifest))>LIMITS.manifest)throw Error('This change would exceed the supported backup index size. Nothing was saved.');
 if(completeBackupBytes({...manifest,checksum:'0'.repeat(64)})>LIMITS.file)throw Error('This change would exceed the supported 64 MB complete-backup limit. Use smaller photos before saving.');const key=(await prefix(owner))+'states/'+crypto.randomUUID();await bucket().put(key,text,{customMetadata:{sha256:await sha(text)}});return key;}
export async function saveState(owner:string,revision:number,state:any,options:any={}){
 const key=await writeObject(owner,state),snapshotId=options.snapshotId||crypto.randomUUID(),created=new Date().toISOString();
 const current=await currentRow(owner);if(!current||current.revision!==revision)return false;
 const statements=[db().prepare('INSERT INTO hangar_revisions(id,owner,data,created,object_key,kind,summary) SELECT ?,owner,data,?,object_key,?,? FROM hangars WHERE owner=? AND revision=?').bind(snapshotId,created,options.kind||'save',options.beforeSummary?JSON.stringify(options.beforeSummary):null,owner,revision)];
 if(options.restoreId)statements.push(db().prepare('INSERT INTO hangar_restores(id,owner,digest,revision,recovery_id) SELECT ?,owner,?,?,? FROM hangars WHERE owner=? AND revision=?').bind(options.restoreId,options.digest,revision+1,snapshotId,owner,revision));
 if(options.operation)statements.push(db().prepare('INSERT INTO hangar_operations(owner,id,digest,revision) SELECT owner,?,?,revision+1 FROM hangars WHERE owner=? AND revision=?').bind(options.operation.id,options.operation.digest,owner,revision));
 statements.push(db().prepare('UPDATE hangars SET data=?,object_key=?,revision=revision+1,preserve_data=? WHERE owner=? AND revision=?').bind('{}',key,options.preserve??current.preserve_data,owner,revision));
 const results=await db().batch(statements);return results.at(-1)!.meta.changes>0;
}
export async function body(request:Request,limit:number){const reader=request.body?.getReader();if(!reader)return '';const chunks:Uint8Array[]=[];let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error('Upload exceeds the supported request size. Use Complete backup / Restore.');}chunks.push(value);}const out=new Uint8Array(size);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.length;}return new TextDecoder('utf-8',{fatal:true}).decode(out);}
