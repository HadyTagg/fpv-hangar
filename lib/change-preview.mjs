import {apply,net} from './domain.mjs';
import {stockSnapshot} from './stock.mjs';
// Use the real command rules on a copy; never persist preview state.
export function changePreview(state,command){
 try {
  const cmd=command.type==='purchaseV2'?{...command,confirmDuplicateIds:state.purchases.map(p=>p.id)}:command;
  const next=apply(state,cmd),before=new Map(state.items.map(i=>[i.id,i]));
  const changes=next.items.flatMap(i=>{const a=stockSnapshot(before.get(i.id)),b=stockSnapshot(i);return JSON.stringify(a)===JSON.stringify(b)?[]:[{id:i.id,name:i.name,before:a,after:b,isNew:!before.has(i.id)}]});
  return {changes,spending:next.purchases.reduce((n,p)=>n+net(p),0)-state.purchases.reduce((n,p)=>n+net(p),0),error:''};
 }catch(e){return {changes:[],spending:0,error:e.message||'Complete the form to preview changes.'};}
}
