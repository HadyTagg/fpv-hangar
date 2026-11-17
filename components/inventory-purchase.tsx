'use client';
import {useState} from 'react';
import {CategoryAllocation} from './category-allocation';
import {defaultSpendingCategory} from '../lib/organisation.mjs';
import {money,total} from '../lib/domain.mjs';
import {inventoryPurchase,lineLinks,linkBlockReason,purchaseSnapshot} from '../lib/inventory-purchase.mjs';

export function InventoryPurchase({s,value,onChange,busy,onRefresh,onOpenItem,onCreateCategory}:any){
 const [query,setQuery]=useState('');
 const mode=value.purchaseMode||'none',draft=value.purchaseDraft;
 const item={...value,available:Number(value.newUnits)+Number(value.usedUnits),availableUsed:Number(value.usedUnits)};
 const amount=draft?total(inventoryPurchase(item,draft)):0;
 const rows=draft?.categoryAllocations?.length===1?[{...draft.categoryAllocations[0],amount}]:draft?.categoryAllocations;
 const changeDraft=(patch:any)=>onChange({...value,purchaseDraft:{...draft,...patch}});
 const selection=value.purchaseSelection,selected=s.purchases.find((p:any)=>p.id===selection?.purchaseId);
 const stale=selection&&(!selected||purchaseSnapshot(selected)!==selection.snapshot);
 const chooseMode=(purchaseMode:string)=>onChange({...value,purchaseMode,purchaseSelection:undefined,purchaseDraft:purchaseMode==='new'?{
  id:crypto.randomUUID(),date:new Date().toLocaleDateString('en-CA',{timeZone:'Europe/London'}),supplier:'',reference:'',notes:'',newPrice:null,usedPrice:null,shipping:0,discount:0,
  categoryAllocations:[{category:defaultSpendingCategory(s),amount:0}]
 }:undefined});
 const results=s.purchases.filter((p:any)=>[p.date,p.date?.split('-').reverse().join('/'),p.supplier,p.reference,...p.lines.map((l:any)=>l.name)].join(' ').toLowerCase().includes(query.trim().toLowerCase())).slice().sort((a:any,b:any)=>b.date.localeCompare(a.date));
 const price=(label:string,key:string)=><label>{label}<input required type="number" min="0" step=".01" inputMode="decimal" value={draft[key]==null?'':draft[key]/100} onChange={e=>changeDraft({[key]:e.target.value===''?null:Math.round(Number(e.target.value)*100)})}/></label>;
 return <section className="inventory-purchase">
 <label>Purchase option<select aria-label="Purchase option" disabled={busy} value={mode} onChange={e=>chooseMode(e.target.value)}><option value="existing">Link an existing purchase</option><option value="none">No purchase link</option></select></label>
 {mode==='existing'&&<>
 <p className="footnote">Links purchase history only. Stock will use the quantities entered above.</p>
 <label>Search purchases<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Item, supplier, date or order reference…"/></label>
 <button type="button" disabled={busy} onClick={onRefresh}>Refresh purchases</button>
 {stale&&<p role="alert" className="error">The selected purchase changed. Select its line again before saving. Your inventory details are kept.</p>}
 <div className="purchase-picker" role="group" aria-label="Existing purchase lines">
 {!results.length&&<p className="muted">{s.purchases.length?'No matching purchases. Try another search.':'No purchases yet. Choose Record a new purchase instead.'}</p>}
 {results.map((p:any)=><section className="purchase-choice" key={p.id}><strong>{p.supplier||'No supplier'} · {p.date||'No date'}</strong><small>Order reference: {p.reference||'Not recorded'} · Total {money(total(p))}</small>
 {p.lines.map((l:any,index:number)=>{const blocked=linkBlockReason(p,l),links=lineLinks(l);return <div key={l.lineId||index}>
 <label className="check"><input type="radio" name="purchase-line" disabled={!!blocked||busy} checked={!stale&&selection?.purchaseId===p.id&&selection?.lineIndex===index} onChange={()=>onChange({...value,purchaseSelection:{purchaseId:p.id,lineIndex:index,lineId:l.lineId||'',snapshot:purchaseSnapshot(p)}})}/><span>{l.name}<small>{p.priceMode==='combined'?'Combined price — individual item prices unknown':`${l.qty} × ${money(l.unit)} = ${money(l.qty*l.unit)}`} · {l.receipt?`${l.receipt.qty} ${l.receipt.condition} already received`:'No stock receipt'}</small></span></label>
 <small>Linked inventory: {links.length?links.map((id:string)=>s.items.find((i:any)=>i.id===id)?.name||id).join(', '):'None'}</small>
 {blocked&&<><p className="footnote">{blocked}</p>{links.map((id:string)=><button key={id} type="button" disabled={busy} onClick={()=>onOpenItem(id)}>Open {s.items.find((i:any)=>i.id===id)?.name||'inventory item'}</button>)}</>}
 </div>})}</section>)}
 </div>
 </>}
 {mode==='new'&&draft&&<>
 <p className="footnote">The quantities above will be received once. For a £40 pack of four motors, enter four units at £10 each.</p>
 <div className="two"><label>Purchase date<input type="date" value={draft.date} onChange={e=>changeDraft({date:e.target.value})}/></label><label>Supplier<input value={draft.supplier} onChange={e=>changeDraft({supplier:e.target.value})}/></label></div>
 <div className="two">{Number(value.newUnits)>0&&price('New unit price (£)','newPrice')}{Number(value.usedUnits)>0&&price('Used unit price (£)','usedPrice')}</div>
 <CategoryAllocation s={s} rows={rows} total={amount} onChange={(categoryAllocations:any)=>changeDraft({categoryAllocations})} onCreate={onCreateCategory} busy={busy}/>
 <details><summary>Delivery, discount and order details</summary><div className="two">{['shipping','discount'].map(key=><label key={key}>{key==='shipping'?'Delivery (£)':'Discount (£)'}<input type="number" min="0" step=".01" value={draft[key]/100} onChange={e=>changeDraft({[key]:e.target.value===''?null:Math.round(Number(e.target.value)*100)})}/></label>)}</div><label>Order reference<input value={draft.reference} onChange={e=>changeDraft({reference:e.target.value})}/></label><label>Purchase notes<textarea value={draft.notes} onChange={e=>changeDraft({notes:e.target.value})}/></label></details>
 </>}
 <section className="purchase-summary" aria-label="Inventory save summary" aria-live="polite"><strong>{value.name||'New inventory item'}</strong><p>{Number(value.newUnits)||0} New · {Number(value.usedUnits)||0} Used available</p><p>{mode==='none'?'No purchase linked':mode==='existing'?(selected&&!stale?`Link: ${selected.supplier||'Purchase'} · ${selected.date||'No date'} · ${selected.lines[selection.lineIndex]?.name}`:'Select a purchase line above'):`New purchase: ${draft?.supplier||'Supplier not entered'} · ${draft?.date||'No date'}`}</p><b>New expenditure: {money(mode==='new'?amount:0)}</b></section>
 </section>;
}
