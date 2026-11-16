import test from 'node:test';import assert from 'node:assert/strict';import {seed}from './seed.mjs';import{apply,total,net,report,validate,csv,exportRows}from './domain.mjs';
const empty=()=>({...seed(),purchases:[]});const purchase=(id='qa')=>({id,date:'2026-11-15',supplier:'QA supplier',reference:id,aircraft:'seeker',shipping:450,discount:100,lines:[{name:'QA prop',qty:4,unit:250,category:'Propellers',track:true},{name:'QA motor',qty:2,unit:1500,category:'Motors',track:true}],refunds:[]});
test('import preserves latest known counts and reconciled report',()=>{const s=validate(seed());assert.equal(s.items.length,45);assert.equal(s.aircraft.length,3);assert.equal(s.purchases.length,23);assert.equal(s.purchases.reduce((n,p)=>n+net(p),0),242261);assert.equal(s.references.at(-1).pence-242261,0);assert.equal(s.items.find(i=>i.id==='mobula-frame').available,3);assert.equal(s.items.find(i=>i.id==='mobula-cw').available,10)});
test('single/multiline purchases update stock once, retry is idempotent',()=>{let s=apply(empty(),{type:'purchase',value:purchase()});assert.equal(total(s.purchases[0]),4350);assert.equal(s.items.at(-1).available,2);s=apply(s,{type:'purchase',value:s.purchases[0]});assert.equal(s.items.at(-2).available,4);assert.equal(s.purchases.length,1)});
test('duplicate purchase detection independent of id',()=>{const s=apply(empty(),{type:'purchase',value:purchase()});assert.throws(()=>apply(s,{type:'purchase',value:purchase('different')}),/duplicate/)});
test('stock installation consumption removal do not change ledger',()=>{let s=apply(empty(),{type:'purchase',value:purchase()}),id=s.items.at(-2).id;s=apply(s,{type:'stock',id,action:'install',qty:2,aircraft:'seeker'});s=apply(s,{type:'stock',id,action:'consume',qty:1});assert.equal(s.items.at(-2).available,1);assert.throws(()=>apply(s,{type:'stock',id,action:'consume',qty:2}),/Not enough/);s=apply(s,{type:'stock',id,action:'uninstall',qty:1,aircraft:'seeker'});assert.equal(s.items.at(-2).available,2);assert.equal(net(s.purchases[0]),4350)});
test('editing applies only quantity delta and protects used stock',()=>{let s=apply(empty(),{type:'purchase',value:purchase()}),p=structuredClone(s.purchases[0]);p.lines[0].qty=6;s=apply(s,{type:'purchase',value:p});assert.equal(s.items.at(-2).available,6);s=apply(s,{type:'stock',id:s.items.at(-2).id,action:'consume',qty:5});p.lines[0].qty=3;assert.throws(()=>apply(s,{type:'purchase',value:p}),/Cannot reverse this receipt/)});
test('refund reduces stock and expenditure on refund date',()=>{let s=apply(empty(),{type:'purchase',value:purchase()}),id=s.items.at(-2).id;s=apply(s,{type:'refund',id:'qa',value:{id:'refund',date:'2026-12-01',amount:500,returns:{[id]:2},returnConditions:{[id]:'New'}}});assert.equal(net(s.purchases[0]),3850);assert.equal(s.items.at(-2).available,2);assert.equal(report(s,{from:'2026-12-01'})[0].value,-500);assert.throws(()=>apply(s,{type:'purchase',value:s.purchases[0]}),/refunds/);assert.throws(()=>apply(s,{type:'refund',id:'qa',value:{id:'bad',date:'2026-12-01',amount:4000,returns:{}}}),/exceeds/)});
test('penny category allocation reconciles with refund',()=>{let p=purchase();p.lines=[{name:'A',qty:1,unit:1,category:'Tools'},{name:'B',qty:1,unit:1,category:'Frames'},{name:'C',qty:1,unit:1,category:'Other'}];p.shipping=0;p.discount=0;let s=apply(empty(),{type:'purchase',value:p});s=apply(s,{type:'refund',id:'qa',value:{id:'r',date:'2026-11-16',amount:1,returns:{}}});assert.equal(['Tools','Frames','Other'].reduce((n,category)=>n+report(s,{category}).reduce((n,e)=>n+e.value,0),0),2)});
test('unknown dates excluded from period reports, not lifetime',()=>{assert.equal(report(seed(),{from:'2026-01-01'}).length,0);assert.equal(report(seed()).reduce((n,e)=>n+e.value,0),242261)});
test('aircraft and inventory edits/archive preserve balances',()=>{let s=apply(empty(),{type:'aircraft',value:{id:'a',name:'QA aircraft',notes:'',archived:false}});s=apply(s,{type:'item',value:{id:'i',name:'QA item',category:'Other',available:2,compatible:['a']}});s=apply(s,{type:'item',value:{...s.items.at(-1),archived:true,available:100}});assert.equal(s.items.at(-1).available,2);assert.equal(s.items.at(-1).archived,true)});
test('backup restore validates references and duplicates',()=>{const s=seed(),copy=apply(s,{type:'restore',data:JSON.parse(JSON.stringify(s))});assert.deepEqual(copy.purchases,s.purchases);s.items.push(s.items[0]);assert.throws(()=>validate(s),/Duplicate/);assert.throws(()=>validate({}),/Invalid/)});
test('financial exports reconcile and escape spreadsheet formulas',()=>{const rows=exportRows(seed(),'purchases');assert.equal(rows.length,24);assert.equal(rows.slice(1).reduce((n,r)=>n+Math.round(Number(r[rows[0].indexOf('Net GBP')])*100),0),242261);assert.ok(csv([['=formula','x"y']]).includes("'=formula"))});

