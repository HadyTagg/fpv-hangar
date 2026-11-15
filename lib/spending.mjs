export const spendingCategories = ['Aircraft', 'Batteries', 'Electronics', 'Propellers', 'Frames and Components', 'Antennas', 'Tools and Accessories', 'Other'];
export const purposes = ['Original aircraft', 'Upgrade / modification', 'Replacement parts', 'Other'];
export const gross = p => p.lines.reduce((n,l) => n+l.qty*l.unit,0)+p.shipping-p.discount;
export const balance = p => gross(p)-p.refunds.reduce((n,r)=>n+r.amount,0);
export function suggestCategory(name='', category='') {
 if (/antenna|aerial/i.test(name)) return 'Antennas';
 if (category==='Aircraft') return 'Aircraft';
 if (/batter(y|ies)|lipo|\blava\b/i.test(name)||category==='Batteries') return 'Batteries';
 if (/propeller|\bprops?\b/i.test(name)||category==='Propellers') return 'Propellers';
 if (/motor|frame|canopy|bracket/i.test(name)||['Motors','Frames'].includes(category)) return 'Frames and Components';
 if (/flight controller|\baio\b|\besc\b|receiver|\bvtx\b|goggles|camera|\bo4\b/i.test(name)||category==='Electronics') return 'Electronics';
 if (['Tools','Accessories','Chargers','Equipment'].includes(category)||/tool|charger|solder|glue/i.test(name)) return 'Tools and Accessories';
 return 'Other';
}
export function purchaseCategory(p) {
 if(p.categoryOverride) return p.categoryOverride;
 const cats=[...new Set(p.lines.map(l=>suggestCategory(l.name,l.category)))];
 return cats.length===1?cats[0]:'Other';
}
// Largest-remainder allocation conserves pennies, including small refunds.
export function splitPennies(amount,entries) {
 const sum=entries.reduce((n,e)=>n+e[1],0);
 if(!sum)return Object.fromEntries(entries.map(([k])=>[k,0]));
 const rows=entries.map(([k,w],i)=>({k,i,n:Math.floor(amount*w/sum),r:amount*w%sum}));
 let left=amount-rows.reduce((n,r)=>n+r.n,0);
 for(const r of [...rows].sort((a,b)=>b.r-a.r||a.i-b.i))if(left-->0)r.n++;
 return Object.fromEntries(rows.map(r=>[r.k,r.n]));
}
export function purchaseTargets(p) {
 const allocations=p.allocations||[];
 if(!allocations.length)return {[p.aircraft||'']:gross(p)};
 const out=Object.fromEntries(allocations.map(a=>[a.target,a.amount]));
 const remainder=gross(p)-allocations.reduce((n,a)=>n+a.amount,0);
 if(remainder)out['']=remainder;
 return out;
}
export function spendingReport(s,{from='',to='',category='',aircraft='',supplier='',min='',max=''}={}) {
 const out=[];
 for(const p of s.purchases) {
  if(category&&purchaseCategory(p)!==category||supplier&&p.supplier!==supplier)continue;
  if(min!==''&&balance(p)<Math.round(Number(min)*100)||max!==''&&balance(p)>Math.round(Number(max)*100))continue;
  const targets=purchaseTargets(p),target=aircraft==='unallocated'?'':aircraft;
  if(aircraft&&!(target in targets))continue;
  const add=(date,amount,refund)=>{
   if(from&&(!date||date<from)||to&&(!date||date>to))return;
   const shares=refund?splitPennies(amount,Object.entries(targets)):targets;
   out.push({p,date,refund,value:(refund?-1:1)*(aircraft?(shares[target]||0):amount)});
  };
  add(p.date,gross(p),false);p.refunds.forEach(r=>add(r.date,r.amount,true));
 }
 return out;
}
export function linkedItems(p){return [...new Set(p.lines.flatMap(l=>[l.itemId,...(l.relatedItems||[])].filter(Boolean)))];}
export function aircraftCosts(s,id) {
 const entries=spendingReport(s,{aircraft:id}),breakdown=Object.fromEntries(purposes.map(k=>[k,0]));
 for(const e of entries)breakdown[e.p.purpose||(purchaseCategory(e.p)==='Aircraft'?'Original aircraft':'Other')]+=e.value;
 let installed=0,unknown=0;
 for(const i of s.items) {
  const qty=i.installed[id]||0;if(!qty)continue;
  const lines=s.purchases.flatMap(p=>p.lines.filter(l=>l.itemId===i.id||l.relatedItems?.includes(i.id)).map(l=>({p,l})));
  // A bundle is not a unit valuation; never divide its combined price across contents.
  if(!lines.length||lines.some(({p,l})=>p.priceMode==='combined'||l.relatedItems?.length||l.unit===0||p.refunds.length)){unknown+=qty;continue;}
  const units=lines.reduce((n,{l})=>n+l.qty,0),cost=lines.reduce((n,{l})=>n+l.qty*l.unit,0);
  installed+=Math.round(cost/units*qty);
 }
 return {total:entries.reduce((n,e)=>n+e.value,0),breakdown,installed,unknown};
}
export function upgradeSpending(input) {
 if(input.spendingRevision===1)return input;
 const s=structuredClone(input);s.projects??=[];
 for(const p of s.purchases) {
  p.priceMode=p.lines.some(l=>l.relatedItems?.length||/bundle|order|spares|set|batteries|antennas|propellers/i.test(l.name))?'combined':'itemised';
  p.purpose=purchaseCategory(p)==='Aircraft'?'Original aircraft':'Other';
 }
 s.spendingRevision=1;return s;
}
export function emptyHangar(){return {version:1,aircraft:[],items:[],purchases:[],projects:[],activity:[],references:[],importNotes:[],importRevision:'stock-spend-report-2026-11-15',aircraftIdentityRevision:'meteor65-pro-o4-confirmed',confirmedRecordsRevision:'confirmed-records-2026-11-15',conditionRevision:'installed-stock-conditions-v1',unitConditionsRevision:1,inventoryCleanupRevision:2,spendingRevision:1};}
