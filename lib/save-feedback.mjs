import {money,net,total} from './domain.mjs';
import {receiptLines} from './stock.mjs';
import {linkedItems} from './spending.mjs';

export function saveFeedback(state,cmd,replayed=false,operationId=''){
 if(cmd.type==='stock'&&cmd.action==='install'){
  const item=state.items.find(i=>i.id===cmd.id);
  const aircraft=state.aircraft.find(a=>a.id===cmd.aircraft);
  if(replayed)return {text:state.stockHistory?.some(e=>operationId&&e.operationId===operationId)?'Installation already processed · stock was not moved again':'Installation request already processed · no matching installation in current history'};
  return {text:`${cmd.qty} × ${item.name} installed on ${aircraft.name} · ${item.available} available`};
 }
 if(cmd.type!=='purchaseV2')return {text:cmd.type==='undo'?'Last action undone':'Hangar updated'};
 const p=state.purchases.find(x=>x.id===cmd.value.id);
 if(!p)return {text:'Purchase already processed · absent from current records'};
 const purchaseId=p.id;
 if(replayed)return {text:'Purchase already saved',purchaseId};
 if(cmd.editGuard?.intent==='edit')return {text:`Purchase updated · ${money(net(p))} net`,purchaseId};
 const newLines=receiptLines(cmd.value).filter(l=>l.stockAction==='create').length;
 const received=receiptLines(p).filter(l=>l.receipt);
 const linked=linkedItems(p);
 let text;
 if(received.length===1){
  const r=received[0].receipt,item=state.items.find(i=>i.id===r.itemId);
  text=`${r.qty} × ${item.name} added · ${item.available} available`;
 }else if(received.length){
  const units=received.reduce((n,l)=>n+l.receipt.qty,0);
  text=`${units} units added`;
 }else{text=linked.length?`${linked.length} inventory ${linked.length===1?'link':'links'} · stock unchanged`:'Expense only · stock unchanged';}
 if(newLines)text+=newLines===1?' · new inventory item':` · ${newLines} new inventory items`;
 return {text:`${text} · ${money(total(p))} recorded`,purchaseId};
}
