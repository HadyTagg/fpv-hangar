import test from 'node:test';
import assert from 'node:assert/strict';
import {readableActivity} from './domain.mjs';
import {validateBackupState} from './backup.mjs';
import {emptyHangar} from './spending.mjs';

test('Home and restore agree which activity entries can be displayed',()=>{
 const entry={id:'old',at:'2026-10-01',text:'Added motors'};
 for(const bad of [null,{}, {...entry,at:'yesterday'}, {...entry,text:{}}]){
  const state={...emptyHangar(),activity:[entry,bad]};
  assert.deepEqual(state.activity.filter(readableActivity),[entry]);
  assert.throws(()=>validateBackupState(state),/Recent activity entry 2/);
 }
 assert.doesNotThrow(()=>validateBackupState({...emptyHangar(),activity:[entry]}));
});
