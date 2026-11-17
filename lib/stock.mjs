const fail=m=>{throw Error(m)};
export function matchesStock(item,{compatibility='',availability='all',condition='all',installedOn=''}={}){
 return (!installedOn||(installedOn==='any'?Object.values(item.installed||{}).some(n=>n>0):(item.installed?.[installedOn]||0)>0))&&(!compatibility||item.compatible.includes(compatibility))&&(availability!=='available'||item.available>0)&&(availability!=='empty'||item.available===0)&&(condition!=='New'||item.available-(item.availableUsed||0)>0)&&(condition!=='Used'||(item.availableUsed||0)>0);
}
export const stockSnapshot=i=>({available:i?.available||0,new:(i?.available||0)-(i?.availableUsed||0),used:i?.availableUsed||0,installed:{...(i?.installed||{})},consumed:i?.consumed||0,removed:i?.removed||0});
export function recordStockHistory(before,after,command){
 const names={stock:{add:'Added stock','mark-used':'Marked stock Used',install:'Installed',uninstall:'Returned to available stock',consume:'Consumed',remove:'Removed / corrected stock'},purchaseV2:'Purchase stock received or corrected',purchase:'Purchase stock received or corrected',refund:'Returned stock to supplier',reverseRefund:'Reversed refund or return',deletePurchase:'Reversed purchase receipt',createInventory:'Added inventory and purchase link',item:'Added inventory',undo:'Undid previous change'};
 after.stockHistory=[...(before.stockHistory||[])];
 const beforeItems=new Map(before.items.map(i=>[i.id,i])),afterItems=new Map(after.items.map(i=>[i.id,i]));
 for(const item of [...after.items,...before.items.filter(i=>!afterItems.has(i.id))]){const previous=beforeItems.get(item.id);const a=stockSnapshot(previous),b=stockSnapshot(afterItems.get(item.id));if(JSON.stringify(a)===JSON.stringify(b))continue;
 after.stockHistory.push({id:crypto.randomUUID(),itemId:item.id,itemName:item.name,at:new Date().toISOString(),action:command.type==='stock'?names.stock[command.action]:command.type==='createInventory'&&command.purchaseMode==='none'?'Added inventory':names[command.type]||'Stock changed',before:a,after:b,...(command.type==='stock'?{quantity:command.qty,condition:command.condition||'Automatic',aircraftId:command.aircraft||'',aircraftName:after.aircraft.find(a=>a.id===command.aircraft)?.name||''}:{}),...(command.type==='createInventory'&&command.purchaseMode!=='none'?{purchaseId:command.purchaseMode==='new'?command.purchase.id:command.selection.purchaseId}:{}),...(['purchase','purchaseV2'].includes(command.type)?{purchaseId:command.value.id}:['refund','reverseRefund','deletePurchase'].includes(command.type)?{purchaseId:command.id}:{})});
 }
}
export function validateStockHistory(s){if(s.stockHistory===undefined)return; if(!Array.isArray(s.stockHistory))fail('Invalid stock history');const ids=new Set();for(const e of s.stockHistory){if(!e.id||ids.has(e.id)||typeof e.itemId!=='string'||!e.itemId||typeof e.action!=='string'||!Number.isFinite(Date.parse(e.at)))fail('Invalid stock history entry');ids.add(e.id);for(const snap of [e.before,e.after]){if(!snap||![snap.available,snap.new,snap.used,snap.consumed,snap.removed,...Object.values(snap.installed||{})].every(n=>Number.isSafeInteger(n)&&n>=0)||snap.new+snap.used!==snap.available)fail('Invalid stock history quantities');}}}
export function editableInventoryLinks(p){
 const historical=p.priceMode==='combined'?p.lines.flatMap(line=>[line.itemId,...(line.relatedItems||[])].filter(Boolean)):[];
 return [...new Set([...(p.manualItemIds||[]),...historical])];
}
export const receiptLines=p=>[...(p?.lines||[]),...(p?.components||[])];
const receipts=p=>{const out=new Map();for(const l of receiptLines(p)){if(!l.receipt)continue;const r=l.receipt,key=JSON.stringify([r.itemId,r.condition]);out.set(key,(out.get(key)||0)+r.qty);}return out;};
export function adjustReceipts(s,old,p){
 const a=receipts(old),b=receipts(p);
 // Returned quantities are already removed. Preserve receipt identity when returns exist.
 const returns=(old?.refunds||[]).some(r=>Object.values(r.returns||{}).some(n=>n>0));
 if(returns&&JSON.stringify([...a].sort())!==JSON.stringify([...b].sort()))fail('This purchase has returned stock. Keep its received quantities and conditions unchanged; record any new purchase separately.');
 for(const key of new Set([...a.keys(),...b.keys()])){const delta=(b.get(key)||0)-(a.get(key)||0);if(!delta)continue;const[id,condition]=JSON.parse(key),item=s.items.find(i=>i.id===id);if(!item)fail('Received stock item not found');if(delta<0){const available=condition==='Used'?item.availableUsed:item.available-item.availableUsed;if(available < -delta)fail('Cannot reverse this receipt: requires '+(-delta)+' '+condition+' units, but only '+available+' are available. Installed: '+Object.values(item.installed).reduce((a,b)=>a+b,0)+'; consumed: '+item.consumed+'; removed/returned: '+item.removed+'. Not enough available stock; check these movements first.');}item.available+=delta;if(condition==='Used')item.availableUsed+=delta;}
}
export function historicalReceiptConflict(old,line,previous){
 if(previous&&!previous.receipt&&(previous.itemId||previous.relatedItems?.length))return true;
 if(!old||!line.itemId||previous?.receipt?.itemId===line.itemId)return false;
 return old.manualItemIds?.includes(line.itemId)||receiptLines(old).some(l=>!l.receipt&&(l.itemId===line.itemId||l.relatedItems?.includes(line.itemId)));
}
export const historicalReceiptMessage='This item is already linked to stock counted for this purchase. Keep the historical link. Record newly bought units as a separate purchase.';
export function receivePurchase(s,p,old,categoryNames){
 for(let index=0;index<receiptLines(p).length;index++){
  const l=receiptLines(p)[index];delete l.stockSearch;const previous=l.lineId?receiptLines(old).find(x=>x.lineId===l.lineId):receiptLines(old)[index];
  l.lineId=l.lineId||previous?.lineId||crypto.randomUUID();
  const mode=l.stockAction||(l.createStock?'create':l.receipt?'receive':'link');
  if(!old&&l.stockAction==='link'&&!l.itemId&&!l.relatedItems?.length)fail('Choose at least one inventory item or switch to Expense only.');
  if(!['receive','create','none','link'].includes(mode))fail('Choose a stock action');
  if(['receive','create'].includes(mode)){
   if(historicalReceiptConflict(old,l,previous))fail(historicalReceiptMessage);

   if(p.priceMode==='combined'&&p.lines.includes(l))fail('Receive bundle components separately from its price line.');
   if(!Number.isSafeInteger(l.qty)||l.qty<1)fail('Use a positive whole quantity');
   const condition=l.stockCondition||l.receipt?.condition||'New';if(!['New','Used'].includes(condition))fail('Select New or Used stock');
   if(mode==='create'){
    if(previous?.receipt){l.itemId=previous.receipt.itemId;}
    else {if(l.itemId||l.relatedItems?.length)fail('Choose existing stock or create a new item');l.itemId=crypto.randomUUID();s.items.push({id:l.itemId,name:l.name,category:l.inventoryCategory||(categoryNames.includes(l.category)?l.category:categoryNames[0]),assignment:l.assignment||{type:'shared'},available:0,availableUsed:0,installed:{},consumed:0,removed:0,compatible:l.compatible||[],archived:false,notes:''});}
   }
   const item=s.items.find(i=>i.id===l.itemId);if(!item)fail('Choose an active inventory item to receive');
   // Archiving must not block a correction to the purchase's non-stock fields.
   if(item.archived&&!(previous?.receipt?.itemId===item.id&&previous.receipt.qty===l.qty&&previous.receipt.condition===condition))fail('Choose an active inventory item to receive');
   if(l.relatedItems?.length)fail('A stock receipt must refer to one inventory item');
   l.receipt={itemId:item.id,qty:l.qty,condition};l.stockAction='receive';l.stockCondition=condition;delete l.createStock;
  }else {delete l.receipt;delete l.createStock;if(!previous||l.stockAction||previous.stockAction)l.stockAction=mode;if(mode==='none'){l.itemId='';l.relatedItems=[];}}
 }
 adjustReceipts(s,old,p);
}
export function validateReceipts(s){for(const p of s.purchases){const ids=new Set();for(const l of receiptLines(p)){if(l.lineId){if(ids.has(l.lineId))fail('Duplicate purchase lines');ids.add(l.lineId);}if(l.receipt){const r=l.receipt;if(r.itemId!==l.itemId||!s.items.some(i=>i.id===r.itemId)||r.qty!==l.qty||!['New','Used'].includes(r.condition)||(p.priceMode==='combined'&&p.lines.includes(l))||l.relatedItems?.length)fail('Invalid stock receipt');}}}}

