import test from 'node:test';import assert from 'node:assert/strict';
import {apply,validate,net} from './domain.mjs';import {matchesStock,recordStockHistory} from './stock.mjs';import {emptyHangar} from './spending.mjs';import {upgradeOrganisation} from './organisation.mjs';import {pack,unpack} from './backup.mjs';
function base(){const s=upgradeOrganisation(emptyHangar());s.aircraft=[{id:'meteor',name:'Meteor65 Pro O4'},{id:'mobula',name:'Mobula8 O4'}];s.items=[{id:'motor',name:'Motor',category:'Electronics',available:2,availableUsed:1,installed:{},consumed:0,removed:0,compatible:['meteor','mobula'],assignment:{type:'shared'},notes:''}];return s;}
const purchase=(extra={})=>({id:'p',date:'2026-11-15',supplier:'Shop',shipping:0,discount:0,refunds:[],priceMode:'itemised',lines:[{lineId:'line',name:'Motor',qty:4,unit:100,category:'Electronics',itemId:'motor',stockAction:'receive',stockCondition:'New',...extra}]});
test('repeat purchases receive existing stock once and preserve compatibility and conditions',()=>{const s=base(),p=purchase();let n=apply(s,{type:'purchaseV2',value:p});assert.equal(n.items[0].available,6);assert.equal(n.items[0].availableUsed,1);assert.deepEqual(n.items[0].compatible,s.items[0].compatible);assert.equal(n.purchases.reduce((n,p)=>n+net(p),0),400);const retry=apply(n,{type:'purchaseV2',value:p});assert.equal(retry.items[0].available,6);assert.equal(retry.stockHistory.length,1);assert.throws(()=>apply(n,{type:'purchaseV2',value:{...p,id:'duplicate'}}),/duplicate/);});
test('quantity edits apply deltas; consumed or installed receipts cannot be over-reversed',()=>{let s=apply(base(),{type:'purchaseV2',value:purchase()});const p=structuredClone(s.purchases[0]);p.lines[0].qty=6;s=apply(s,{type:'purchaseV2',value:p});assert.equal(s.items[0].available,8);p.lines[0].qty=3;s=apply(s,{type:'purchaseV2',value:p});assert.equal(s.items[0].available,5);s=apply(s,{type:'stock',id:'motor',action:'install',qty:4,condition:'New',aircraft:'meteor'});assert.throws(()=>apply(s,{type:'deletePurchase',id:'p'}),/Not enough/);assert.equal(s.items[0].installed.meteor,4);});
test('new Used stock, replay, history and deletion preserve accounting',()=>{const p=purchase({itemId:'',stockAction:'create',stockCondition:'Used',compatible:['meteor']});let s=apply(base(),{type:'purchaseV2',value:p});const id=s.purchases[0].lines[0].itemId;assert.equal(s.items.find(i=>i.id===id).availableUsed,4);s=apply(s,{type:'purchaseV2',value:p});assert.equal(s.items.length,2);assert.equal(s.items[1].available,4);s=apply(s,{type:'deletePurchase',id:'p'});assert.equal(s.items[1].available,0);assert.equal(s.purchases.length,0);assert.equal(s.stockHistory.at(-1).action,'Reversed purchase receipt');});
test('legacy links and expenditure-only entries do not receive existing stock',()=>{for(const stockAction of ['link','none']){const s=apply(base(),{type:'purchaseV2',value:purchase({stockAction})});assert.equal(s.items[0].available,2);assert.equal(s.stockHistory.length,0);}const p=purchase();delete p.lines[0].stockAction;const s=apply(base(),{type:'purchaseV2',value:p});assert.equal(s.items[0].available,2);});
test('multiple lines receive New and Used into one item; refunded receipt identity is protected',()=>{const p=purchase();p.lines.push({...p.lines[0],lineId:'used-line',qty:2,stockCondition:'Used'});let s=apply(base(),{type:'purchaseV2',value:p});assert.equal(s.items[0].available,8);assert.equal(s.items[0].availableUsed,3);s=apply(s,{type:'refund',id:'p',value:{id:'r',amount:100,date:'2026-11-16',returns:{motor:1},returnConditions:{motor:'Used'}}});assert.equal(s.items[0].available,7);assert.equal(net(s.purchases[0]),500);const edit=structuredClone(s.purchases[0]);edit.shipping=10;s=apply(s,{type:'purchaseV2',value:edit});assert.equal(s.items[0].available,7);edit.lines[0].qty=3;assert.throws(()=>apply(s,{type:'purchaseV2',value:edit}),/returned stock/);assert.throws(()=>apply(s,{type:'deletePurchase',id:'p'}),/returned stock/);});
test('Compatibility and available-condition filters are independent of reservations and installed stock',()=>{const i=base().items[0];assert.ok(matchesStock(i,{compatibility:'meteor',condition:'Used',availability:'available'}));assert.ok(!matchesStock(i,{compatibility:'seeker'}));assert.ok(!matchesStock({...i,availableUsed:0,installed:{meteor:4}},{condition:'Used'}));assert.ok(matchesStock({...i,available:0,availableUsed:0},{availability:'empty'}));});
test('history survives 150 activity entries, backup and undo without invented old events',async()=>{let s=base();for(let j=0;j<155;j++)s=apply(s,{type:'stock',id:'motor',action:'add',qty:1,condition:'New'});assert.equal(s.stockHistory.length,155);assert.equal(s.activity.length,150);assert.equal(s.stockHistory[0].before.available,2);const b=await unpack(await pack(s));assert.deepEqual(b.data.stockHistory,s.stockHistory);const before=structuredClone(s);s=apply(s,{type:'stock',id:'motor',action:'mark-used',qty:1});recordStockHistory(s,before,{type:'undo'});validate(before);assert.equal(before.stockHistory.length,157);assert.equal(before.stockHistory.at(-1).action,'Undid previous change');});
test('undo creation retains historical records when the created item no longer exists',()=>{const old=base(),s=apply(old,{type:'purchaseV2',value:purchase({itemId:'',stockAction:'create'})});recordStockHistory(s,old,{type:'undo'});validate(old);assert.equal(old.stockHistory.at(-1).after.available,0);assert.equal(old.stockHistory.length,2);});

