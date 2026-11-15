import test from 'node:test';import assert from 'node:assert/strict';
import {legacySeed} from './legacy-seed.mjs';import {seed} from './seed.mjs';import {reconcile,historicalGroups} from './reconcile.mjs';import {net,validate} from './domain.mjs';
test('supplied report exact quantities and categories reconcile',()=>{const s=validate(seed());assert.equal(s.items.length,45);assert.equal(s.purchases.length,23);assert.equal(s.purchases.reduce((n,p)=>n+net(p),0),242261);assert.equal(s.items.filter(i=>i.category==='Batteries').reduce((n,i)=>n+i.available,0),21);assert.equal(s.items.filter(i=>i.id.startsWith('antenna')).reduce((n,i)=>n+i.available,0),9);assert.equal(s.items.find(i=>i.id==='mobula-nd16').available,3);assert.equal(s.items.find(i=>i.id==='uv').available,2);assert.deepEqual(s.items.filter(i=>i.id.startsWith('meteor-motor')).map(i=>i.available),[4,2,3]);const expected=[67452,71983,48670,34191,3856,593,8706,6011,799];assert.deepEqual(Object.keys(historicalGroups).map(g=>s.purchases.filter(p=>p.historicalGroup===(g==='Air65 / Meteor65 platform'?'Meteor65 Pro platform':g==='Mobula8 original purchases'?'Mobula8 platform':g==='Compliance & software, including renewal'?'Compliance & software':g)).reduce((n,p)=>n+net(p),0)),expected);assert.equal(s.purchases.filter(p=>p.aircraft==='seeker').reduce((n,p)=>n+net(p),0),71983);assert.equal(s.purchases.filter(p=>p.aircraft==='meteor').reduce((n,p)=>n+net(p),0),48670);assert.equal(s.importConflicts.length,0)});
test('existing-account reconciliation runs once and never doubles stocks or costs',()=>{const before=legacySeed(),s=reconcile(before);assert.equal(before.items.length,35);assert.equal(s.items.length,45);assert.strictEqual(reconcile(s),s);assert.equal(s.purchases.filter(p=>p.id==='history-mixed-spares').length,1);assert.equal(s.items.find(i=>i.id==='meteor-matrix').available,1)});
test('preserves user quantity edits, installed stock, refunds, added records, archives and notes',()=>{const s=legacySeed();const i=s.items.find(i=>i.id==='mobula-nd16');i.available=0;i.installed.mobula=1;i.notes='My edited note';i.archived=true;s.items.push({...structuredClone(i),id:'my-filter',name:'My filter',available:2});s.purchases.find(p=>p.id==='history-matrix').refunds=[{id:'my-refund',date:'2026-11-15',amount:100,returns:{}}];const n=reconcile(s),ni=n.items.find(x=>x.id===i.id);assert.equal(ni.available,0);assert.equal(ni.installed.mobula,1);assert.equal(ni.archived,true);assert.equal(ni.notes,'My edited note');assert.ok(n.items.some(i=>i.id==='my-filter'));assert.equal(n.purchases.find(p=>p.id==='history-matrix').refunds.length,1);assert.ok(n.importConflicts.some(x=>x.includes('available')))});
test('possible already-recorded mixed order is flagged, never duplicated',()=>{const s=legacySeed();s.purchases.push({...structuredClone(s.purchases[0]),id:'user-mixed',lines:[{name:'Mixed spares',unit:8706,qty:1,category:'Other'}]});const n=reconcile(s);assert.ok(!n.purchases.some(p=>p.id==='history-mixed-spares'));assert.ok(n.importConflicts.some(x=>x.includes('possible existing match')));assert.equal(n.purchases.reduce((v,p)=>v+net(p),0),242261)});
test('removed imported records are not resurrected',()=>{const s=legacySeed();s.items=s.items.filter(i=>i.id!=='uv');const n=reconcile(s);assert.ok(!n.items.some(i=>i.id==='uv'));assert.ok(n.importConflicts.some(x=>x.includes('missing')))});

test('condition update covers existing stock once and preserves stock balances and purchases', () => {
 const before = seed();
 delete before.conditionRevision;
 const mixed = before.items.find(item => item.id === 'meteor-frame-used');
 Object.assign(mixed, {name:'Meteor65 Pro frame — used', condition:'Old condition', installed:{meteor:1}, archived:true});
 const spare = before.items.find(item => item.id === 'meteor-motor195-used');
 Object.assign(spare, {name:'Meteor65 Pro 19,500KV motor — used', condition:'Used', installed:{meteor:0}});
 const after = reconcile(before);
 assert.equal(after.items.find(item => item.id === mixed.id).condition, 'Used');
 assert.equal(after.items.find(item => item.id === spare.id).condition, 'New');
 assert.equal(after.items.find(item => item.id === spare.id).name, 'Meteor65 Pro 19,500KV motor — batch 2');
 assert.deepEqual(after.items.map(({condition,name,...stock}) => stock), before.items.map(({condition,name,...stock}) => stock));
 assert.deepEqual(after.purchases, before.purchases);
 assert.strictEqual(reconcile(after), after);
});