export function validateComponents(s){for(const p of s.purchases){if(p.components===undefined)continue;if(!Array.isArray(p.components)||p.priceMode!=='combined')fail('Components require a combined-price purchase');for(const l of p.components){if(typeof l.name!=='string'||!l.name.trim()||!Number.isSafeInteger(l.qty)||l.qty<1||l.unit!==undefined)fail('Invalid bundle component; individual prices must remain unknown');if(l.itemId&&!s.items.some(i=>i.id===l.itemId))fail('Unknown component inventory');if(!l.receipt)fail('Bundle components must have a stock receipt');}}}
export function returnCapacity(p,id){return receiptLines(p).filter(l=>l.itemId===id&&!l.relatedItems?.length&&(p.priceMode!=='combined'||!p.lines.includes(l))).reduce((n,l)=>n+l.qty,0)-(p.refunds||[]).reduce((n,r)=>n+(r.returns?.[id]||0),0);}
export function duplicatePurchases(s,p){const key=x=>JSON.stringify([x.date,(x.supplier||'').trim().toLowerCase(),x.shipping,x.discount,x.lines.map(l=>[l.name.trim().toLowerCase(),l.qty,l.unit]).sort()]);return s.purchases.filter(x=>x.id!==p.id&&(key(x)===key(p)||(p.reference&&x.reference===p.reference&&x.supplier===p.supplier)));}
