import {legacySeed} from './legacy-seed.mjs';
import {validate} from './domain.mjs';
export const importRevision='stock-spend-report-2026-11-15';
const source='User-supplied Full Stock & Spend Report, 15 November 2026. Installed aircraft components excluded from spare counts.';
const additions=[
 ['seeker-props','Seeker 3 spare propeller set','Propellers',1,'seeker',''],
 ['meteor-motor195-new','Meteor / Air65 19,500KV motor — new','Motors',4,'meteor','New'],
 ['meteor-motor195-used','Meteor / Air65 19,500KV motor — used','Motors',2,'meteor','Used'],
 ['meteor-motor230-used','Meteor / Air65 23,000KV motor — used','Motors',3,'meteor','Used'],
 ['meteor-frame-new','Meteor / Air65 frame — new','Frames',1,'meteor','New'],
 ['meteor-frame-used','Meteor / Air65 frame — used','Frames',1,'meteor','Used'],
 ['meteor-matrix','Matrix 1S 3-in-1 flight controller — new','Electronics',1,'meteor','New'],
 ['meteor-canopy','Meteor / Air65 canopy','Frames',1,'meteor',''],
 ['meteor-bracket','Meteor / Air65 O4 camera mounting bracket','Accessories',1,'meteor',''],
 ['mobula-fc','CrazyF405HD ELRS AIO 12A flight controller','Electronics',1,'mobula','']
];
export const historicalGroups={
 'DJI Digital ecosystem':['goggles','controller','lanyard'],
 'DeepSpace Seeker 3 platform':['seeker','sub250','hota','adapter'],
 'Air65 / Meteor65 platform':['meteor','original-spares','matrix','extra-spares','parallel','props'],
 'Mobula8 original purchases':['mobula','shared'],
 'Additional Mobula8 spares & tools':['tools-spares'],
 'Shared antenna purchase':['antenna47'],
 'Mixed Mobula8 / Meteor65 spares':['mixed-spares'],
 'Compliance & software, including renewal':['fpvuk','caa','uncrashed','caa-renewal'],
 'E6000 glue':['glue']
};
function target(){const s=legacySeed();
 for(const [id,name,category,available,aircraft,condition]of additions)s.items.push({id,name,category,available,compatible:[aircraft],condition,installed:{},consumed:0,removed:0,photo:'',location:'',archived:false,review:false,notes:'',source});
 for(const i of s.items){i.review=false;i.source=source;i.notes=source;if(i.id==='mobula-nd16')i.available=3;if(i.id==='uv')i.available=2;if(['seeker-motor','seeker-fc'].includes(i.id))i.condition='New';if(i.id==='bag')i.name='DJI Avata carry bag';if(i.id==='lava1')i.notes+=' Six previously discarded; cost retained.';}
 const a=s.aircraft.find(a=>a.id==='meteor');a.name='Air65 O4 / Meteor65';a.notes='Operational · 1S micro whoop. Original purchase recorded as Meteor65 Pro O4; current report calls the aircraft Air65 O4. One aircraft, not two.';
 s.aircraft.find(a=>a.id==='seeker').notes='Operational · 4S · 3-inch · DJI O4 Pro + GPS';s.aircraft.find(a=>a.id==='mobula').notes='Operational · 2S · DJI O4';
 const p=(id)=>s.purchases.find(p=>p.id==='history-'+id);
 for(const id of ['hota','adapter'])p(id).aircraft='seeker';for(const id of ['extra-spares','parallel'])p(id).aircraft='meteor';p('shared').aircraft='mobula';p('antenna47').aircraft='';
 p('goggles').lines[0].name='Net retained DJI Goggles 3 + bag';p('shared').lines[0].name='Second Mobula8-related order';p('mobula').lines[0].name='Original Mobula8-related order';p('props').lines[0].name='Additional Meteor / Air65 propellers';
 p('matrix').lines[0].relatedItems=['meteor-matrix'];p('seeker').lines[0].relatedItems.push('seeker-props');p('adapter').lines[0].relatedItems=['xt-f','xt-m'];
 s.purchases.push({id:'history-mixed-spares',date:'',reportedDate:'2026-11-15',supplier:'',reference:'',aircraft:'',shipping:0,discount:0,lines:[{name:'Mixed Mobula8 / Meteor65 spares order',qty:1,unit:8706,category:'Other',track:false,itemId:'',relatedItems:[]}],refunds:[],imported:true,notes:source+' Bundled order; individual components, unit prices, purchase date and supplier not provided. No additional stock receipt: quantities are already in the stock report.'});
 for(const [group,ids]of Object.entries(historicalGroups))for(const id of ids){p(id).historicalGroup=group;p(id).notes=source+' Historical net retained expenditure; purchase dates and suppliers not provided. Bundles remain bundled; no stock added twice.';}
 s.references.push({label:'15 November 2026 supplied report',pence:242261});
 s.importNotes=['The supplied 15 November report reconciles historical net tracked expenditure to £2,422.61. The previously missing £87.06 is a confirmed mixed Mobula8 / Meteor65 spares order, retained as one bundled record.','Stock report: 3 operational aircraft, 45 inventory lines, 21 flight batteries and 9 spare antennas. Installed aircraft components are excluded from spare quantities. New and used motors and frames are separate records.','Actual purchase dates and suppliers remain unknown. Report dates are not purchase dates, so history is included in All time but not fabricated monthly charts.','Original expenditure groups are retained separately from physical inventory categories. Shared charging equipment remains shared stock even when historical cost belongs to an aircraft platform.','Individual contents/prices of several bundled orders are not provided. No speculative cost splits or component-to-order links have been added.','The £520.53 goggles and bag record is net retained cost. Earlier sales/refund details are unavailable; this report does not reconstruct their gross transactions.','FPVUK membership, associated Article 16 authorisation/public liability insurance, renewed CAA Operator ID, recorded Flyer ID and Uncrashed licence are reported holdings. Expiry dates are not verified.'];
 return s;
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function reconcileStock(input){if(input.importRevision===importRevision)return input;const s=structuredClone(input),old=legacySeed(),next=target(),conflicts=[];
 // Only update fields still identical to the original import. Never overwrite user edits or resurrect deleted records.
 for(const kind of ['items','aircraft','purchases'])for(const n of next[kind]){const before=old[kind].find(x=>x.id===n.id),current=s[kind].find(x=>x.id===n.id);if(before){if(!current){conflicts.push(`${n.name||n.id}: previously imported record is missing; not recreated.`);continue;}for(const [key,value]of Object.entries(n)){if(equal(value,before[key]))continue;if(equal(current[key],before[key]))current[key]=structuredClone(value);else if(!equal(current[key],value))conflicts.push(`${current.name||current.id}: kept your edited ${key}; report value ${JSON.stringify(value)}.`);}}
 else if(!current){const duplicate=s[kind].find(x=>kind==='purchases'?x.lines?.some(l=>l.unit*l.qty===8706):x.name?.toLowerCase()===n.name.toLowerCase());if(duplicate){conflicts.push(`${n.name||n.id}: possible existing match ${duplicate.id}; not added twice.`);continue;}s[kind].push(n);}}
 s.references=[...s.references,...next.references.filter(n=>!s.references.some(x=>x.label===n.label))];s.importNotes=[...next.importNotes,...conflicts.map(x=>'Reconciliation conflict: '+x)];s.importRevision=importRevision;s.importConflicts=conflicts;
 s.activity.unshift({id:importRevision,at:'2026-11-15T00:00:00.000Z',text:'Reconciled supplied stock & spend report'+(conflicts.length?` · ${conflicts.length} conflicts need review`:' · £2,422.61 historical total')});
 return validate(s);
}

// Later owner clarification supersedes the ambiguous model name in the supplied report.
function reconcileIdentity(input){
 const stock=reconcileStock(input);
 if(stock.aircraftIdentityRevision==='meteor65-pro-o4-confirmed')return stock;
 const s=structuredClone(stock),a=s.aircraft.find(a=>a.id==='meteor');
 if(a){
  a.name='BETAFPV Meteor65 Pro O4';
  const clarification='Owner confirmed 15 November 2026: BETAFPV Meteor65 Pro fitted with a DJI O4 unit, not an Air65.';
  a.notes=a.notes==='Operational · 1S micro whoop. Original purchase recorded as Meteor65 Pro O4; current report calls the aircraft Air65 O4. One aircraft, not two.' ? 'Operational · 1S micro whoop · DJI O4. '+clarification : a.notes+'\n'+clarification;
 }
 for(const i of s.items)if(i.compatible.includes('meteor'))i.name=i.name.replaceAll('Meteor / Air65','Meteor65 Pro');
 for(const p of s.purchases){
  if(p.historicalGroup==='Air65 / Meteor65 platform')p.historicalGroup='Meteor65 Pro platform';
  for(const l of p.lines)l.name=l.name.replaceAll('Meteor / Air65','Meteor65 Pro');
 }
 s.importNotes.push('Owner clarification, 15 November 2026: the 1S aircraft is a BETAFPV Meteor65 Pro with DJI O4. Earlier Air65 wording was incorrect; this correction does not add an aircraft or change stock or expenditure.');
 s.aircraftIdentityRevision='meteor65-pro-o4-confirmed';
 s.activity.unshift({id:s.aircraftIdentityRevision,at:new Date().toISOString(),text:'Corrected aircraft identity: BETAFPV Meteor65 Pro with DJI O4'});
 return validate(s);
}

// Owner accepted the current records. Provenance remains in private backups, not everyday fields.
function confirmRecords(input){
 const previous=reconcileIdentity(input);
 if(previous.confirmedRecordsRevision==='confirmed-records-2026-11-15')return previous;
 const s=structuredClone(previous),legacy=legacySeed();
 for(const i of s.items){
  i.review=false;
  const old=legacy.items.find(x=>x.id===i.id);
  if(i.notes?.startsWith(source))i.notes=i.notes.slice(source.length).trim().replace('Six previously discarded; cost retained.','Six batteries discarded.');
  else if(old&&i.notes===old.notes)i.notes='';
 }
 for(const p of s.purchases){
  const old=legacy.purchases.find(x=>x.id===p.id);
  if(p.notes?.startsWith(source)||(old&&p.notes===old.notes))p.notes='';
  if(p.id==='history-tools-spares'&&p.lines[0]?.name==='Mobula8 spares & tools (three unallocated charges)')p.lines[0].name='Mobula8 spares & tools';
  if(p.historicalGroup==='Mobula8 original purchases')p.historicalGroup='Mobula8 platform';
  if(p.historicalGroup==='Compliance & software, including renewal')p.historicalGroup='Compliance & software';
 }
 const a=s.aircraft.find(a=>a.id==='meteor');
 if(a)a.notes=(a.notes||'').replace('Owner confirmed 15 November 2026: BETAFPV Meteor65 Pro fitted with a DJI O4 unit, not an Air65.','').trim();
 s.activity=s.activity.filter(a=>![importRevision,'meteor65-pro-o4-confirmed'].includes(a.id));
 s.confirmedRecordsRevision='confirmed-records-2026-11-15';
 return validate(s);
}

const conditionRevision = 'installed-stock-conditions-v1';
const stockBatchLabels = new Map([
 ['meteor-motor195-new', 'batch 1'],
 ['meteor-motor195-used', 'batch 2'],
 ['meteor-frame-new', 'batch 1'],
 ['meteor-frame-used', 'batch 2'],
]);

function reconcileConditions(input) {
 const confirmed = confirmRecords(input);
 if (confirmed.conditionRevision === conditionRevision) return confirmed;

 const state = structuredClone(confirmed);
 for (const item of state.items) {
  const hasInstalledUnits = Object.values(item.installed).some(quantity => quantity > 0);
  item.condition = hasInstalledUnits ? 'Used' : 'New';

  // Retain separate stock rows without the conflicting old condition suffixes.
  const original = additions.find(([id]) => id === item.id);
  if (original?.[1].replace('Meteor / Air65', 'Meteor65 Pro') === item.name) {
   const batch = stockBatchLabels.get(item.id);
   item.name = item.name.replace(/ — (new|used)$/, batch ? ' — ' + batch : '');
  }
 }
 state.conditionRevision = conditionRevision;
 return validate(state);
}

export function reconcile(input) {
 const previous = reconcileConditions(input);
 if (previous.unitConditionsRevision === 1) return previous;
 const state = structuredClone(previous);
 for (const item of state.items) item.availableUsed = item.availableUsed || 0;
 state.unitConditionsRevision = 1;
 return validate(state);
}
