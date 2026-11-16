import test from 'node:test';
import assert from 'node:assert/strict';
import {apply, validate, report} from './domain.mjs';
import {upgradeOrganisation, upgradeFinancialCategories} from './organisation.mjs';
import {emptyHangar, categoryAmounts, spendingReport} from './spending.mjs';
import {pack, unpack} from './backup.mjs';
import {splitSeekerPropSet} from './inventory-cleanup.mjs';
const base=()=>upgradeOrganisation(emptyHangar());
const item=()=>({id:'motor',name:'Motor',category:'Electronics',available:0,availableUsed:0,installed:{},consumed:0,removed:0,compatible:[],assignment:{type:'shared'}});
const order=()=>({id:'order',date:'2026-11-15',supplier:'Shop',shipping:0,discount:0,refunds:[],priceMode:'itemised',lines:[{lineId:'line',name:'Motor',category:'Electronics',qty:2,unit:100,itemId:'motor',stockAction:'receive',stockCondition:'New'}]});
test('editing metadata of an archived receipt preserves stock, while new receipts remain blocked',()=>{
 let s=base();s.items.push(item());s=apply(s,{type:'purchaseV2',value:order()});s.items[0].archived=true;
 const p=structuredClone(s.purchases[0]);p.notes='Corrected reference';
 const next=apply(s,{type:'purchaseV2',value:p});assert.deepEqual(next.items,s.items);assert.equal(next.purchases[0].notes,p.notes);
 p.lines[0].qty++;assert.throws(()=>apply(s,{type:'purchaseV2',value:p}),/active|archived/);
});
test('custom category names matching object properties retain all money through backup',async()=>{
 const s=base();s.spendingCategoryCatalog.push({id:'custom',name:'constructor',archived:false});
 const p=order();delete p.lines[0].itemId;delete p.lines[0].stockAction;p.lines[0].reportingCategory='constructor';p.lines.push({name:'Other item',category:'Other',qty:1,unit:100,reportingCategory:'Other'});s.purchases.push(p);
 assert.deepEqual(categoryAmounts(p),{constructor:200,Other:100});
 assert.equal(spendingReport(s,{category:'constructor'}).reduce((n,e)=>n+e.value,0),200);
 assert.equal((await unpack(await pack(s))).summary.spend,300);
});
test('renaming Unallocated is not reversed or duplicated during opening',()=>{
 let s=base();const c=s.spendingCategoryCatalog.find(c=>c.name==='Unallocated');
 s=apply(s,{type:'category',scope:'spending',action:'rename',id:c.id,name:'unallocated'});
 assert.equal(upgradeFinancialCategories(s),s);validate(s);
});
test('explicit migration accepts a valid legacy backup without catalogues or projects',async()=>{
 const old={version:1,aircraft:[],items:[],purchases:[],activity:[],references:[],importNotes:[]};
 const b=await unpack(old);assert.equal(b.data.organisationRevision,undefined);
 const n=apply(b.data,{type:'migrateCategories',confirmed:true,purchases:{},reservations:{}});
 assert.equal(n.categoryWorkflowRevision,1);assert.ok(n.spendingCategoryCatalog.length);assert.deepEqual(n.items,[]);
});
test('new purchase receipt for a replacement set is never silently split by legacy cleanup',()=>{
 const s=base();s.aircraft.push({id:'seeker',name:'Seeker 3'});s.items.push({...item(),id:'new-set',name:'Seeker 3 replacement propeller set',category:'Propellers',available:1,compatible:['seeker']});
 const p=order();p.lines[0]={...p.lines[0],qty:1,itemId:'new-set',receipt:{itemId:'new-set',qty:1,condition:'New'}};s.purchases.push(p);
 assert.equal(splitSeekerPropSet(s),s);
});
test('invalid installed and return containers cannot pass backup validation',async()=>{
 const s=base();s.items.push({...item(),installed:[]});await assert.rejects(pack(s),/installed/i);
 const valid=base(),p=order();p.lines[0].stockAction='none';delete p.lines[0].itemId;p.refunds=[{id:'bad',date:'2026-11-15',amount:1,returns:[]}];valid.purchases=[p];await assert.rejects(pack(valid),/returned/i);
});

