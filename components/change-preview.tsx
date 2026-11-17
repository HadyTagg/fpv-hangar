'use client';
import {changePreview} from '../lib/change-preview.mjs';
import {money} from '../lib/domain.mjs';
const installed=(v:any)=>Object.values(v.installed).reduce((n:number,q:any)=>n+q,0);
export function ChangePreview({state,command}:any){
 const linkedIds=command.type==='purchaseV2' ? command.value.lines.filter((l:any)=>l.stockAction==='link'||(!l.stockAction&&!l.receipt)).flatMap((l:any)=>[l.itemId,...l.relatedItems||[]]).filter(Boolean) : [];
 const names=[...new Set(linkedIds)].map(id=>state.items.find((i:any)=>i.id===id)?.name).filter(Boolean);
 const destination=command.type==='stock'&&command.action==='install'&&state.aircraft.find((a:any)=>a.id===command.aircraft);
 const preview=changePreview(state,command);
 return <section className="change-preview" aria-label="Changes on save" aria-live="polite"><strong>Changes on save</strong>{preview.error?<p className="footnote">{command.type==='deletePurchase'?'Deletion blocked. ':'Preview unavailable: '}{preview.error}</p>:<>
 {destination&&<p>Install on {destination.name}</p>}{names.length>0&&<p>Linked inventory: {names.join(', ')} · Stock unchanged for these links</p>}
 {preview.changes.length?preview.changes.map((c:any)=><div className="preview-item" key={c.id}><b>{c.name}{c.isNew?' · new item':''}</b><span>Available: {c.before.available} → {c.after.available}</span><small>New: {c.before.new} → {c.after.new} · Used: {c.before.used} → {c.after.used}</small>{JSON.stringify(c.before.installed)!==JSON.stringify(c.after.installed)&&<small>Installed: {installed(c.before)} → {installed(c.after)}</small>}{c.before.consumed!==c.after.consumed&&<small>Consumed: {c.before.consumed} → {c.after.consumed}</small>}{c.before.removed!==c.after.removed&&<small>Removed / returned: {c.before.removed} → {c.after.removed}</small>}</div>):<p>Stock unchanged</p>}
 <p className="preview-spend">{preview.spending===0?'Spending unchanged':`Spending: ${preview.spending>0?'+':'−'}${money(Math.abs(preview.spending))}`}</p><small>Applied only when you save.</small>
 </>}</section>;
}
