import test from 'node:test';import assert from 'node:assert/strict';
import {apply} from './domain.mjs';import {canonical,checkEdit} from './edit-guard.mjs';import {commitOperation} from './operation.mjs';import {changePreview} from './change-preview.mjs';import {emptyHangar} from './spending.mjs';import {upgradeOrganisation} from './organisation.mjs';
const initial=()=>({...upgradeOrganisation(emptyHangar()),aircraft:[{id:'a',name:'Aircraft'}],items:[{id:'m',name:'Motor',category:'Other',available:0,availableUsed:0,installed:{},compatible:[],consumed:0,removed:0,assignment:{type:'shared'}}]});
const purchase=()=>({id:'p',date:'2026-11-16',shipping:0,discount:0,refunds:[],lines:[{lineId:'l',name:'Motors',category:'Other',qty:2,unit:1000,itemId:'m',stockAction:'receive',stockCondition:'New'}]});
const guard=original=>({intent:'edit',original:structuredClone(original)});
test('stale notes draft cannot undo a newer purchase receipt even after refreshed revision',()=>{let s=apply(initial(),{type:'purchaseV2',value:purchase()});const original=structuredClone(s.purchases[0]);const updated=structuredClone(original);updated.lines[0].qty=4;s=apply(s,{type:'purchaseV2',value:updated,editGuard:guard(original)});assert.throws(()=>apply(s,{type:'purchaseV2',value:{...original,notes:'old draft'},editGuard:guard(original)}),/changed/);assert.equal(s.items[0].available,4);});
test('deleted purchase edit never recreates the record or stock',()=>{let s=apply(initial(),{type:'purchaseV2',value:purchase()});const p=structuredClone(s.purchases[0]);s=apply(s,{type:'deletePurchase',id:'p'});assert.throws(()=>apply(s,{type:'purchaseV2',value:p,editGuard:guard(p)}),/deleted/);assert.equal(s.items[0].available,0);});
test('item aircraft and link drafts have equivalent conflict protection',()=>{for(const [type,collection] of [['item','items'],['aircraft','aircraft'],['linkInventory','purchases']]){let s=apply(initial(),{type:'purchaseV2',value:purchase()});const old=structuredClone(s[collection][0]);s[collection][0].notes='new';const cmd=type==='linkInventory'?{type,id:old.id,itemIds:['m']}:{type,value:{...old,name:'stale'}};assert.throws(()=>apply(s,{...cmd,editGuard:guard(old)}),/changed/);s[collection]=[];assert.throws(()=>checkEdit(s,{...cmd,editGuard:guard(old)},true),/deleted/);}});
test('creation refuses an existing ID; API guards are mandatory',()=>{const s=initial();assert.throws(()=>checkEdit(s,{type:'item',value:s.items[0]},true),/snapshot/);assert.throws(()=>apply(s,{type:'item',value:s.items[0],editGuard:{intent:'create'}}),/already exists/);});
function harness(){let current={data:initial(),revision:0},operations=new Map(),writes=0,fail=false;return {get current(){return current},get writes(){return writes},set fail(v){fail=v},run(id,command,revision=current.revision){return commitOperation({id,digest:canonical(command),revision,read:async()=>structuredClone(current),lookup:async id=>operations.get(id),execute:async data=>({data:apply(data,command)}),save:async(revision,prepared,op)=>{if(fail)throw Error('Persistence failed');if(current.revision!==revision)return false;operations.set(op.id,{digest:op.digest});current={data:prepared.data,revision:revision+1};writes++;return true;}})}};}
test('lost response retry after refresh returns latest state without another movement/history',async()=>{const h=harness(),cmd={type:'stock',id:'m',action:'add',condition:'New',qty:3};await h.run('op',cmd);await h.run('other',{...cmd,qty:1});const v=await h.run('op',cmd,h.current.revision);assert.equal(v.replayed,true);assert.equal(v.revision,2);assert.equal(v.data.items[0].available,4);assert.equal(v.data.stockHistory.length,2);assert.equal(h.writes,2);});
test('concurrent duplicate requests are acknowledged once',async()=>{const h=harness(),cmd={type:'stock',id:'m',action:'add',qty:3};const r=await Promise.all([h.run('op',cmd,0),h.run('op',cmd,0)]);assert.equal(r.filter(x=>x.replayed).length,1);assert.equal(h.current.data.items[0].available,3);assert.equal(h.writes,1);});
test('failed persistence leaves operation retryable and state unchanged',async()=>{const h=harness(),cmd={type:'stock',id:'m',action:'add',qty:3};h.fail=true;await assert.rejects(h.run('op',cmd),/Persistence failed/);assert.equal(h.current.data.items[0].available,0);h.fail=false;await h.run('op',cmd);assert.equal(h.current.data.items[0].available,3);});
test('reuse with changed contents is rejected; distinct new actions apply',async()=>{const h=harness(),cmd={type:'stock',id:'m',action:'add',qty:3};await h.run('op',cmd);await assert.rejects(h.run('op',{...cmd,qty:5}),/different changes/);await h.run('new',cmd);assert.equal(h.current.data.items[0].available,6);});
test('consume and install retries preserve exactly one movement each',async()=>{const h=harness();await h.run('add',{type:'stock',id:'m',action:'add',qty:6});for(const action of ['consume','install']){const cmd={type:'stock',id:'m',action,qty:1,aircraft:'a'};await h.run(action,cmd);await h.run(action,cmd);}assert.equal(h.current.data.items[0].available,4);assert.equal(h.current.data.items[0].consumed,1);assert.equal(h.current.data.items[0].installed.a,1);});
test('bundle deletion preview includes component receipts and spending reversal',()=>{const p=purchase();p.priceMode='combined';p.components=p.lines.map(({unit,...l})=>l);p.lines=[{name:'Bundle',qty:1,unit:2000,category:'Other',stockAction:'none'}];const s=apply(initial(),{type:'purchaseV2',value:p});const v=changePreview(s,{type:'deletePurchase',id:'p'});assert.equal(v.error,'');assert.equal(v.changes[0].after.available,0);assert.equal(v.spending,-2000);const used=apply(s,{type:'stock',id:'m',action:'consume',qty:1});assert.match(changePreview(used,{type:'deletePurchase',id:'p'}).error,/Cannot reverse/);const returned=apply(s,{type:'refund',id:'p',value:{id:'r',date:'2026-11-16',amount:1,returns:{m:1},returnConditions:{m:'New'}}});assert.match(changePreview(returned,{type:'deletePurchase',id:'p'}).error,/returned stock/);});
test('historical and manual bundle links do not change stock on deletion',()=>{const p={...purchase(),priceMode:'combined',manualItemIds:['m'],lines:[{name:'Bundle',qty:1,unit:2000,category:'Other',stockAction:'link',itemId:'m'}]};const s=apply(initial(),{type:'purchaseV2',value:p});const v=changePreview(s,{type:'deletePurchase',id:'p'});assert.equal(v.changes.length,0);assert.equal(v.spending,-2000);});

