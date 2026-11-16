import test from 'node:test';
import assert from 'node:assert/strict';
import {updatePurchaseDraft} from './purchase-draft.mjs';
const draft=()=>({lines:[{qty:1,unit:1000}],shipping:0,discount:0,categoryAllocations:[{category:'Other',amount:1000}]});
test('editing the first category split keeps the entered amount',()=>{const p=draft();const next=updatePurchaseDraft(p,{...p,categoryAllocations:[{category:'Other',amount:400}]});assert.equal(next.categoryAllocations[0].amount,400);});
test('a single category follows price quantity delivery and discount changes',()=>{const p=draft();const next=updatePurchaseDraft(p,{...p,lines:[{qty:2,unit:1000}],shipping:200,discount:50});assert.equal(next.categoryAllocations[0].amount,2150);});
test('multiple explicit category allocations are never silently redistributed',()=>{const p={...draft(),categoryAllocations:[{category:'Other',amount:400},{category:'Electronics',amount:600}]};const next=updatePurchaseDraft(p,{...p,shipping:100});assert.deepEqual(next.categoryAllocations,p.categoryAllocations);});
