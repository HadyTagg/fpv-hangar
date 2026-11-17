'use client';
import {PurchaseItemPicker} from './purchase-item-picker';
import {updatePurchaseDraft} from '../lib/purchase-draft.mjs';
import {ChangePreview} from './change-preview';
import {useState} from 'react';
import {CategoryAllocation} from './category-allocation';
import {CategorySelect} from './organisation';
import {categoryNames,financialView} from '../lib/organisation.mjs';
import {money,total} from '../lib/domain.mjs';
import {categoryAmounts,suggestCategory} from '../lib/spending.mjs';
import {duplicatePurchases,receiptLines,historicalReceiptConflict,historicalReceiptMessage} from '../lib/stock.mjs';
const blank=()=>({lineId:crypto.randomUUID(),name:'',qty:1,unit:null,category:'Other',stockAction:'create',stockCondition:'New',compatible:[]});
export function PurchaseEditor({s,value,onDraft,onSave,busy,onCreateCategory,onCreateItemType}:any){
 const [advanced,Advanced]=useState(false),[confirmed,Confirmed]=useState<string[]>([]),[review,Review]=useState(false);
 const p={...value,categoryAllocations:value.categoryAllocations||Object.entries(categoryAmounts(value)).map(([category,amount])=>({category,amount}))};
 const update=(next:any)=>{next=updatePurchaseDraft(p,next);Confirmed([]);Review(false);onDraft(next);};
 const set=(k:string,v:any)=>update({...p,[k]:v});
 const rows=p.priceMode==='combined'?p.components||[]:p.lines;
 const setRows=(rows:any[])=>set(p.priceMode==='combined'?'components':'lines',rows);
 const edit=(index:number,patch:any)=>setRows(rows.map((l:any,j:number)=>index===j?{...l,...patch}:l));
 const duplicates=duplicatePurchases(s,p),existing=s.purchases.find((x:any)=>x.id===p.id);
 const mode=(l:any)=>l.stockAction||(l.receipt?'receive':l.itemId||l.relatedItems?.length?'link':'none');
 const choose=(j:number,id:string)=>{const i=s.items.find((i:any)=>i.id===id);edit(j,i?{itemId:id,name:i.name,stockAction:'receive',relatedItems:[],inventoryCategory:i.category,stockSearch:undefined}:{itemId:'',stockAction:'receive',relatedItems:[]});};
 const blocked=rows.some((l:any,j:number)=>['create','receive'].includes(mode(l))&&historicalReceiptConflict(existing,l,l.lineId?receiptLines(existing).find((old:any)=>old.lineId===l.lineId):receiptLines(existing)[j]));
 const editPriceLine=(index:number,patch:any)=>set('lines',p.lines.map((line:any,j:number)=>j===index?{...line,...patch}:line));
 return <form className="purchase-editor" onSubmit={e=>{e.preventDefault();if(blocked)return;if(duplicates.some((d:any)=>!confirmed.includes(d.id))){Review(true);return;}onSave(p,confirmed);}}>
 {p.priceMode==='combined'&&<section>{p.lines.map((l:any,j:number)=><div key={l.lineId||j}><label>Bundle description{p.lines.length>1?` · line ${j+1}`:''}<input required value={l.name} onChange={e=>editPriceLine(j,{name:e.target.value})}/></label><label>{l.qty===1?'Bundle price':'Unit price'} (£){p.lines.length>1?` · line ${j+1}`:''}<input required inputMode="decimal" type="number" min="0" step=".01" value={l.unit==null?'':l.unit/100} onChange={e=>editPriceLine(j,{unit:e.target.value===''?null:Math.round(Number(e.target.value)*100)})}/></label>{l.qty!==1&&<small>{l.qty} units · {money(l.qty*l.unit)}</small>}</div>)}<p className="footnote">Add the components you received below. Their individual prices remain unknown.</p></section>}
 {rows.map((l:any,j:number)=><section className="purchase-line" key={l.lineId||j}>
 <div className="section-head"><strong>{p.priceMode==='combined'?'Component':'Item'} {j+1}</strong>{(rows.length>1||p.priceMode==='combined')&&<button type="button" onClick={()=>setRows(rows.filter((_:any,i:number)=>i!==j))}>Remove</button>}</div>
 <label>Purchase type<select aria-label={`Purchase type ${j+1}`} value={mode(l)} onChange={e=>edit(j,{stockAction:e.target.value,stockSearch:undefined,...(e.target.value==='create'&&l.receipt?{lineId:crypto.randomUUID(),receipt:undefined}:{}),...(['create','receive','none'].includes(e.target.value)?{itemId:'',relatedItems:[]}:{} )})}><option value="receive">Existing item — add stock</option>{p.priceMode!=='combined'&&<><option value="none">Expense only — no inventory</option><option value="link">Historical purchase — link recorded stock</option></>}<option value="create">New item — create inventory</option></select></label>
 {mode(l)==='receive'?<PurchaseItemPicker items={s.items} ids={l.itemId?[l.itemId]:[]} multiple={false} onChange={ids=>choose(j,ids[0]||'')}/>:<label>{mode(l)==='create'?'New item name':'Purchase description'}<input required value={l.name} placeholder={mode(l)==='create'?'Name of the new inventory item…':'What was this payment for?'} onChange={e=>edit(j,{name:e.target.value})}/></label>}
 {mode(l)==='link'&&<><PurchaseItemPicker items={s.items} multiple ids={[...new Set<string>([l.itemId,...l.relatedItems||[]].filter(Boolean))]} onChange={ids=>edit(j,{itemId:ids.length===1?ids[0]:'',relatedItems:ids.length>1?ids:[]})}/><p className="footnote">Link inventory already counted. To record spending alone, <button type="button" className="text-button" onClick={()=>edit(j,{stockAction:'none',itemId:'',relatedItems:[]})}>switch to Expense only</button>.</p></>}
 {mode(l)==='create'&&l.name.trim()&&<div className="item-suggestions">{s.items.filter((i:any)=>!i.archived&&i.name.toLowerCase().includes(l.name.toLowerCase())).slice(0,6).map((i:any)=><button type="button" key={i.id} onClick={()=>choose(j,i.id)}><span>{i.name}<small>Already in inventory · {i.available} available</small></span><span>Use existing</span></button>)}</div>}
 <div className="two"><label>Quantity<input required inputMode="numeric" type="number" min="1" step="1" value={l.qty} onChange={e=>edit(j,{qty:Number(e.target.value)})}/></label>{p.priceMode!=='combined'&&<label>Unit price (£)<input required inputMode="decimal" type="number" min="0" step=".01" value={l.unit==null?'':l.unit/100} onChange={e=>edit(j,{unit:e.target.value===''?null:Math.round(Number(e.target.value)*100)})}/></label>}</div>
 {['receive','create'].includes(mode(l))&&<label>Condition received<select value={l.stockCondition||l.receipt?.condition||'New'} onChange={e=>edit(j,{stockCondition:e.target.value})}><option>New</option><option>Used</option></select></label>}
 {mode(l)==='create'&&<details><summary>Item type and Compatibility</summary>
 {mode(l)==='create'&&<><CategorySelect s={s} value={l.inventoryCategory||l.category||'Other'} label="Item type" onChange={(category:string)=>edit(j,{inventoryCategory:category})} onCreate={onCreateItemType} busy={busy}/><p className="footnote">Compatibility</p>{s.aircraft.filter((a:any)=>!a.archived).map((a:any)=><label className="check" key={a.id}><input type="checkbox" checked={(l.compatible||[]).includes(a.id)} onChange={e=>edit(j,{compatible:e.target.checked?[...(l.compatible||[]),a.id]:(l.compatible||[]).filter((id:string)=>id!==a.id)})}/>{a.name}</label>)}</>}
 </details>}
 </section>)}
 <button type="button" className="text-button" onClick={()=>setRows([...rows,p.priceMode==='combined'?((({unit,...rest})=>rest)(blank())):blank()])}>+ Add {p.priceMode==='combined'?'component':'another item'}</button>
 {!existing&&p.priceMode!=='combined'&&rows.length===1&&['create','receive'].includes(mode(rows[0]))&&<button type="button" className="text-button" onClick={()=>{const l=rows[0];const {unit,...component}=l;update({...p,priceMode:'combined',lines:[{lineId:crypto.randomUUID(),name:l.name||'Bundle',qty:1,unit:l.unit==null?null:l.unit*l.qty,category:l.category,stockAction:'none'}],components:l.name?[component]:[]});}}>Use one bundle price</button>}
 <CategoryAllocation s={s} rows={p.categoryAllocations} total={total(p)} onChange={(v:any)=>set('categoryAllocations',v)} onCreate={onCreateCategory} busy={busy}/>
 <details open={advanced} onToggle={e=>Advanced(e.currentTarget.open)}><summary>Date, supplier, delivery and notes</summary><div className="two"><label>Purchase date<input type="date" value={p.date} onChange={e=>set('date',e.target.value)}/></label><label>Supplier<input value={p.supplier} onChange={e=>set('supplier',e.target.value)}/></label></div><div className="two">{['shipping','discount'].map(key=><label key={key}>{key==='shipping'?'Delivery':'Discount'} (£)<input inputMode="decimal" type="number" min="0" step=".01" value={p[key]/100} onChange={e=>set(key,Math.round(Number(e.target.value)*100))}/></label>)}</div><label>Order reference<input value={p.reference||''} onChange={e=>set('reference',e.target.value)}/></label><label>Notes<textarea value={p.notes||''} onChange={e=>set('notes',e.target.value)}/></label></details>
 {blocked&&<p className="error" role="alert">{historicalReceiptMessage}</p>}
 <ChangePreview state={s} command={{type:'purchaseV2',value:p}}/>
 {review&&<section className="error" role="alert"><strong>Possible duplicate order</strong>{duplicates.map((d:any)=><p key={d.id}>{d.date} · {d.supplier||'No supplier'} · {d.lines[0].name} · {money(total(d))}</p>)}<label className="check"><input type="checkbox" checked={duplicates.every((d:any)=>confirmed.includes(d.id))} onChange={e=>Confirmed(e.target.checked?duplicates.map((d:any)=>d.id):[])}/> I checked these records. This is a separate purchase.</label></section>}
 <div className="save-total"><span>Purchase total<b>{money(total(p))}</b></span><button className="primary" disabled={busy||blocked||(!existing&&rows.some((l:any)=>mode(l)==='link'&&!l.itemId&&!l.relatedItems?.length))||rows.some((l:any)=>mode(l)==='receive'&&!s.items.some((i:any)=>i.id===l.itemId))||p.categoryAllocations.reduce((n:number,r:any)=>n+r.amount,0)!==total(p)}>{busy?'Saving…':'Save purchase'}</button></div>
 </form>;
}
