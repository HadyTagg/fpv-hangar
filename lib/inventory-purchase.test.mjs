import test from 'node:test';
import assert from 'node:assert/strict';
import {apply,net,exportRows,validate} from './domain.mjs';
import {emptyHangar} from './spending.mjs';
import {upgradeOrganisation} from './organisation.mjs';
import {purchaseSnapshot} from './inventory-purchase.mjs';
import {pack,unpack} from './backup.mjs';
import {recordStockHistory} from './stock.mjs';
const base=()=>upgradeOrganisation(emptyHangar());
const item=(id='motor')=>({id,name:'QA motor',category:'Electronics',available:3,availableUsed:1,compatible:[],assignment:{type:'shared'},notes:''});
const order=(id='p')=>({id,date:'2026-11-16',supplier:'Shop',reference:'',notes:'Preserve me',shipping:100,discount:50,priceMode:'itemised',refunds:[],categoryAllocations:[{category:'Electronics',amount:4050}],lines:[{lineId:'line',name:'Motor',category:'Electronics',qty:4,unit:1000}]});
const draft=()=>({id:'new-p',date:'2026-11-16',supplier:'Shop',newPrice:1000,usedPrice:500,shipping:100,discount:50,categoryAllocations:[{category:'Electronics',amount:2550}]});
const command=(purchaseMode='none',value=item())=>({type:'createInventory',value,purchaseMode});
const select=(s,id='motor',index=0)=>({...command('existing',item(id)),selection:{purchaseId:s.purchases[0].id,lineIndex:index,lineId:s.purchases[0].lines[index].lineId||'',snapshot:purchaseSnapshot(s.purchases[0])}});