test('inventory cleanup consolidates Meteor spares and preserves purchases and installs', async () => {
 const { cleanInventory } = await import('./inventory-cleanup.mjs');
 const s = seed();
 s.aircraft.find(aircraft => aircraft.id === 'meteor').name = 'BETAFPV Meteor65 Pro';
 s.activity.push({id:'before',text:'Old action',at:'2026-11-15T00:00:00Z'});
 const duplicate = s.items.find(item => item.id === 'meteor-frame-used');
 Object.assign(duplicate, {archived:true, installed:{meteor:1}, removed:1, consumed:9});
 const purchase = s.purchases[0];
 purchase.lines[0].itemId = duplicate.id;
 purchase.lines[0].relatedItems = [duplicate.id, 'meteor-frame-new'];
 purchase.refunds.push({id:'returned-frame',date:'2026-11-15',amount:50,returns:{[duplicate.id]:1}});

 const cleaned = cleanInventory(s);
 const meteor = cleaned.items.filter(item => /^meteor-(motor|frame)/.test(item.id));
 assert.deepEqual(meteor.map(item => [item.name, item.available - item.availableUsed, item.availableUsed]), [
  ['BETAFPV Meteor65 Pro 19,500KV motor', 4, 2],
  ['BETAFPV Meteor65 Pro 23,000KV motor', 0, 3],
  ['BETAFPV Meteor65 Pro frame', 1, 1],
 ]);
 assert.ok(meteor.every(item => !item.archived));
 assert.equal(meteor[2].installed.meteor, 1);
 assert.equal(meteor[2].removed, 1);
 assert.equal(cleaned.purchases[0].lines[0].itemId, 'meteor-frame-new');
 assert.deepEqual(cleaned.purchases[0].lines[0].relatedItems, ['meteor-frame-new']);
 assert.deepEqual(cleaned.purchases[0].refunds[0].returns, {'meteor-frame-new':1});
 assert.deepEqual(cleaned.purchases.map(net), s.purchases.map(net));
 assert.ok(cleaned.items.every(item => item.consumed === 0));
 assert.deepEqual(cleaned.activity, []);
 assert.equal(cleaned.items.find(item => item.id === 'mobula-nd16').name, 'Happymodel Mobula8 O4 ND16 filter');
 assert.equal(cleaned.items.find(item => item.id === 'meteor-bracket').name,
  'BETAFPV Meteor65 Pro O4 camera mounting bracket');
 const firstPass = structuredClone(cleaned);
 firstPass.inventoryCleanupRevision = 1;
 firstPass.items.find(item => item.id === 'meteor-bracket').name = 'BETAFPV Meteor65 Pro camera mounting bracket';
 firstPass.items.find(item => item.id === 'meteor-motor195-new').consumed = 1;
 firstPass.activity.push({id:'after',text:'New action',at:'2026-11-15T00:00:00Z'});
 const corrected = cleanInventory(firstPass);
 assert.equal(corrected.items.find(item => item.id === 'meteor-bracket').name,
  'BETAFPV Meteor65 Pro O4 camera mounting bracket');
 assert.equal(corrected.items.find(item => item.id === 'meteor-motor195-new').consumed, 1);
 assert.deepEqual(corrected.activity, firstPass.activity);
 assert.strictEqual(cleanInventory(cleaned), cleaned);
});

test('specified equipment is Used and shared inventory excludes installed stock links', async () => {
 const { cleanInventory } = await import('./inventory-cleanup.mjs');
 const { aircraftLinks } = await import('./domain.mjs');
 const s = cleanInventory(seed());
 const specified = ['xt-f','iron','flux','pliers','bag','controller','lanyard','glue'];
 const targeted = s.items.filter(item => specified.includes(item.id) || ['Batteries','Chargers'].includes(item.category));
 assert.equal(targeted.length, 14);
 assert.ok(targeted.every(item => item.availableUsed === item.available));
 assert.equal(s.items.find(item => item.id === 'xt-m').availableUsed, 0);
 assert.deepEqual(aircraftLinks({compatible:[], installed:{seeker:0}}), []);
 assert.deepEqual(aircraftLinks({compatible:[], installed:{seeker:1}}), ['seeker']);
});