test('individual conditions survive installation removal consumption and backup', () => {
 let s=seed();
 const id='seeker-motor';
 s=apply(s,{type:'stock',id,action:'install',qty:1,aircraft:'seeker',condition:'New'});
 let item=s.items.find(i=>i.id===id);
 assert.equal(item.available,3);
 assert.equal(item.availableUsed,0);
 assert.equal(item.installed.seeker,1);
 s=apply(s,{type:'stock',id,action:'uninstall',qty:1,aircraft:'seeker'});
 item=s.items.find(i=>i.id===id);
 assert.equal(item.available,4);
 assert.equal(item.availableUsed,1);
 assert.throws(()=>apply(s,{type:'stock',id,action:'consume',qty:2,condition:'Used'}),/Not enough/);
 s=apply(s,{type:'stock',id,action:'consume',qty:1,condition:'New'});
 assert.equal(s.items.find(i=>i.id===id).availableUsed,1);
 s=apply(s,{type:'stock',id,action:'install',qty:1,aircraft:'seeker',condition:'Used'});
 assert.equal(s.items.find(i=>i.id===id).availableUsed,0);
 const restored=apply(s,{type:'restore',data:JSON.parse(JSON.stringify(s))});
 assert.deepEqual(restored.items,s.items);
 assert.equal(restored.purchases.reduce((n,p)=>n+net(p),0),242261);
});

test('new item condition summary tolerates empty draft and Used item saves correctly', async () => {
 const {conditionSummary}=await import('./domain.mjs');
 assert.equal(conditionSummary({available:1}), '1 New');
 let s=apply(seed(),{type:'item',value:{id:'used-item',name:'Used motor',available:3,condition:'Used',compatible:[],category:'Motors'}});
 assert.equal(s.items.at(-1).availableUsed,3);
 s=apply(s,{type:'stock',id:'seeker-motor',action:'mark-used',qty:1});
 assert.equal(s.items.find(i=>i.id==='seeker-motor').available,4);
 assert.equal(s.items.find(i=>i.id==='seeker-motor').availableUsed,1);
 assert.throws(()=>apply(s,{type:'stock',id:'seeker-motor',action:'mark-used',qty:4}),/Not enough/);
});

test('an inventory item can be created with both New and Used stock', () => {
 const value = {
  id: 'mixed-stock', name: 'Spare propellers', category: 'Propellers',
  available: 6, availableUsed: 2, compatible: [],
 };
 const created = apply(seed(), { type: 'item', value }).items.at(-1);
 assert.equal(created.available - created.availableUsed, 4);
 assert.equal(created.availableUsed, 2);
 for (const availableUsed of [-1, 2.5, 7]) {
  assert.throws(() => apply(seed(), { type: 'item', value: { ...value, availableUsed } }), /Invalid used stock quantity/);
 }
});
