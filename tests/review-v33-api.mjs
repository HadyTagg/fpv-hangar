// Run only in the disposable managed local preview, via review-v33.html.
import {pack,unpack,restoreManifest,sha} from '../lib/backup.mjs';
import {net,owned,exportRows} from '../lib/domain.mjs';
import {spendingReport,emptyHangar} from '../lib/spending.mjs';
import {upgradeOrganisation} from '../lib/organisation.mjs';
import {changePreview} from '../lib/change-preview.mjs';
import {saveFeedback} from '../lib/save-feedback.mjs';

export async function verifyApi(log){
 if(location.origin!=='http://127.0.0.1:4173')throw Error('Disposable preview required');
 const equal=(a,b,msg)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(msg||'Unexpected persisted result');};
 const get=async(path='/api/state')=>(await fetch(path)).json();
 async function post(body,path='/api/state'){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return {status:response.status,...await response.json()};
 }
 const unique=crypto.randomUUID();
 const fixture=upgradeOrganisation(emptyHangar());fixture.categoryWorkflowRevision=1;
 fixture.aircraft=[{id:'A',name:'QA aircraft A'},{id:'B',name:'QA aircraft B'}];
 const motor={id:'M',name:'QA motor',assignment:{type:'shared'},available:4,availableUsed:1,installed:{},consumed:0,removed:0,compatible:['A','B'],category:'Electronics'};
 fixture.items=[motor,{...motor,id:'F',name:'QA frame',available:0,availableUsed:0}];fixture.activity=[{id:unique,text:'Fixture',at:new Date().toISOString()}];
 async function restore(data){
  const id=crypto.randomUUID(),manifest=restoreManifest(await unpack(data)),revision=(await get()).revision;
  for(const req of [{op:'begin',manifest,revision,id},{op:'commit',id}]){
   const r=await post(req,'/api/backup');if(r.status!==200)throw Error(r.error);
  }
 }
 await restore(fixture);
 const p={id:'P',categoryAllocations:[{category:'Other',amount:4000}],date:'2026-10-01',supplier:'QA',lines:[{lineId:'l',name:'Motors',qty:4,unit:1000,category:'Electronics',stockAction:'none'}],shipping:0,discount:0,refunds:[]};
 const request=async command=>({operationId:crypto.randomUUID(),revision:(await get()).revision,command});
 async function save(command){
  const req=await request(command),r=await post(req);if(r.status!==200)throw Error(r.error);
  return {req,r,s:(await get()).data};
 }
 async function rejected(command,pattern){
  const before=await get(),r=await post(await request(command));if(r.status===200||!pattern.test(r.error))throw Error('Unexpected acceptance or error: '+r.error);
  equal(await get(),before,'Rejected command changed records or revision');
 }
 const edit=async(value)=>({type:'purchaseV2',value,editGuard:{intent:'edit',original:(await get()).data.purchases.find(p=>p.id===value.id)}});
 const create=value=>({type:'purchaseV2',value,editGuard:{intent:'create'}});
 const link=async ids=>save({type:'linkInventory',id:'P',itemIds:ids,editGuard:{intent:'edit',original:(await get()).data.purchases[0]}});
 const totals=s=>[s.items[0].available,s.items[0].installed.A||0,owned(s.items[0]),s.purchases.reduce((n,p)=>n+net(p),0)];
 await save(create(p));for(const ids of [['M'],[],['M']])equal(totals((await link(ids)).s),[4,0,4,4000]);
 const receive={...p.lines[0],stockAction:'receive',itemId:'M'};
 await rejected(await edit({...p,lines:[receive]}),/already linked/);
 await rejected(await edit({...p,lines:[...p.lines,{...receive,lineId:'new'}]}),/already linked/);
 const mixed=await save(await edit({...p,lines:[...p.lines,{...receive,itemId:'F',lineId:'frame',qty:1,unit:0}]}));
 equal(mixed.s.items[1].available,1);equal(totals(mixed.s),[4,0,4,4000]);log('1 PASS manual links, unlinking, duplicate-receipt rejection and mixed order');
 const b={...p,id:'bundle',priceMode:'combined',lines:[{...p.lines[0],qty:1,unit:3000,name:'Bundle'},{...p.lines[0],qty:1,lineId:'second',stockAction:'link',itemId:'F',name:'Extra',unit:1000}],components:[{lineId:'component',qty:1,itemId:'F',stockAction:'receive',name:'Frame',category:'Electronics'}]};
 await save(create(b));const after=(await get()).data,old=after.purchases[1],v={...old,lines:old.lines.map((l,j)=>j?l:{...l,name:'Corrected description'})},cmd=await edit(v);
 equal(changePreview(after,cmd).spending,0);equal(changePreview(after,cmd).changes,[]);
 const saved=(await save(cmd)).s;equal(saved.purchases[1].lines,v.lines);equal(net(saved.purchases[1]),4000);equal(saved.purchases[1].components,old.components);
 const exported=exportRows(saved,'purchase-lines').filter(row=>row[0]==='bundle');
 equal(exported.map(row=>row.at(-1)),['30.00','10.00','']);equal(exported[1][10],'F');equal(exported[0][7],'40.00');equal(exported[2][5],'');
 const newReceipt={...saved.purchases[1].components[0],lineId:'extra-receipt'};
 await rejected(await edit({...saved.purchases[1],components:[...saved.purchases[1].components,newReceipt]}),/already linked/);
 log('3 PASS both bundle lines, receipt, link and £40 persist and export');
 const damaged=restoreManifest(await pack(saved));damaged.data.activity.push(null);delete damaged.checksum;damaged.checksum=await sha(JSON.stringify(damaged));
 const beforeBad=await get(),copies=await get('/api/backup');
 const bad=await post({op:'begin',id:crypto.randomUUID(),revision:beforeBad.revision,manifest:damaged},'/api/backup');if(!/Recent activity/.test(bad.error))throw Error(bad.error||'Damaged backup accepted');equal(await get(),beforeBad);equal(await get('/api/backup'),copies);log('4 PASS damaged activity rejected atomically; legacy restore accepted');
 const start=structuredClone(fixture);start.items[0].available=3;await restore(start);
 const order=await save(create({...p,lines:[receive]}));
 const movement=(action,qty)=>({type:'stock',id:'M',action,qty,aircraft:'A'});
 const install=await save(movement('install',2));await save(movement('uninstall',1));equal(totals((await get()).data),[6,1,7,4000]);
 for(const op of [order,install]){
  const before=await get(),again=await post(op.req);equal(again.replayed,true);equal(again.undoTarget,null);equal(await get(),before);
  await rejected({type:'undo',target:op.r.undoTarget},/undo target/);
 }
 await restore(start);for(const op of [order,install]){
  const before=await get(),again=await post(op.req);equal(again.replayed,true);equal(again.undoTarget,null);equal(await get(),before);
  if(!/absent|no matching installation/.test(saveFeedback(again.data,op.req.command,true,op.req.operationId).text))throw Error('Wrong replay feedback');
 }
 log('5 PASS purchase/install retries, targeted undo guard, restore and absent-record messages');
 const original={...p,lines:[{...p.lines[0],stockAction:'link',itemId:'M'}]};await save(create(original));
 const refund=(id,amount,returns={})=>({type:'refund',id:'P',value:{id,date:'2026-11-02',amount,returns,returnConditions:returns.M?{M:'Used'}:{}}});
 await save(refund('refund',1000));const events=async (from,to)=>spendingReport((await get()).data,{from,to}).map(e=>e.value);
 equal(await events('2026-11-01','2026-11-30'),[-1000]);equal(await events('2026-10-01','2026-10-31'),[4000]);equal(await events('2026-10-01','2026-11-30'),[4000,-1000]);
 await save(refund('second',200));equal(await events('2026-11-01','2026-11-30'),[-1000,-200]);log('7 PASS persisted event totals in October, November, both months and multiple refunds');
 await save(refund('physical',0,{M:1}));await save({type:'stock',id:'M',qty:2,action:'add'});
 const deletion=async()=>({type:'deletePurchase',id:'P',editGuard:{intent:'edit',original:(await get()).data.purchases[0]}});
 await rejected(await deletion(),/Reverse each physical return/);
 const reverse=await save({type:'reverseRefund',id:'P',refundId:'physical',editGuard:{intent:'edit',original:(await get()).data.purchases[0]}});
 equal(reverse.s.items[0].available,5);equal(reverse.s.items[0].availableUsed,1);equal(net(reverse.s.purchases[0]),2800);
 await save(await deletion());equal(totals((await get()).data),[5,0,5,0]);log('8 PASS historical physical return blocks deletion; reversal retains later work; financial-only refunds allow deletion');
 await restore(start);await save(create({...p,lines:[receive]}));await save(refund('physical',0,{M:1}));
 await rejected(await deletion(),/Reverse each physical return/);
 equal(changePreview((await get()).data,await deletion()).error.includes('Reverse each physical return'),true);
 // Leave an isolated fixture for the phone-width UI checks.
 const ui=structuredClone(start);ui.items[0].available=2;ui.items[0].installed={A:1};
 ui.purchases=[{...b,components:[]},{...original,refunds:[refund('refund',1000).value]}];await restore(ui);
}
