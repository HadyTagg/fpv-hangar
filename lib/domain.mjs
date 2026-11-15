import {spendingCategories,purposes,purchaseCategory} from './spending.mjs';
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
export function validate(s){ok(s?.version===1&&['aircraft','items','purchases','activity','references','importNotes'].every(k=>Array.isArray(s[k])),'Invalid backup format');for(const k of ['aircraft','items','purchases']){ok(s[k].length<10000,'Too many records');ok(new Set(s[k].map(x=>x.id)).size===s[k].length,'Duplicate identifiers');for(const x of s[k]){ok(txt(x.id),'Missing identifier');for(const k of ['name','notes','photo','date','supplier','reference','location','condition'])ok(x[k]===undefined||typeof x[k]==='string','Invalid text field');}}
 const targets=new Set([...s.aircraft,...(s.projects||[])].map(a=>a.id));ok(new Set((s.projects||[]).map(a=>a.id)).size===(s.projects||[]).length,'Duplicate projects');for(const a of s.projects||[])ok(txt(a.id)&&txt(a.name)&&!s.aircraft.some(x=>x.id===a.id),'Invalid project');const aids=new Set(s.aircraft.map(a=>a.id)),ids=new Set(s.items.map(i=>i.id));s.aircraft.forEach(a=>ok(txt(a.name),'Aircraft name required'));
 for(const i of s.items){i.availableUsed ??= 0;ok(int(i.availableUsed)&&i.availableUsed<=i.available,'Invalid used stock quantity');ok(txt(i.name)&&categories.includes(i.category),'Item name/category required');ok(int(i.available)&&int(i.consumed)&&int(i.removed),'Invalid stock quantity');ok(i.installed&&Array.isArray(i.compatible)&&i.compatible.every(id=>aids.has(id)),'Invalid aircraft link');for(const[id,n]of Object.entries(i.installed))ok(aids.has(id)&&int(n),'Invalid installed stock');}
 for(const p of s.purchases){ok(typeof p.date==='string'&&validDate(p.date),'Invalid date');ok(Array.isArray(p.lines)&&p.lines.length>0&&int(p.shipping)&&int(p.discount),'Invalid purchase');ok(!p.aircraft||targets.has(p.aircraft),'Unknown aircraft or project');ok(!p.categoryOverride||spendingCategories.includes(p.categoryOverride),'Invalid spending category');ok(!p.purpose||purposes.includes(p.purpose),'Invalid purpose');if(p.allocations){ok(Array.isArray(p.allocations)&&new Set(p.allocations.map(a=>a.target)).size===p.allocations.length,'Duplicate allocations');for(const a of p.allocations)ok(targets.has(a.target)&&int(a.amount)&&a.amount>0,'Invalid cost allocation');ok(p.allocations.reduce((n,a)=>n+a.amount,0)<=total(p),'Allocated costs exceed purchase total');}for(const l of p.lines){ok(txt(l.name)&&categories.includes(l.category)&&int(l.qty)&&l.qty>0&&int(l.unit),'Invalid purchase line');ok(!l.itemId||ids.has(l.itemId),'Unknown stock link');ok(!l.relatedItems||(Array.isArray(l.relatedItems)&&l.relatedItems.every(id=>ids.has(id))),'Invalid historical stock link');}ok(int(total(p)),'Discount exceeds purchase total');ok(Array.isArray(p.refunds)&&new Set(p.refunds.map(r=>r.id)).size===p.refunds.length,'Invalid refunds');const returned={};for(const r of p.refunds){ok(txt(r.id)&&int(r.amount)&&r.amount>0&&r.date&&validDate(r.date),'Invalid refund');for(const[id,n]of Object.entries(r.returns||{})){ok(ids.has(id)&&int(n),'Invalid returned quantity');returned[id]=(returned[id]||0)+n;}}ok(net(p)>=0,'Refund exceeds purchase total');for(const[id,n]of Object.entries(returned))ok(n<=p.lines.filter(l=>l.itemId===id).reduce((n,l)=>n+l.qty,0),'Return exceeds purchased quantity');}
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
export function apply(state,cmd){let s=validate(structuredClone(state));if(cmd.type==='restore')s=validate(cmd.data);else if(cmd.type==='aircraft'){const old=s.aircraft.find(a=>a.id===cmd.value.id);if(old)Object.assign(old,cmd.value);else s.aircraft.push(cmd.value)}else if(cmd.type==='item'){const old=s.items.find(i=>i.id===cmd.value.id);if(old){const{available,availableUsed,installed,consumed,removed,condition,...details}=cmd.value;Object.assign(old,details)}else {
 const item = cmd.value;
 // Older clients supply a single condition. The stock split takes precedence when supplied.
 const availableUsed = item.availableUsed ?? (item.condition === 'Used' ? item.available : 0);
 s.items.push({ ...item, availableUsed, installed: {}, consumed: 0, removed: 0 });
}}else if(cmd.type==='stock'){const i=s.items.find(i=>i.id===cmd.id),n=cmd.qty;ok(i,'Item not found');ok(int(n)&&n>0,'Use a positive whole quantity');if(cmd.action==='mark-used'){ok(i.available-i.availableUsed>=n,'Not enough available New stock');i.availableUsed+=n;}else if(cmd.action==='add'){i.available+=n;if(cmd.condition==='Used')i.availableUsed+=n;}else if(cmd.action==='uninstall'){ok((i.installed[cmd.aircraft]||0)>=n,'Not enough installed stock');i.installed[cmd.aircraft]-=n;i.available+=n;i.availableUsed+=n;}else{ok(i.available>=n,'Not enough available stock');ok(['install','consume','remove'].includes(cmd.action),'Unknown stock action');takeAvailable(i,n,cmd.condition);if(cmd.action==='install'){ok(s.aircraft.some(a=>a.id===cmd.aircraft&&!a.archived),'Select an active aircraft');i.installed[cmd.aircraft]=(i.installed[cmd.aircraft]||0)+n;}else if(cmd.action==='consume')i.consumed+=n;else i.removed+=n;}}
 else if(cmd.type==='project'){s.projects??=[];const old=s.projects.find(p=>p.id===cmd.value.id);if(old)Object.assign(old,cmd.value);else s.projects.push(cmd.value);}
 else if(cmd.type==='deletePurchase'){ok(s.purchases.some(p=>p.id===cmd.id),'Purchase not found');s.purchases=s.purchases.filter(p=>p.id!==cmd.id);}
 else if(cmd.type==='purchaseV2'){
 const p=structuredClone(cmd.value),old=s.purchases.find(x=>x.id===p.id);
 ok(!s.purchases.some(x=>x.id!==p.id&&(fingerprint(x)===fingerprint(p)||(p.reference&&x.reference===p.reference&&x.supplier===p.supplier))),'Possible duplicate purchase: check your existing records');
 p.refunds=old?.refunds||[];
 for(const l of p.lines){if(l.createStock){ok(!l.itemId&&!l.relatedItems?.length&&p.priceMode!=='combined','Choose existing stock or create an individually priced item');l.itemId=crypto.randomUUID();s.items.push({id:l.itemId,name:l.name,category:l.category,available:l.qty,availableUsed:l.stockCondition==='Used'?l.qty:0,installed:{},consumed:0,removed:0,compatible:s.aircraft.some(a=>a.id===p.aircraft)?[p.aircraft]:[],archived:false,notes:''});delete l.createStock;}}
 // Existing links do not imply a stock receipt. Editing and deletion preserve stock.
 if(old)s.purchases[s.purchases.indexOf(old)]={...old,...p};else s.purchases.push(p);
 }else if(cmd.type==='purchase'){const p=structuredClone(cmd.value),old=s.purchases.find(p2=>p2.id===p.id);ok(!s.purchases.some(x=>x.id!==p.id&&(fingerprint(x)===fingerprint(p)||(p.reference&&x.reference===p.reference&&x.supplier===p.supplier))),'Possible duplicate purchase: check your existing records');if(old)ok(!old.refunds.length,'A purchase with refunds cannot be edited');p.refunds=old?.refunds||[];for(const l of p.lines){if(l.track&&!l.itemId){l.itemId=crypto.randomUUID();s.items.push({id:l.itemId,name:l.name,category:l.category,available:0,installed:{},consumed:0,removed:0,compatible:p.aircraft?[p.aircraft]:[],archived:false,review:false,notes:''})}}
 const delta={};for(const l of old?.lines||[])if(l.itemId)delta[l.itemId]=(delta[l.itemId]||0)-l.qty;for(const l of p.lines)if(l.itemId)delta[l.itemId]=(delta[l.itemId]||0)+l.qty;for(const[id,n]of Object.entries(delta)){const i=s.items.find(i=>i.id===id);ok(i&&i.available+n>=0,'Cannot reduce purchased quantity below used/installed stock');if(n<0)takeAvailable(i,-n);else i.available+=n;}if(old)s.purchases[s.purchases.indexOf(old)]=p;else s.purchases.push(p);
 }else if(cmd.type==='refund'){const p=s.purchases.find(p=>p.id===cmd.id);ok(p,'Purchase not found');ok(!p.refunds.some(r=>r.id===cmd.value.id),'Refund already recorded');for(const[id,n]of Object.entries(cmd.value.returns||{})){const i=s.items.find(i=>i.id===id);ok(i&&int(n)&&i.available>=n,'Returned stock must be available first');takeAvailable(i,n);i.removed+=n;}p.refunds.push(cmd.value);}else throw Error('Unknown action');
 s.activity.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),text:cmd.label||cmd.type});s.activity=s.activity.slice(0,150);return validate(s);
}
function distribute(n,weights){const keys=Object.keys(weights),sum=Object.values(weights).reduce((s,n)=>s+n,0),out={};let left=n;keys.forEach((k,j)=>{out[k]=j===keys.length-1?left:Math.floor(n*(sum?weights[k]/sum:1/keys.length));left-=out[k]});return out;}
export function report(s,{from='',to='',category='',aircraft=''}={}){const out=[];for(const p of s.purchases){if(aircraft&&p.aircraft!==aircraft)continue;const weights={};p.lines.forEach(l=>weights[l.category]=(weights[l.category]||0)+l.unit*l.qty);const allocations=distribute(total(p),weights);const add=(date,amount,refund)=>{if((from&&(!date||date<from))||(to&&(!date||date>to)))return;if(category&&!(category in weights))return;const vals=refund?distribute(amount,allocations):allocations;out.push({p,date,value:(refund?-1:1)*(category?vals[category]:amount),refund})};add(p.date,total(p),false);for(const r of p.refunds)add(r.date,r.amount,true);}return out;}
export function csv(rows){return '\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')}
export function exportRows(s,kind){if(kind==='inventory')return [['ID','Name','Category','Available','Installed','Consumed','Removed/returned','Compatible aircraft','Notes','Available New','Available Used'],...s.items.map(i=>[i.id,i.name,i.category,i.available,JSON.stringify(i.installed),i.consumed,i.removed,i.compatible.map(id=>s.aircraft.find(a=>a.id===id)?.name).join('; '),i.notes,i.available-(i.availableUsed||0),i.availableUsed||0])];if(kind==='aircraft')return [['ID','Name','Purchase date','Archived','Notes'],...s.aircraft.map(a=>[a.id,a.name,a.date,a.archived,a.notes])];return [['Transaction ID','Date','Supplier','Order reference','Aircraft','Items','Shipping GBP','Discount GBP','Refunds GBP','Net GBP','Notes','Category','Cost allocations'],...s.purchases.map(p=>[p.id,p.date,p.supplier,p.reference,s.aircraft.find(a=>a.id===p.aircraft)?.name,p.lines.map(l=>`${l.qty} × ${l.name} @ ${(l.unit/100).toFixed(2)} [${l.category}]`).join('; '),(p.shipping/100).toFixed(2),(p.discount/100).toFixed(2),p.refunds.map(r=>`${r.date}: ${(r.amount/100).toFixed(2)}`).join('; '),(net(p)/100).toFixed(2),p.notes,purchaseCategory(p),JSON.stringify(p.allocations||[])])];}