test('new historical orders require an inventory selection; unrelated edits keep legacy line semantics',()=>{
 const s=base(),p=purchase({stockAction:'link',itemId:''});
 assert.throws(()=>apply(s,{type:'purchaseV2',value:p}),/Choose at least one/);
 const legacy={...p,lines:p.lines.map(({stockAction,...l})=>l)};
 s.purchases=[legacy];
 const saved=apply(s,{type:'purchaseV2',value:{...legacy,notes:'Receipt found'}});
 assert.equal(saved.purchases[0].lines[0].stockAction,undefined);
 assert.equal(saved.items[0].available,s.items[0].available);
});
test('confirmation uses committed receipt, stock, spending and exact purchase ID',async()=>{
 const {saveFeedback}=await import('./save-feedback.mjs');
 const s=base();s.items[0].available=4;
 const cmd={type:'purchaseV2',value:purchase({qty:2,unit:800})};
 const after=apply(s,cmd);
 assert.deepEqual(saveFeedback(after,cmd),{text:'2 × Motor added · 6 available · £16.00 recorded',purchaseId:'p'});
 assert.deepEqual(saveFeedback(after,cmd,true),{text:'Purchase already saved',purchaseId:'p'});
 const fit={type:'stock',id:'motor',action:'install',aircraft:'meteor',qty:1};
 const fitted=apply(s,fit);
 assert.match(saveFeedback(fitted,fit).text,/Meteor65 Pro O4 · 3 available/);
 assert.equal(fitted.items[0].installed.meteor,1);
 assert.deepEqual(fitted.purchases,s.purchases);
});