test('no purchase and hidden purchase fields do not create expenditure; input state is immutable',()=>{
 const s=base(),c={...command(),purchase:draft(),selection:{purchaseId:'missing'}};const before=structuredClone(s);const n=apply(s,c);
 assert.equal(n.items[0].available,3);assert.equal(n.items[0].availableUsed,1);assert.equal(n.purchases.length,0);assert.deepEqual(s,before);
 assert.throws(()=>apply(n,c),/already been saved/);
});
test('historical links preserve finances and quantity differences; edits, unlink and deletion leave opening stock',()=>{
 let s=base();s.purchases=[order()];s.purchases[0].refunds=[{id:'r',date:'2026-11-16',amount:50}];const before=structuredClone(s.purchases[0]);
 s=apply(s,select(s));assert.equal(s.items[0].available,3);assert.equal(s.items[0].availableUsed,1);assert.equal(net(s.purchases[0]),4000);assert.equal(s.purchases[0].lines[0].receipt,undefined);
 const actual=structuredClone(s.purchases[0]);delete actual.lines[0].itemId;delete actual.lines[0].stockAction;assert.deepEqual(actual,before);
 const p=structuredClone(s.purchases[0]);p.notes='edited';s=apply(s,{type:'purchaseV2',value:p});assert.equal(s.items[0].available,3);
 p.lines[0].stockAction='none';s=apply(s,{type:'purchaseV2',value:p});assert.equal(s.items[0].available,3);
 s=apply(s,{type:'deletePurchase',id:p.id});assert.equal(s.items[0].available,3);
});
test('new purchase receives mixed conditions once, accepts later receipts and prevents duplicate retries',()=>{
 const c={...command('new'),purchase:draft()};let s=apply(base(),c);
 assert.equal(s.items[0].available,3);assert.equal(s.items[0].availableUsed,1);assert.equal(net(s.purchases[0]),2550);
 assert.deepEqual(s.purchases[0].lines.map(l=>[l.qty,l.unit,l.receipt.condition]),[[2,1000,'New'],[1,500,'Used']]);
 assert.throws(()=>apply(s,c),/already been saved/);
 assert.throws(()=>apply(s,{...c,value:item('other')}),/already been recorded/);
 const p=order('later');p.date='2026-11-17';p.lines[0]={...p.lines[0],itemId:'motor',stockAction:'receive',stockCondition:'New'};
 s=apply(s,{type:'purchaseV2',value:p});assert.equal(s.items[0].available,7);assert.equal(s.items[0].availableUsed,1);assert.equal(s.purchases.length,2);
 s=apply(s,{type:'purchaseV2',value:s.purchases[1]});assert.equal(s.items[0].available,7);
});
test('pack as four motors records £40 and four units',()=>{
 const s=apply(base(),{...command('new',{...item(),available:4,availableUsed:0}),purchase:{...draft(),shipping:0,discount:0,categoryAllocations:[{category:'Electronics',amount:4000}]}});
 assert.equal(s.items[0].available,4);assert.equal(net(s.purchases[0]),4000);
});
test('only selected legacy line is linked, and stale/deleted/reordered lines fail atomically',()=>{
 const s=base();s.purchases=[order()];delete s.purchases[0].lines[0].lineId;s.purchases[0].lines.push({name:'Props',category:'Electronics',qty:1,unit:0});const c=select(s,'motor',1);
 const n=apply(s,c);assert.equal(n.purchases[0].lines[0].itemId,undefined);assert.equal(n.purchases[0].lines[1].itemId,'motor');
 for(const change of [s=>s.purchases[0].notes='changed',s=>s.purchases[0].lines.reverse(),s=>s.purchases=[]]){const updated=structuredClone(s);change(updated);const before=structuredClone(updated);assert.throws(()=>apply(updated,c),/changed or was deleted/);assert.deepEqual(updated,before);}
});
test('combined price links preserve prior links and return attribution without assigning prices',()=>{
 let s=base();s.items=[{...item('old'),installed:{},consumed:0,removed:1}];const p=order();p.priceMode='combined';p.lines[0].itemId='old';p.refunds=[{id:'r',date:'2026-11-16',amount:100,returns:{old:1}}];s.purchases=[p];
 s=apply(s,select(s));s=apply(s,select(s,'second'));
 assert.equal(s.purchases[0].lines[0].itemId,'old');assert.deepEqual(s.purchases[0].lines[0].relatedItems,['motor','second']);assert.equal(s.items[1].available,3);assert.equal(s.items[2].available,3);assert.equal(net(s.purchases[0]),3950);
 assert.equal(exportRows(s,'purchase-lines')[1][5],'');
});
test('received and already-linked itemised lines are blocked without orphan inventory',()=>{
 for(const received of [false,true]){let s=base();s=apply(s,command('none',item('old')));const p=order();p.lines[0].itemId='old';if(received){p.lines[0].stockAction='receive';p.lines[0].stockCondition='New';}s=apply(s,{type:'purchaseV2',value:p});const before=structuredClone(s);assert.throws(()=>apply(s,select(s)),/already/);assert.deepEqual(s,before);}
});
test('invalid new prices/categories/quantities and duplicate purchases leave state unchanged',()=>{
 const s=base(),before=structuredClone(s);
 for(const c of [{...command('new'),purchase:{...draft(),newPrice:0}},{...command('new'),purchase:{...draft(),categoryAllocations:[{category:'Electronics',amount:1}]}},{...command('new',{...item(),available:0,availableUsed:0}),purchase:draft()},{...command('new',{...item(),availableUsed:-1}),purchase:draft()}]){assert.throws(()=>apply(s,c));assert.deepEqual(s,before);}
 const n=apply(s,{...command('new'),purchase:draft()});assert.throws(()=>apply(n,{...command('new',item('other')),purchase:{...draft(),id:'duplicate'}}),/duplicate/);
});
test('new receipts retain return protections and undo snapshot restores the complete operation',()=>{
 const before=base(),c={...command('new'),purchase:draft()};let s=apply(before,c);
 s=apply(s,{type:'refund',id:'new-p',value:{id:'refund',date:'2026-11-16',amount:500,returns:{motor:1},returnConditions:{motor:'New'}}});assert.equal(s.items[0].available,2);
 assert.throws(()=>apply(s,{type:'deletePurchase',id:'new-p'}),/returned stock/);
 const p=structuredClone(s.purchases[0]);p.lines[0].qty++;p.categoryAllocations[0].amount+=1000;assert.throws(()=>apply(s,{type:'purchaseV2',value:p}),/returned stock/);
 const undo=structuredClone(before);recordStockHistory(apply(before,c),undo,{type:'undo'});validate(undo);assert.equal(undo.items.length,0);assert.equal(undo.purchases.length,0);
});
test('backup and exports preserve both historical links and receipts',async()=>{
 let s=base();s.purchases=[order()];s=apply(s,select(s));s=apply(s,{...command('new',item('second')),purchase:draft()});
 const restored=(await unpack(await pack(s))).data;assert.deepEqual(restored.items,s.items);assert.deepEqual(restored.purchases,s.purchases);assert.deepEqual(restored.stockHistory,s.stockHistory);
 const rows=exportRows(restored,'purchase-lines'),receipt=rows[0].indexOf('Received quantity');assert.equal(rows[1][receipt],'');assert.equal(rows[2][receipt],2);assert.equal(restored.stockHistory[0].purchaseId,'p');
});