for(const type of ['purchaseV2','purchase']){
 test(type+' preserves omitted bundle components and reverses receipts only once',()=>{
  let s=initial();s.items[0].available=10;
  const p={...purchase(),priceMode:'combined',components:purchase().lines.map(({unit,...line})=>line),lines:[{name:'Bundle',qty:1,unit:2000,category:'Other',stockAction:'none'}]};
  s=apply(s,{type,value:p});assert.equal(s.items[0].available,12);
  const original=structuredClone(s.purchases[0]),{components,...partial}=original;
  const command={type,value:{...partial,notes:'Edited'},editGuard:guard(original)};
  s=apply(s,command);assert.equal(s.items[0].available,12);assert.deepEqual(s.purchases[0].components,components);
  assert.throws(()=>apply(s,command),/changed/);
  s=apply(s,{type,value:structuredClone(s.purchases[0]),editGuard:guard(s.purchases[0])});assert.equal(s.items[0].available,12);
  const removed=apply(s,{type,value:{...s.purchases[0],components:[]},editGuard:guard(s.purchases[0])});
  assert.equal(removed.items[0].available,10);assert.deepEqual(removed.purchases[0].components,[]);
  assert.equal(apply(removed,{type:'deletePurchase',id:'p'}).items[0].available,10);
  assert.equal(apply(s,{type:'deletePurchase',id:'p'}).items[0].available,10);
 });
}
test('rejected bundle removal never reaches persistence or operation receipt recording',async()=>{
 let state=initial();const p={...purchase(),priceMode:'combined',components:purchase().lines.map(({unit,...l})=>l),lines:[{name:'Bundle',qty:1,unit:2000,category:'Other',stockAction:'none'}]};
 state=apply(state,{type:'purchaseV2',value:p});state=apply(state,{type:'stock',id:'m',qty:2,action:'install',aircraft:'a'});
 const before=structuredClone(state);let writes=0;
 await assert.rejects(commitOperation({id:'rejected',digest:'d',revision:1,lookup:async()=>null,read:async()=>({data:state,revision:1}),execute:async data=>({data:apply(data,{type:'purchaseV2',value:{...data.purchases[0],components:[]},editGuard:guard(data.purchases[0])})}),save:async()=>{writes++;return true;}}),/Cannot reverse/);
 assert.equal(writes,0);assert.deepEqual(state,before);
});

test('a later physical return and its reversal leave a full refund and unrelated movements intact',async()=>{
 const {pack,unpack}=await import('./backup.mjs');
 const {net,exportRows}=await import('./domain.mjs');
 const p=purchase();p.lines[0].qty=4;
 let s=apply(initial(),{type:'purchaseV2',value:p});
 const refund=(id,amount,returns={},returnConditions={})=>({type:'refund',id:'p',value:{id,date:'2026-11-17',amount,returns,returnConditions}});
 s=apply(s,refund('money',4000));assert.equal(s.items[0].available,4);
 const physical=refund('parcel',0,{m:1},{m:'New'});
 s=apply(s,physical);assert.equal(s.items[0].available,3);assert.equal(net(s.purchases[0]),0);
 assert.throws(()=>apply(s,physical),/already recorded/);
 assert.throws(()=>apply(s,refund('over',0,{m:4},{m:'New'})));
 assert.throws(()=>apply(s,refund('wrong',0,{m:1},{m:'Used'})));
 assert.throws(()=>apply(s,refund('empty',0)));
 assert.deepEqual((await unpack(await pack(s))).data,s);
 assert.match(JSON.stringify(exportRows(s,'refunds')),/parcel/);
 s=apply(s,{type:'stock',action:'consume',id:'m',qty:1});
 s=apply(s,{type:'reverseRefund',id:'p',refundId:'parcel',editGuard:guard(s.purchases[0])});
 assert.equal(s.items[0].available,3);assert.equal(s.items[0].consumed,1);assert.equal(net(s.purchases[0]),0);
 assert.throws(()=>apply(s,{type:'reverseRefund',id:'p',refundId:'parcel'}));
});
test('free item receives stock immediately and blank or negative unit prices are rejected',()=>{
 const p=purchase();p.lines[0].unit=0;
 assert.equal(apply(initial(),{type:'purchaseV2',value:p}).items[0].available,2);
 for(const invalid of [null,'',-1]){p.lines[0].unit=invalid;assert.throws(()=>apply(initial(),{type:'purchaseV2',value:p}));}
});
