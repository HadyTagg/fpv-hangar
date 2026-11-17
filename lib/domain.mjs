import {checkEdit} from './edit-guard.mjs';
import {createInventory} from './inventory-purchase.mjs';
import {recordStockHistory,validateStockHistory,receivePurchase,adjustReceipts,validateReceipts,validateComponents,receiptLines,returnCapacity,duplicatePurchases} from './stock.mjs';
import {validateCategorySpending,migrateCategories,refundShares} from './category-spending.mjs';
import {financialView,categoryNames,upgradeOrganisation,validateOrganisation,changeCategory,assignmentLabel,resolveCategory,SHARED,UNALLOCATED} from './organisation.mjs';
import {linkedItems,categoryAmounts,spendingCategories,purposes,purchaseCategory,splitPennies} from './spending.mjs';
export function aircraftLinks(item) {
 return [...new Set([...item.compatible, ...Object.keys(item.installed).filter(id => item.installed[id] > 0)])];
}

export const categories=['Aircraft','Equipment','Motors','Propellers','Frames','Electronics','Batteries','Chargers','Tools','Accessories','Compliance & software','Other'];
export const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);
export const total=p=>p.lines.reduce((n,l)=>n+l.qty*l.unit,0)+p.shipping-p.discount;
export const net=p=>total(p)-p.refunds.reduce((n,r)=>n+r.amount,0);
export const owned=i=>i.available+Object.values(i.installed).reduce((n,v)=>n+v,0);
const ok=(v,m)=>{if(!v)throw Error(m)},int=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000,txt=v=>typeof v==='string'&&v.trim().length>0&&v.length<=500;
const validDate=d=>d===''||(/^\d{4}-\d{2}-\d{2}$/.test(d)&&new Date(d).toISOString().slice(0,10)===d);
export const readableActivity=entry=>!!entry&&typeof entry.id==='string'&&entry.id.trim()!==''&&typeof entry.text==='string'&&entry.text.trim()!==''&&typeof entry.at==='string'&&Number.isFinite(Date.parse(entry.at));
export function validate(s){ok(s?.version===1&&['aircraft','items','purchases','activity','references','importNotes'].every(k=>Array.isArray(s[k])),'Invalid backup format');for(const k of ['aircraft','items','purchases']){ok(s[k].length<10000,'Too many records');ok(new Set(s[k].map(x=>x.id)).size===s[k].length,'Duplicate identifiers');for(const x of s[k]){ok(txt(x.id)&&!['__proto__','constructor','prototype'].includes(x.id),'Missing or unsafe identifier');for(const k of ['name','notes','photo','date','supplier','reference','location','condition'])ok(x[k]===undefined||typeof x[k]==='string','Invalid text field');}}
 validateOrganisation(s);const allowedCategories=categoryNames(s),financialCategories=categoryNames(financialView(s));const targets=new Set([...s.aircraft,...(s.projects||[])].map(a=>a.id));targets.add(SHARED);targets.add(UNALLOCATED);ok(new Set((s.projects||[]).map(a=>a.id)).size===(s.projects||[]).length,'Duplicate projects');for(const a of s.projects||[])ok(txt(a.id)&&!['__proto__','constructor','prototype'].includes(a.id)&&txt(a.name)&&!s.aircraft.some(x=>x.id===a.id),'Invalid project');const aids=new Set(s.aircraft.map(a=>a.id)),ids=new Set(s.items.map(i=>i.id));s.aircraft.forEach(a=>ok(txt(a.name),'Aircraft name required'));
 for(const i of s.items){i.availableUsed ??= 0;ok(int(i.availableUsed)&&i.availableUsed<=i.available,'Invalid used stock quantity');ok(txt(i.name)&&allowedCategories.includes(i.category),'Item name/category required');ok(int(i.available)&&int(i.consumed)&&int(i.removed),'Invalid stock quantity');ok(i.installed&&typeof i.installed==='object'&&!Array.isArray(i.installed),'Invalid installed stock');ok(Array.isArray(i.compatible)&&i.compatible.every(id=>aids.has(id)),'Invalid aircraft link');for(const[id,n]of Object.entries(i.installed))ok(aids.has(id)&&int(n),'Invalid installed stock');}
 for(const p of s.purchases){ok(p.manualItemIds===undefined||(Array.isArray(p.manualItemIds)&&new Set(p.manualItemIds).size===p.manualItemIds.length&&p.manualItemIds.every(id=>ids.has(id))),'Invalid manual inventory links');ok(typeof p.date==='string'&&validDate(p.date),'Invalid date');ok(Array.isArray(p.lines)&&p.lines.length>0&&int(p.shipping)&&int(p.discount),'Invalid purchase');ok(!p.aircraft||targets.has(p.aircraft),'Unknown aircraft or project');ok(!p.categoryOverride||financialCategories.includes(p.categoryOverride),'Invalid spending category');ok(!p.mixedCategory||financialCategories.includes(p.mixedCategory),'Unknown category');ok(!p.purpose||purposes.includes(p.purpose),'Invalid purpose');if(p.allocations){ok(Array.isArray(p.allocations)&&new Set(p.allocations.map(a=>a.target)).size===p.allocations.length,'Duplicate allocations');for(const a of p.allocations)ok(targets.has(a.target)&&int(a.amount)&&a.amount>0,'Invalid cost allocation');ok(p.allocations.reduce((n,a)=>n+a.amount,0)<=total(p),'Allocated costs exceed purchase total');}ok(!p.scope||['shared','unallocated'].includes(p.scope),'Invalid spending assignment');for(const l of p.lines){ok(!l.reportingCategory||financialCategories.includes(l.reportingCategory),'Unknown reporting category');ok(txt(l.name)&&txt(l.category)&&int(l.qty)&&l.qty>0&&int(l.unit),'Invalid purchase line');ok(!l.itemId||ids.has(l.itemId),'Unknown stock link');ok(!l.relatedItems||(Array.isArray(l.relatedItems)&&l.relatedItems.every(id=>ids.has(id))),'Invalid historical stock link');}ok(int(total(p)),'Discount exceeds purchase total');ok(Array.isArray(p.refunds)&&new Set(p.refunds.map(r=>r.id)).size===p.refunds.length,'Invalid refunds');const returned=Object.create(null);for(const r of p.refunds){ok(txt(r.id)&&int(r.amount)&&(r.amount>0||Object.values(r.returns||{}).some(n=>n>0))&&r.date&&validDate(r.date),'Invalid refund');ok(r.returns===undefined||(r.returns&&typeof r.returns==='object'&&!Array.isArray(r.returns)),'Invalid returned quantities');for(const[id,n]of Object.entries(r.returns||{})){ok(ids.has(id)&&int(n),'Invalid returned quantity');returned[id]=(returned[id]||0)+n;}}for(const r of p.refunds)if(r.returnConditions!==undefined){ok(r.returnConditions&&typeof r.returnConditions==='object'&&!Array.isArray(r.returnConditions),'Invalid return conditions');for(const[id,c]of Object.entries(r.returnConditions))ok(ids.has(id)&&['New','Used'].includes(c)&&id in (r.returns||{}),'Invalid return condition');}ok(net(p)>=0,'Refund exceeds purchase total');for(const[id,n]of Object.entries(returned))ok(n<=receiptLines(p).filter(l=>l.itemId===id).reduce((n,l)=>n+l.qty,0),'Return exceeds purchased quantity');}
 validateCategorySpending(s);validateStockHistory(s);validateReceipts(s);validateComponents(s);
 return s;
}
export function conditionSummary(item) {
 const used = item.availableUsed || 0;
 const installed = Object.values(item.installed || {}).reduce((sum, quantity) => sum + quantity, 0);
 return [item.available-used ? `${item.available-used} New` : '', used ? `${used} Used (available)` : '', installed ? `${installed} Used (installed)` : ''].filter(Boolean).join(' · ') || 'No stock';
}
function takeAvailable(item, quantity, condition) {
 const used = item.availableUsed || 0;
 const fresh = item.available - used;
 if (condition === 'Used') {
  ok(used >= quantity, 'Not enough available Used stock');
  item.availableUsed -= quantity;
 } else if (condition === 'New') {
  ok(fresh >= quantity, 'Not enough available New stock');
 } else {
  item.availableUsed -= Math.min(used, quantity);
 }
 item.available -= quantity;
}
function fingerprint(p){return JSON.stringify([p.date,(p.supplier||'').trim().toLowerCase(),p.shipping,p.discount,p.lines.map(l=>[l.name.trim().toLowerCase(),l.qty,l.unit]).sort()])}
function savePurchase(s,value,confirmed=[]){
 const old=s.purchases.find(x=>x.id===value.id);
 // Omitted fields retain their saved value. Explicit empty arrays remove entries.
 // Resolve the complete purchase before calculating any stock differences.
 const p=structuredClone({...old,...value});
 const duplicates=duplicatePurchases(s,p);ok(!duplicates.some(x=>!confirmed.includes(x.id)), 'Possible duplicate purchase: review the matching records and confirm this is a separate order.');
 delete p.confirmDuplicateIds;
 p.refunds=old?.refunds||[];
 for(const l of p.lines)l.reportingCategory=resolveCategory(financialView(s),l);if((p.priceMode==='combined'||p.allocations?.length)&&new Set(p.lines.map(l=>l.reportingCategory)).size>1)p.mixedCategory=p.mixedCategory||resolveCategory(financialView(s),{category:'Other',categoryManual:true});
 receivePurchase(s,p,old,categoryNames(s));
 if(old)s.purchases[s.purchases.indexOf(old)]=p;else s.purchases.push(p);

}
export function apply(state,cmd){checkEdit(state,cmd);let s=validate(structuredClone(state));if(cmd.type==='createInventory'){createInventory(s,cmd,savePurchase);}else if(cmd.type==='migrateCategories'){s=upgradeOrganisation(s);migrateCategories(s,cmd);}else if(cmd.type==='restore')s=validate(cmd.data);else if(cmd.type==='category'){s=upgradeOrganisation(s);changeCategory(s,cmd);}else if(cmd.type==='aircraft'){const old=s.aircraft.find(a=>a.id===cmd.value.id);if(old)Object.assign(old,cmd.value);else s.aircraft.push(cmd.value)}else if(cmd.type==='item'){const old=s.items.find(i=>i.id===cmd.value.id);if(old){const{available,availableUsed,installed,consumed,removed,condition,...details}=cmd.value;Object.assign(old,details)}else {
 const item = cmd.value;
 // Older clients supply a single condition. The stock split takes precedence when supplied.
 const availableUsed = item.availableUsed ?? (item.condition === 'Used' ? item.available : 0);
 s.items.push({ ...item, assignment:item.assignment||{type:'shared'}, availableUsed, installed: {}, consumed: 0, removed: 0 });
}}else if(cmd.type==='stock'){const i=s.items.find(i=>i.id===cmd.id),n=cmd.qty;ok(i,'Item not found');ok(int(n)&&n>0,'Use a positive whole quantity');ok(cmd.condition===undefined||['','auto','New','Used'].includes(cmd.condition),'Choose New or Used stock');if(cmd.action==='mark-used'){ok(i.available-i.availableUsed>=n,'Not enough available New stock');i.availableUsed+=n;}else if(cmd.action==='add'){i.available+=n;if(cmd.condition==='Used')i.availableUsed+=n;}else if(cmd.action==='uninstall'){ok((i.installed[cmd.aircraft]||0)>=n,'Not enough installed stock');i.installed[cmd.aircraft]-=n;i.available+=n;i.availableUsed+=n;}else{ok(i.available>=n,'Not enough available stock');ok(['install','consume','remove'].includes(cmd.action),'Unknown stock action');takeAvailable(i,n,cmd.condition);if(cmd.action==='install'){ok(s.aircraft.some(a=>a.id===cmd.aircraft&&!a.archived),'Select an active aircraft');i.installed[cmd.aircraft]=(i.installed[cmd.aircraft]||0)+n;}else if(cmd.action==='consume')i.consumed+=n;else i.removed+=n;}}
 else if(cmd.type==='project'){ok(!s.categoryWorkflowRevision,'Projects have been retired');s.projects??=[];const old=s.projects.find(p=>p.id===cmd.value.id);if(old)Object.assign(old,cmd.value);else s.projects.push(cmd.value);}
 else if(cmd.type==='deletePurchase'){ok(s.purchases.some(p=>p.id===cmd.id),'Purchase not found');const purchase=s.purchases.find(p=>p.id===cmd.id);ok(!purchase.refunds.some(r=>Object.values(r.returns||{}).some(n=>n>0)),'This purchase has returned stock. Reverse each physical return in Payment summary before deleting it.');adjustReceipts(s,purchase,null);s.purchases=s.purchases.filter(p=>p.id!==cmd.id);}
 else if(cmd.type==='linkInventory'){const p=s.purchases.find(p=>p.id===cmd.id);ok(p,'Purchase not found');if(cmd.editBundleLinks && p.priceMode==='combined'){
   for(const line of p.lines){
    const retained=id=>cmd.itemIds.includes(id)||p.refunds.some(r=>r.returns?.[id]>0);
    if(line.itemId&&!retained(line.itemId))line.itemId='';
    if(line.relatedItems)line.relatedItems=line.relatedItems.filter(retained);
   }
   const lineLinks=new Set(receiptLines(p).flatMap(l=>[l.itemId,...(l.relatedItems||[])]));
   p.manualItemIds=cmd.itemIds.filter(id=>!lineLinks.has(id));
  }else p.manualItemIds=cmd.itemIds;}
 else if(cmd.type==='purchaseV2'){
 savePurchase(s,cmd.value,cmd.confirmDuplicateIds||[]);
 }else if(cmd.type==='purchase'){
 const p=structuredClone(cmd.value),old=s.purchases.find(x=>x.id===p.id);
 if(old)ok(!old.refunds.length,'A purchase with refunds cannot be edited through the older purchase form');
 p.lines=p.lines.map(l=>({...l,stockAction:l.stockAction||(l.receipt?'receive':old?'link':l.track?'create':l.itemId?'receive':'none')}));
 savePurchase(s,p);
 }else if(cmd.type==='reverseRefund'){
  const purchase=s.purchases.find(p=>p.id===cmd.id);
  const refund=purchase?.refunds.find(r=>r.id===cmd.refundId);
  ok(refund,'Refund or return no longer exists');
  for(const [id,qty] of Object.entries(refund.returns||{})){
   if(!qty)continue;
   const item=s.items.find(i=>i.id===id),condition=refund.returnConditions?.[id]||cmd.conditions?.[id];
   ok(item&&item.removed>=qty,'Removed stock cannot be reconciled for this return');
   ok(['New','Used'].includes(condition),'Choose the original condition for each returned item');
   item.available+=qty;item.removed-=qty;
   if(condition==='Used')item.availableUsed+=qty;
  }
  purchase.refunds=purchase.refunds.filter(r=>r.id!==refund.id);
 }else if(cmd.type==='refund'){const p=s.purchases.find(p=>p.id===cmd.id);ok(p,'Purchase not found');ok(!p.refunds.some(r=>r.id===cmd.value.id),'Refund already recorded');for(const[id,n]of Object.entries(cmd.value.returns||{})){const i=s.items.find(i=>i.id===id);ok(i&&int(n)&&i.available>=n,'Returned stock must be available first');ok(n<=returnCapacity(p,id),'Return exceeds known purchased quantity. Bundle price lines do not represent component quantities.');const condition=cmd.value.returnConditions?.[id];ok(n===0||['New','Used'].includes(condition),'Choose New or Used for each returned item');takeAvailable(i,n,condition);i.removed+=n;}p.refunds.push(cmd.value);}else throw Error('Unknown action');
 if(cmd.type!=='restore')recordStockHistory(state,s,cmd);
 s.activity.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),text:cmd.label||cmd.type});s.activity=s.activity.slice(0,150);return validate(s);
}
function distribute(n,weights){const keys=Object.keys(weights),sum=Object.values(weights).reduce((s,n)=>s+n,0),out=Object.create(null);let left=n;keys.forEach((k,j)=>{out[k]=j===keys.length-1?left:Math.floor(n*(sum?weights[k]/sum:1/keys.length));left-=out[k]});return out;}
export function report(s,{from='',to='',category='',aircraft=''}={}){
 const out=[];
 for(const p of s.purchases){
  if(aircraft&&p.aircraft!==aircraft)continue;
  const weights=Object.create(null);
  p.lines.forEach(l=>weights[l.category]=(weights[l.category]||0)+l.unit*l.qty);
  const allocations=distribute(total(p),weights),remaining={...allocations};
  const add=(date,amount,refund,values)=>{
   if((from&&(!date||date<from))||(to&&(!date||date>to)))return;
   if(category&&!(category in weights))return;
   out.push({p,date,value:(refund?-1:1)*(category?values[category]:amount),refund});
  };
  add(p.date,total(p),false,allocations);
  for(const r of p.refunds){
   const shares=splitPennies(r.amount,Object.entries(remaining));
   for(const key of Object.keys(remaining))remaining[key]-=shares[key];
   add(r.date,r.amount,true,shares);
  }
 }
 return out;
}
export function csv(rows){return '\uFEFF'+rows.map(r=>r.map(v=>{const raw=String(v??'');const safe=(!/^-?\d+(?:\.\d+)?$/.test(raw)&&/^[\s\u0000-\u001f]*[=+@-]/.test(raw)||/^[\t\r\n]/.test(raw))?"'"+raw:raw;return '"'+safe.replaceAll('"','""')+'"';}).join(',')).join('\r\n')}
const gbp=n=>(n/100).toFixed(2), ukDate=d=>d?d.split('-').reverse().join('/'):'', jsonValue=v=>JSON.stringify(v??null);
export function exportRows(s,kind){
 if(kind==='inventory')return [['ID','Name','Item type','Available','Installed','Consumed','Removed/returned','Compatible aircraft','Notes','Available New','Available Used','Reserved for','Reservation data','Archived','Location','Condition','Purchase links','Known unit prices GBP'],...s.items.map(i=>{const links=s.purchases.flatMap(p=>receiptLines(p).filter(l=>l.itemId===i.id||l.relatedItems?.includes(i.id)).map(l=>({p,l})));return [i.id,i.name,i.category,i.available,jsonValue(i.installed),i.consumed,i.removed,i.compatible.map(id=>s.aircraft.find(a=>a.id===id)?.name).join('; '),i.notes,i.available-(i.availableUsed||0),i.availableUsed||0,assignmentLabel(s,i.assignment),jsonValue(i.assignment),!!i.archived,i.location,conditionSummary(i),s.purchases.filter(p=>linkedItems(p).includes(i.id)).map(p=>p.id).join('; '),links.filter(({p,l})=>p.priceMode!=='combined'&&!l.relatedItems?.length).map(({p,l})=>p.id+': '+gbp(l.unit)).join('; ')];})];
 if(kind==='aircraft')return [['ID','Name','Purchase date','Archived','Notes','Photo present','Installed stock','Compatible stock'],...s.aircraft.map(a=>[a.id,a.name,ukDate(a.date),!!a.archived,a.notes,!!a.photo,jsonValue(s.items.filter(i=>i.installed[a.id]).map(i=>({id:i.id,quantity:i.installed[a.id]}))),s.items.filter(i=>i.compatible.includes(a.id)).map(i=>i.id).join('; ')])];
 if(kind==='purchase-lines')return [['Transaction ID','Purchase date','Line number','Item','Quantity','Unit price GBP (blank if bundle)','Line price GBP (blank if bundle)','Bundle/order total GBP (first line only)','Item type','Reporting category','Inventory ID','Related inventory IDs','Pricing mode','Received quantity','Received condition','Bundle price line GBP'],...s.purchases.flatMap(p=>receiptLines(p).map((l,index)=>[p.id,ukDate(p.date),index+1,l.name,l.qty,p.priceMode==='combined'||l.relatedItems?.length?'':gbp(l.unit),p.priceMode==='combined'||l.relatedItems?.length?'':gbp(l.unit*l.qty),p.priceMode==='combined'&&index===0?gbp(total(p)):'',l.category,l.reportingCategory,l.itemId,(l.relatedItems||[]).join('; '),p.priceMode||'legacy',l.receipt?.qty??'',l.receipt?.condition??'',p.priceMode==='combined'&&index<p.lines.length?gbp(l.unit*l.qty):'']))];
 if(kind==='refunds')return [['Transaction ID','Refund ID','Purchase date','Refund date','Supplier','Refund GBP','Net effect GBP','Returned stock','Return conditions (blank if not recorded)','Category allocations GBP','Notes'],...s.purchases.flatMap(p=>p.refunds.map((r,index)=>[p.id,r.id,ukDate(p.date),ukDate(r.date),p.supplier,gbp(r.amount),gbp(-r.amount),jsonValue(r.returns),r.returnConditions?jsonValue(r.returnConditions):'',jsonValue(Object.fromEntries(Object.entries(refundShares(p)[index]).map(([k,v])=>[k,gbp(v)]))),r.notes||r.reason||'']))];
 if(kind==='allocations')return [['Transaction ID','Event','Refund ID','Date','Category','Net effect GBP'],...s.purchases.flatMap(p=>[...Object.entries(categoryAmounts(p)).map(([category,n])=>[p.id,'Purchase','',ukDate(p.date),category,gbp(n)]),...p.refunds.flatMap((r,index)=>Object.entries(refundShares(p)[index]).map(([category,n])=>[p.id,'Refund',r.id,ukDate(r.date),category,gbp(-n)]))])];
 return [['Transaction ID','Date','Supplier','Order reference','Items','Gross GBP','Refunds GBP','Net GBP','Notes','Category allocations GBP','Refund category allocations GBP','Delivery GBP','Discount GBP','Inventory links','Refund dates','Aircraft / project','Historical target splits','Pricing mode'],...s.purchases.map(p=>[p.id,ukDate(p.date),p.supplier,p.reference,p.lines.map(l=>`${l.qty} × ${l.name}`).join('; '),gbp(total(p)),gbp(total(p)-net(p)),gbp(net(p)),p.notes,jsonValue(Object.fromEntries(Object.entries(categoryAmounts(p)).map(([k,v])=>[k,gbp(v)]))),jsonValue(refundShares(p).map(shares=>Object.fromEntries(Object.entries(shares).map(([k,v])=>[k,gbp(v)])))),gbp(p.shipping),gbp(p.discount),linkedItems(p).join('; '),p.refunds.map(r=>ukDate(r.date)).join('; '),p.aircraft||p.scope||'',jsonValue(p.allocations),p.priceMode||'legacy'])];
}