test('server manifest checks reject invalid timestamps, inline v2 images',async()=>{
 const {validateManifest,restoreManifest,sha}=await import('./backup.mjs');
 const sign=async m=>{delete m.checksum;m.checksum=await sha(JSON.stringify(m));return m;};
 const b=await pack(base());let m=restoreManifest(b);m.createdAt='not a date';
 await assert.rejects(validateManifest(await sign(m)),/timestamp/);
 m=restoreManifest(b);m.data.aircraft.push({id:'photo',name:'Photo',photo:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI\/ScLbtAAAAABJRU5ErkJggg=='});
 const {summary}=await import('./backup.mjs');m.summary=summary(m.data);
 await assert.rejects(validateManifest(await sign(m)),/manifest/);
});
test('complete backup budget counts every photo envelope exactly',async()=>{
 const {completeBackupBytes,restoreManifest}=await import('./backup.mjs');
 const s=base();s.aircraft.push({id:'photo',name:'Photo',photo:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI\/ScLbtAAAAABJRU5ErkJggg=='});
 const b=await pack(s);assert.equal(completeBackupBytes(restoreManifest(b)),Buffer.byteLength(JSON.stringify(b)));
});
test('successive penny refunds cannot over-refund one historical target',()=>{
 const s=base();s.aircraft=[{id:'a',name:'A'},{id:'b',name:'B'}];
 const p=order();p.lines=[{name:'Bundle',category:'Other',qty:1,unit:2}];p.allocations=[{target:'a',amount:1},{target:'b',amount:1}];p.refunds=[{id:'r1',amount:1,date:'2026-11-16'},{id:'r2',amount:1,date:'2026-11-17'}];s.purchases=[p];
 for(const aircraft of ['a','b'])assert.equal(spendingReport(s,{aircraft}).reduce((n,e)=>n+e.value,0),0);
});
test('reserved object-property identifiers cannot silently discard an installation',()=>{
 const s=base();s.aircraft=[{id:'__proto__',name:'Invalid ID aircraft'}];s.items=[{...item(),available:1}];
 assert.throws(()=>apply(s,{type:'stock',action:'install',id:'motor',aircraft:'__proto__',qty:1}),/identifier/i);
});

test('legacy category report consumes remaining pennies even with a date filter',()=>{
 const p=order();p.lines=[{name:'A',category:'A',qty:1,unit:1},{name:'B',category:'B',qty:1,unit:1}];
 p.refunds=[{id:'one',date:'2026-11-16',amount:1},{id:'two',date:'2026-11-17',amount:1}];
 for(const category of ['A','B'])assert.equal(report({purchases:[p]},{category}).reduce((n,e)=>n+e.value,0),0);
 assert.equal(report({purchases:[p]},{category:'B',from:'2026-11-17'})[0].value,-1);
});

test('many-photo manifests cannot bypass the complete-file budget through envelope overhead',async()=>{
 const {LIMITS,bytes,backupManifest,completeBackupBytes,validateManifest,sha,photoPath}=await import('./backup.mjs');
 const s=base(),assets={};
 for(let i=0;i<1000;i++){const hash=i.toString(16).padStart(64,'0');s.aircraft.push({id:'a'+i,name:'Photo '+i,photo:photoPath(hash)});assets[hash]=1;}
 const payload=LIMITS.file-bytes(JSON.stringify(s))-65000;
 const keys=Object.keys(assets);keys.forEach((key,i)=>assets[key]=Math.floor(payload/keys.length)+(i<payload%keys.length?1:0));
 const manifest=backupManifest(s,assets);manifest.checksum=await sha(JSON.stringify(manifest));
 assert.ok(bytes(JSON.stringify(s))+64000+payload<=LIMITS.file,'previous allowance accepts this manifest');
 assert.ok(completeBackupBytes(manifest)>LIMITS.file,'actual envelopes exceed the file budget');
 await assert.rejects(validateManifest(manifest),/limits/);
});
