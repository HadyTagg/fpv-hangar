import {suggestCategory} from './spending.mjs';
// Category names remain compatible with existing backups. Catalogue IDs stay stable on rename.
export const defaultCategories=['Aircraft','Batteries','Electronics','Propellers','Frames and Components','Antennas','Tools and Accessories','Other'];
export const legacyCategories=['Equipment','Motors','Frames','Chargers','Tools','Accessories','Compliance & software'];
export const SHARED='$shared', UNALLOCATED='$unallocated';
export const categoryKey=name=>String(name).normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-GB');
export const cleanName=name=>String(name||'').normalize('NFKC').trim().replace(/\s+/g,' ');
/** @returns {string[]} */
export function categoryNames(s,{active=false,current=''}={}) {
 return (s.categoryCatalog||[...defaultCategories,...legacyCategories].map(name=>({name})))
  .filter(c=>!active||!c.archived||c.name===current).map(c=>c.name);
}
export function categoryUsage(s,name){return {items:s.items.filter(i=>i.category===name).length,purchases:s.purchases.filter(p=>p.categoryAllocations?.some(r=>r.category===name)||p.refunds?.some(r=>r.categoryAllocations?.some(a=>a.category===name))||p.categoryOverride===name||p.mixedCategory===name||p.lines.some(l=>l.category===name||l.reportingCategory===name)).length};}
export function specialProject(name){
 const key=categoryKey(name).replace(/\s*\/\s*/g,'/');
 if(['shared','general','shared/general','shared equipment','shared/general equipment'].includes(key))return 'shared';
 if(['unallocated','unassigned','shared/unallocated'].includes(key))return 'unallocated';
 return '';
}
export function assignmentValue(a){return a?.type==='shared'?SHARED:a?.type==='project'||a?.type==='aircraft'?a.id:UNALLOCATED;}
export function assignmentFromValue(s,value){
 if(value===SHARED)return {type:'shared'};
 if(!value||value===UNALLOCATED)return {type:'unallocated'};
 return {type:s.aircraft.some(a=>a.id===value)?'aircraft':'project',id:value};
}
export function assignmentLabel(s,a){const value=assignmentValue(a);return value===SHARED?'General use':value===UNALLOCATED?'Unallocated':[...s.aircraft,...(s.projects||[])].find(p=>p.id===value)?.name||'Unallocated';}
export function matchesAssignment(item,filter='',target=''){
 const a=item.assignment||{type:'unallocated'};
 if(filter==='projects')return ['aircraft','project'].includes(a.type)&&(!target||a.id===target);
 if(filter==='shared'||filter==='unallocated')return a.type===filter;
 return true;
}
export function upgradeOrganisation(input){
 if(input.organisationRevision===1)return upgradeFinancialCategories(input);
 const s=structuredClone(input),catalog=[],seen=new Map();
 const add=name=>{name=cleanName(name);if(!name)return;const key=categoryKey(name);if(seen.has(key))return seen.get(key);seen.set(key,name);catalog.push({id:crypto.randomUUID(),name,archived:false});return name;};
 for(const name of defaultCategories)add(name);
 for(const c of s.categoryCatalog||[]){add(c.name);Object.assign(catalog.find(x=>categoryKey(x.name)===categoryKey(c.name)),c);}
 for(const i of s.items)i.category=add(i.category)||'Other';
 for(const p of s.purchases){
  if(p.categoryOverride)p.categoryOverride=add(p.categoryOverride);if(p.mixedCategory)p.mixedCategory=add(p.mixedCategory);
  for(const l of p.lines){l.category=add(l.category)||'Other';l.reportingCategory=add(l.reportingCategory||(l.categoryManual?l.category:suggestCategory(l.name,l.category)));}
  if((p.priceMode==='combined'||p.allocations?.length)&&new Set(p.lines.map(l=>l.reportingCategory)).size>1)p.mixedCategory=add(p.mixedCategory||'Other');
 }
 s.categoryCatalog=catalog;
 const redirects=new Map((s.projects||[]).filter(p=>specialProject(p.name)).map(p=>[p.id,specialProject(p.name)]));
 if(redirects.size){s.retiredAssignmentProjects=[...(s.retiredAssignmentProjects||[]),...s.projects.filter(p=>redirects.has(p.id))];s.projects=s.projects.filter(p=>!redirects.has(p.id));}
 const resolve=(id)=>redirects.has(id)?{type:redirects.get(id)}:assignmentFromValue(s,id);
 for(const i of s.items){
  const explicit=i.assignment?.id||i.assignment?.projectId||i.projectId||(typeof i.project==='string'?i.project:'');
  if(explicit)i.assignment=resolve(explicit);
  else if(!i.assignment){
   const installed=Object.keys(i.installed||{}).filter(id=>i.installed[id]>0);
   i.assignment=i.shared===true?{type:'shared'}:installed.length===1?{type:'aircraft',id:installed[0]}:{type:'unallocated'};
  }
 }
 for(const p of s.purchases){
  if(redirects.has(p.aircraft)){p.scope=redirects.get(p.aircraft);p.aircraft='';}
  p.scope??='unallocated';
  if(p.allocations){const amounts=new Map();for(const a of p.allocations){const target=redirects.has(a.target)?redirects.get(a.target)==='shared'?SHARED:UNALLOCATED:a.target;amounts.set(target,(amounts.get(target)||0)+a.amount);}p.allocations=[...amounts].map(([target,amount])=>({target,amount}));}
 }
 s.organisationRevision=1;return upgradeFinancialCategories(s);
}
export function validateOrganisation(s){
 if(!s.organisationRevision)return;
 const fail=m=>{throw Error(m)};
 if(!Array.isArray(s.categoryCatalog)||!s.categoryCatalog.length)fail('At least one category is required');
 const names=new Set(),ids=new Set();
 for(const c of s.categoryCatalog){if(typeof c.name!=='string'||!cleanName(c.name)||c.name.length>80||names.has(categoryKey(c.name))||!c.id||ids.has(c.id))fail('Invalid or duplicate category');names.add(categoryKey(c.name));ids.add(c.id);}
 for(const i of s.items){const a=i.assignment;if(!a||!['shared','unallocated','project','aircraft'].includes(a.type))fail('Choose a valid assignment');if(a.type==='project'&&!(s.projects||[]).some(p=>p.id===a.id)||a.type==='aircraft'&&!s.aircraft.some(p=>p.id===a.id))fail('Unknown assignment');}
 for(const p of s.projects||[])if(specialProject(p.name)||[SHARED,UNALLOCATED].includes(p.id))fail('Shared / General and Unallocated are assignment states, not projects');
}
export function changeCategory(s,cmd){
 if(cmd.scope==='spending'){const view=financialView(s);changeCategory(view,{...cmd,scope:'internal'});s.spendingCategoryCatalog=view.categoryCatalog;return;}
 const catalog=s.categoryCatalog,existing=catalog.find(c=>c.id===cmd.id);
 if(cmd.action==='create'){
  const name=cleanName(cmd.name);if(!name||name.length>80)throw Error('Enter a category name of 1–80 characters');
  if(catalog.some(c=>categoryKey(c.name)===categoryKey(name)))throw Error('A category with this name already exists');
  catalog.push({id:crypto.randomUUID(),name,archived:false});return;
 }
 if(!existing)throw Error('Category not found');
 if(cmd.action==='archive'){if(!existing.archived&&catalog.filter(c=>!c.archived).length===1)throw Error('Keep at least one active category');existing.archived=true;return;}
 if(cmd.action==='restore'){existing.archived=false;return;}
 let replacement;
 if(cmd.action==='rename'){
  replacement=cleanName(cmd.name);
  if(!replacement||replacement.length>80)throw Error('Enter a category name of 1–80 characters');
  if(catalog.some(c=>c.id!==existing.id&&categoryKey(c.name)===categoryKey(replacement)))throw Error('A category with this name already exists');
 }else if(cmd.action==='delete'){
  if(catalog.length===1||(!existing.archived&&catalog.filter(c=>!c.archived).length===1))throw Error('Keep at least one active category');
  const usage=categoryUsage(cmd.scope==='internal'?s:{...s,purchases:[]},existing.name);
  const destination=catalog.find(c=>c.id===cmd.reassignId&&c.id!==existing.id&&!c.archived);
  if((usage.items||usage.purchases)&&!destination)throw Error('Choose a category to reassign existing items and purchases');
  replacement=destination?.name;
 }else throw Error('Unknown category action');
 const previous=existing.name;
 for(const i of s.items)if(i.category===previous)i.category=replacement;
 for(const p of cmd.scope==='internal'?s.purchases:[]){for(const record of [p,...p.refunds]){if(record.categoryAllocations){const amounts=new Map();for(const row of record.categoryAllocations){const name=row.category===previous?replacement:row.category;amounts.set(name,(amounts.get(name)||0)+row.amount);}record.categoryAllocations=[...amounts].map(([category,amount])=>({category,amount}));}}if(p.categoryOverride===previous)p.categoryOverride=replacement;if(p.mixedCategory===previous)p.mixedCategory=replacement;for(const l of p.lines){if(l.category===previous){l.category=replacement;l.categoryManual=true;}if(l.reportingCategory===previous)l.reportingCategory=replacement;}}
 if(cmd.action==='delete')s.categoryCatalog=catalog.filter(c=>c.id!==existing.id);else {existing.aliases=[...new Set([...(existing.aliases||[]),previous])];existing.name=replacement;}
}

export function resolveCategory(s,l){const known=categoryNames(s);const guess=l.reportingCategory||(l.categoryManual?l.category:suggestCategory(l.name,l.category));return known.includes(guess)?guess:s.categoryCatalog?.find(c=>c.aliases?.includes(guess))?.name|| (known.includes('Other')?'Other':known[0]);}

export function financialView(s){
 return {...s,financial:true,categoryCatalog:s.spendingCategoryCatalog||s.categoryCatalog,items:[]};
}
export function upgradeFinancialCategories(input){
 if(input.spendingCategoryCatalog){if(input.spendingCategoryCatalog.some(c=>c.name==='Unallocated'))return input;const next=structuredClone(input);next.spendingCategoryCatalog.push({id:crypto.randomUUID(),name:'Unallocated',archived:false});return next;}
 const s=structuredClone(input);
 s.spendingCategoryCatalog=structuredClone(s.categoryCatalog);
 for(const name of ['New Builds','Repairs','Upgrades','Unallocated']){
  if(!s.spendingCategoryCatalog.some(c=>categoryKey(c.name)===categoryKey(name)))s.spendingCategoryCatalog.push({id:crypto.randomUUID(),name,archived:false});
 }
 return s;
}
