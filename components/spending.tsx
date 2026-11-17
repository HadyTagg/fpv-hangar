'use client';
import {sortOptions} from '../lib/option-order';
import {receiptLines} from '../lib/stock.mjs';
import {changePreview} from '../lib/change-preview.mjs';
import {ChangePreview} from './change-preview';

import {refundShares} from '../lib/category-spending.mjs';
import {CategoryAllocation} from './category-allocation';
import {CategorySelect,AssignmentSelect} from './organisation';
import {financialView,categoryNames,resolveCategory,SHARED,UNALLOCATED,assignmentFromValue} from '../lib/organisation.mjs';
import {useLayoutEffect,useRef,useState} from 'react';
import {Plus,ArrowLeft,ArrowUpRight,Receipt,ChevronRight,X} from 'lucide-react';
import {money,net,total,categories} from '../lib/domain.mjs';
import {categoryAmounts,spendingCategories,purposes,purchaseCategory,spendingReport,purchaseTargets,linkedItems,aircraftCosts} from '../lib/spending.mjs';
const date=(d:string)=>d?new Date(d+'T12:00:00').toLocaleDateString('en-GB'):'Date not recorded';
const pence=(v:string)=>Math.round(Number(v)*100);
const sum=(r:any[])=>r.reduce((n,e)=>n+e.value,0);
const freshLine=(s:any)=>({lineId:crypto.randomUUID(),stockAction:'none',assignment:{type:'shared'},name:'',qty:1,unit:0,category:'Other',reportingCategory:categoryNames(financialView(s)).includes('Other')?'Other':categoryNames(financialView(s))[0],itemId:'',track:false});
const targetLabel=(targets:any[],id:string)=>targets.find(t=>t.id===id)?.name||(id===SHARED?'Shared / General':'Unallocated');



export function Spending({s,selected,onSelect,onEdit,onDelete,onRefund,onReverse,onAdd,onOpenItem,onLinkInventory,initialCategory='',initialAircraft='',initialFrom='',initialTo=''}:{onOpenItem:(id:string)=>void;onLinkInventory:(p:any)=>void;[key:string]:any}){
 const [q,Q]=useState(''),[cat,C]=useState(initialCategory),[air,A]=useState(initialAircraft),[ret,R]=useState(''),[from,F]=useState(initialFrom),[to,T]=useState(initialTo),[min,Min]=useState(''),[max,Max]=useState(''),[sort,Sort]=useState('date'),[confirm,Confirm]=useState(false);
 const targets=[...s.aircraft,...(s.projects||[])],today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/London'});
 const all=spendingReport(s),events=spendingReport(s,{from,to,category:cat,aircraft:air,supplier:ret,min,max});
 const targetName=(p:any)=>Object.keys(purchaseTargets(p)).map(id=>targetLabel(targets,id)).join();
 const byPurchase=new Map<string,typeof events>();
 for(const event of events){const group=byPurchase.get(event.p.id);if(group)group.push(event);else byPurchase.set(event.p.id,[event]);}
 const purchases=s.purchases.filter((p:any)=>byPurchase.has(p.id)&&[p.supplier,p.reference,p.notes,...p.lines.map((l:any)=>l.name)].join(' ').toLowerCase().includes(q.toLowerCase())).sort((a:any,b:any)=>sort==='price-desc'?net(b)-net(a):sort==='price-asc'?net(a)-net(b):sort==='retailer'?(a.supplier||'').localeCompare(b.supplier||''):sort==='category'?purchaseCategory(a).localeCompare(purchaseCategory(b)):sort==='aircraft'?targetName(a).localeCompare(targetName(b)):sort==='oldest'?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
 const p=s.purchases.find((p:any)=>p.id===selected);
 const listPosition=useRef<number|null>(null),filterStart=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  if(selected)window.scrollTo({top:0,behavior:'instant'});
  else if(listPosition.current!==null){window.scrollTo({top:listPosition.current,behavior:'instant'});listPosition.current=null;}
 },[selected]);
 const pickCategory=(name:string)=>{C(name);filterStart.current?.scrollIntoView({block:'start'});};
 const filtered=Boolean(from||to||cat||air);
 const row=(p:any)=>{
  const contributions=byPurchase.get(p.id)||[];
  return <button key={p.id} className="row" onClick={()=>{listPosition.current=window.scrollY;onSelect(p.id);Confirm(false)}}><span className="square"><Receipt size={18}/></span><span className="grow"><strong>{p.lines[0].name}{p.lines.length>1?` + ${p.lines.length-1} more`:''}</strong><small>{!filtered&&date(p.date)+' · '}{p.supplier||'Retailer not recorded'} · {purchaseCategory(p)}</small>{filtered&&contributions.map((event:any,index:number)=><small key={index}>{event.refund?(event.value===0?'Refund / return':'Refund'):'Purchase'} · {date(event.date)} · {money(event.value)}</small>)}</span><b>{money(filtered?sum(contributions):net(p))}{filtered&&<small>in this view</small>}</b><ChevronRight size={16}/></button>;
 };
 const refundAmounts=p ? refundShares(p) : [];
 if(p)return <>
  <button className="text-button" onClick={()=>onSelect('')}><ArrowLeft size={16}/> All purchases</button>
  <div className="purchase-heading"><div><span className="eyebrow">{purchaseCategory(p)}</span><h2>{p.lines[0].name}</h2><p>{date(p.date)} · {p.supplier||'Retailer not recorded'}{p.reference?' · '+p.reference:''}</p></div><b>{money(net(p))}</b></div>
  {p.lines.map((l:any,j:number)=><div className="row" key={j}><span className="grow"><strong>{l.name}</strong><small>{p.priceMode==='combined'?'Combined price':`${l.qty} × ${money(l.unit)}`}</small>{l.receipt&&<small>Received {l.receipt.qty} {l.receipt.condition} · {s.items.find((i:any)=>i.id===l.receipt.itemId)?.name}</small>}</span><b>{money(l.qty*l.unit)}</b></div>)}
  {p.components?.map((c:any)=><div className="row" key={c.lineId}><span>{c.qty} × {c.name}<small>{c.receipt?.condition} received · individual price unknown</small></span></div>)}<div className="analytics space-top"><section className="panel"><h2>Linked inventory</h2><button className="text-button" onClick={()=>onLinkInventory(p)}>Link existing inventory</button>{linkedItems(p).map((id:string)=><button className="row" key={id} onClick={()=>onOpenItem(id)}>{s.items.find((i:any)=>i.id===id)?.name}<ChevronRight size={16}/></button>)}{!linkedItems(p).length&&<p className="muted">No inventory linked yet. Edit this purchase to connect items at any time.</p>}{p.priceMode==='combined'&&<small>One price covers this purchase. Individual item prices are not assigned.</small>}</section><section className="panel"><h2>Spending categories</h2>{Object.entries(categoryAmounts(p)).map(([name,amount]:any)=><p className="cost-row" key={name}><span>{name}</span><b>{money(amount)}</b></p>)}</section></div>
  <section className="panel purchase-summary" aria-labelledby="purchase-summary-heading">
   <h2 id="purchase-summary-heading">Payment summary</h2>
   <dl>
    <div><dt>Delivery</dt><dd>{money(p.shipping)}</dd></div>
    <div><dt>Discount</dt><dd>{p.discount ? '−' : ''}{money(p.discount)}</dd></div>
    <div><dt>Purchase total</dt><dd>{money(total(p))}</dd></div>
    {p.refunds.map((refund:any,index:number)=><div className="purchase-refund" key={refund.id}>
     <dt>{refund.amount?'Refund':'Stock return'} <small>{date(refund.date)}</small></dt>
     <dd>−{money(refund.amount)}</dd>
     <dd className="refund-categories">{Object.entries(refundAmounts[index])
      .filter(([,amount])=>Number(amount)>0)
      .map(([name,amount])=><span key={name}>{name} <b>{money(amount)}</b></span>)}</dd><dd>{Object.entries(refund.returns||{}).filter(([,n])=>Number(n)>0).map(([id,n])=><p key={id}>{String(n)} × {s.items.find((i:any)=>i.id===id)?.name} returned</p>)}<button type="button" onClick={()=>onReverse(p,refund)}>Reverse this {refund.amount?'refund':'return'}</button></dd>
    </div>)}
    <div className="purchase-net"><dt>Net spent</dt><dd>{money(net(p))}</dd></div>
   </dl>
  </section><p className="pre">{p.notes}</p>
  <div className="buttons"><button onClick={()=>onEdit(p)}>Edit purchase</button><button onClick={()=>onRefund(p)}>Refund / return</button><button onClick={()=>Confirm(true)}>Delete purchase</button></div>
  {confirm&&<div className="delete-confirm"><h3>Delete this purchase?</h3>{!changePreview(s,{type:'deletePurchase',id:p.id}).error&&<p>This removes {money(net(p))} from spending and removes its refund records. {receiptLines(p).some((l:any)=>l.receipt)?'Its recorded stock receipts will be reversed only if the units remain available in the received condition. Purchases with returned stock cannot be deleted this way.':'Existing inventory quantities stay as they are.'} Stock history is retained. You can undo this action.</p>}<ChangePreview state={s} command={{type:'deletePurchase',id:p.id}}/><div className="buttons"><button onClick={()=>Confirm(false)}>Keep purchase</button><button className="danger" disabled={!!changePreview(s,{type:'deletePurchase',id:p.id}).error} onClick={()=>onDelete(p)}>Delete purchase</button></div></div>}
 </>;
 const groups=categoryNames(financialView(s)).flatMap(name=>{
  const entries=spendingReport(s,{from,to,category:name});
  if (!entries.length) return [];
  return [{
   name,
   value:sum(entries),
   gross:sum(entries.filter(entry=>!entry.refund)),
   refunds:Math.abs(sum(entries.filter(entry=>entry.refund))),
  }];
 }).sort((a,b)=>b.value-a.value);
 return <>
  <div className="spending-metrics"><section className="expense"><span>LIFETIME EXPENDITURE</span><b>{money(sum(all))}</b><small>{s.purchases.length} purchases · refunds included</small></section><section className="panel month-stat"><span className="eyebrow">THIS MONTH</span><b>{money(sum(spendingReport(s,{from:today.slice(0,7)+'-01',to:today})))}</b><small>{new Date().toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'Europe/London'})}</small></section></div>
  <div ref={filterStart} className="section-head space-top"><h2>{q||cat||air||ret||from||to||min||max?'Purchases':'Recent purchases'}</h2></div>
  <div className="purchase-filters"><label>Search purchases<input placeholder="Item, order or notes…" value={q} onChange={e=>Q(e.target.value)}/></label><label>Spending category<select value={cat} onChange={e=>C(e.target.value)}><option value="">All categories</option>{sortOptions(categoryNames(financialView(s)), name=>name).map(c=><option key={c}>{c}</option>)}</select></label><label>Retailer<select value={ret} onChange={e=>R(e.target.value)}><option value="">All retailers</option>{sortOptions(new Set<string>(s.purchases.map((p:any)=>p.supplier).filter(Boolean)), name=>name).map(r=><option key={r}>{r}</option>)}</select></label></div>
  <details><summary>Date and price filters</summary><div className="purchase-filters"><label>From<input type="date" value={from} onChange={e=>F(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>T(e.target.value)}/></label><label>Minimum price (£)<input type="number" min="0" step=".01" value={min} onChange={e=>Min(e.target.value)}/></label><label>Maximum price (£)<input type="number" min="0" step=".01" value={max} onChange={e=>Max(e.target.value)}/></label></div></details>
  <div className="section-head"><small>{purchases.length} purchases · {money(sum(events.filter((e:any)=>purchases.includes(e.p))))} in this view</small><select aria-label="Sort purchases" value={sort} onChange={e=>Sort(e.target.value)}><option value="category">Category A–Z</option><option value="price-desc">Highest price</option><option value="price-asc">Lowest price</option><option value="date">Newest first</option><option value="oldest">Oldest first</option><option value="retailer">Retailer A–Z</option></select></div>
  {purchases.map(row)}{!purchases.length&&s.purchases.length>0&&<p className="empty">No matching purchases. Clear the filters to see more.</p>}<button className="text-button" onClick={()=>{Q('');C('');A('');R('');F('');T('');Min('');Max('')}}>Clear filters</button><p className="footnote">Purchases without dates count towards lifetime expenditure and appear when no date filter is selected.</p>
  {!s.purchases.length&&<section className="panel purchase-welcome"><Receipt size={30}/><h2>Your first purchase starts here</h2><p>Record an aircraft, a spare part or a whole order. Link inventory now or whenever you’re ready.</p><button className="primary" onClick={onAdd}><Plus size={16}/> Add purchase</button></section>}
 {s.purchases.length>0&&<details className="panel"><summary>Spending breakdown</summary><section className="panel"><div className="section-head"><h2>Spending by category</h2></div><div className="category-chart">{groups.map(g=><button key={g.name} onClick={()=>pickCategory(g.name)}><span>{g.name}<b>{money(g.value)}</b></span><i style={{width:Math.max(2,Math.abs(g.value)/Math.max(1,...groups.map(g=>Math.abs(g.value)))*100)+'%'}}/></button>)}</div></section>
  {groups.length>0&&<section className="panel category-totals" aria-labelledby="category-totals-heading">
   <h2 id="category-totals-heading">Category totals</h2>
   <ul>
    {groups.map(group=><li key={group.name}>
     <button type="button" className="text-button" onClick={()=>pickCategory(group.name)}>{group.name}</button>
     <dl>
      <div><dt>Total</dt><dd>{money(group.gross)}</dd></div>
      <div><dt>Refunds</dt><dd>{money(group.refunds)}</dd></div>
      <div className="category-net"><dt>Net spent</dt><dd>{money(group.value)}</dd></div>
     </dl>
    </li>)}
   </ul>
  </section>}</details>}
 </>;
}

export function PurchaseForm({s,value,onSave,busy,onCreateCategory,onCreateItemType}:any){
 const [p,P]=useState(()=>({...structuredClone(value),categoryAllocations:value.categoryAllocations||Object.entries(categoryAmounts(value)).map(([category,amount])=>({category,amount}))}));
 const update=(next:any)=>{if(next.categoryAllocations.length===1)next.categoryAllocations=[{...next.categoryAllocations[0],amount:total(next)}];return next;};
 const set=(k:string,v:any)=>P((p:any)=>update({...p,[k]:v}));
 const edit=(j:number,patch:any)=>P((p:any)=>update({...p,lines:p.lines.map((l:any,i:number)=>i===j?{...l,...patch}:l)}));
 const combined=p.priceMode==='combined';
 return <form onSubmit={e=>{e.preventDefault();onSave(p)}}>
  <div className="two"><label>Purchase date<input type="date" value={p.date} onChange={e=>set('date',e.target.value)}/></label><label>Retailer<input autoComplete="organization" value={p.supplier} onChange={e=>set('supplier',e.target.value)} placeholder="e.g. HobbyRC"/></label></div>
  {p.lines.length===1&&<label>How was it priced?<select value={p.priceMode||'itemised'} onChange={e=>{const mode=e.target.value;P({...p,priceMode:mode,lines:p.lines.map((l:any)=>({...l,unit:l.unit*l.qty,qty:1,createStock:false,stockAction:mode==='combined'?'link':l.stockAction}))})}}><option value="itemised">Individual item prices</option><option value="combined">One combined price for several items</option></select></label>}
  {p.lines.map((l:any,j:number)=><section className="purchase-line" key={j}><div className="line-title"><span>{combined?'PURCHASE':'ITEM '+(j+1)}</span>{p.lines.length>1&&<button type="button" aria-label="Remove item" onClick={()=>set('lines',p.lines.filter((_:any,n:number)=>n!==j))}><X size={16}/></button>}</div><label>{combined?'Purchase description':'Item name'}<input required value={l.name} placeholder={combined?'e.g. Whoop, batteries and spare props':'e.g. Gemfan propellers'} onChange={e=>edit(j,{name:e.target.value,})}/></label><div className="two"><label>{combined?'Combined price (£)':'Unit price (£)'}<input required type="number" min="0" step=".01" value={(combined?l.unit*l.qty:l.unit)/100} onChange={e=>edit(j,{unit:pence(e.target.value),...(combined?{qty:1}:{})})}/></label>{!combined&&<label>Quantity<input required type="number" min="1" step="1" value={l.qty} onChange={e=>edit(j,{qty:Number(e.target.value)})}/></label>}</div>
  <label>Stock action<select aria-label={'Stock action for item '+(j+1)} value={l.stockAction||(l.createStock?'create':l.receipt?'receive':linkedItems({lines:[l]}).length?'link':'none')} onChange={e=>edit(j,{stockAction:e.target.value,createStock:false,...(e.target.value==='create'||e.target.value==='none'?{itemId:'',relatedItems:[]}:{} )})}>
   {!combined&&<><option value="receive">Add to existing stock</option><option value="create">Create a new inventory item</option></>}<option value="link">Link existing records — no stock change</option><option value="none">Record expenditure only</option></select></label>
  {(l.stockAction==='receive'||(!l.stockAction&&l.receipt))&&<><label>Search existing stock<input aria-label={'Search existing stock for item '+(j+1)} placeholder="Find motors, props or equipment…" value={l.stockSearch||''} onChange={e=>edit(j,{stockSearch:e.target.value})}/></label><label>Inventory item<select required aria-label={'Inventory item for line '+(j+1)} value={l.itemId||''} onChange={e=>{const item=s.items.find((i:any)=>i.id===e.target.value);edit(j,{itemId:e.target.value,relatedItems:[],...(item?{name:item.name,inventoryCategory:item.category}:{})});}}><option value="">Select an item</option>{sortOptions(s.items.filter((i:any)=>i.id===l.itemId||(!i.archived&&i.name.toLowerCase().includes((l.stockSearch||'').toLowerCase()))), (i:any)=>i.name).map((i:any)=><option key={i.id} value={i.id}>{i.name} · {i.available} available</option>)}</select></label>{l.itemId&&<small>Compatibility: {(s.items.find((i:any)=>i.id===l.itemId)?.compatible||[]).map((id:string)=>s.aircraft.find((a:any)=>a.id===id)?.name).filter(Boolean).join(', ')||'Not specified'}. Existing item details are preserved.</small>}</>}
  {['receive','create'].includes(l.stockAction)||(l.receipt&&!l.stockAction)||l.createStock?<><label>Received condition<select value={l.stockCondition||l.receipt?.condition||'New'} onChange={e=>edit(j,{stockCondition:e.target.value})}><option>New</option><option>Used</option></select></label><small>{l.qty} {l.stockCondition||l.receipt?.condition||'New'} units will be recorded as received. Editing applies only the quantity difference.</small></>:null}
  {(l.stockAction==='create'||l.createStock)&&<details open><summary>New item details</summary><div className="two"><CategorySelect s={s} value={l.inventoryCategory|| (categoryNames(s).includes(l.category)?l.category:categoryNames(s)[0])} label="Item type" onChange={(name:string)=>edit(j,{inventoryCategory:name})} onCreate={onCreateItemType} busy={busy}/><AssignmentSelect s={s} value={l.assignment} onChange={(a:any)=>edit(j,{assignment:a})}/></div><details><summary>Compatibility</summary>{s.aircraft.filter((a:any)=>!a.archived).map((a:any)=><label className="check" key={a.id}><input type="checkbox" checked={(l.compatible||[]).includes(a.id)} onChange={e=>edit(j,{compatible:e.target.checked?[...(l.compatible||[]),a.id]:(l.compatible||[]).filter((id:string)=>id!==a.id)})}/>{a.name}</label>)}</details></details>}
  {(l.stockAction==='link'||(!l.stockAction&&!l.receipt&&!l.createStock&&linkedItems({lines:[l]}).length>0))&&<details open><summary>Linked inventory · no stock receipt</summary><p className="footnote">Use this for purchases already reflected in your stock counts.</p><div className="inventory-picker">{s.items.map((i:any)=><label className="check" key={i.id}><input type="checkbox" checked={l.itemId===i.id||l.relatedItems?.includes(i.id)||false} onChange={e=>{const ids=linkedItems({lines:[l]}),next=e.target.checked?[...ids,i.id]:ids.filter((id:string)=>id!==i.id);edit(j,{itemId:next.length===1?next[0]:'',relatedItems:next.length>1?next:[]});}}/>{i.name}</label>)}</div></details>}
  </section>)}
  {!combined&&<button className="text-button" type="button" onClick={()=>set('lines',[...p.lines,freshLine(s)])}><Plus size={16}/> Add another item</button>}
  <CategoryAllocation s={s} rows={p.categoryAllocations} total={total(p)} onChange={(rows:any)=>set('categoryAllocations',rows)} onCreate={onCreateCategory} busy={busy}/>
  <details><summary>Delivery, discount and order reference</summary><div className="two"><label>Delivery (£)<input type="number" min="0" step=".01" value={p.shipping/100} onChange={e=>set('shipping',pence(e.target.value))}/></label><label>Discount (£)<input type="number" min="0" step=".01" value={p.discount/100} onChange={e=>set('discount',pence(e.target.value))}/></label></div><label>Order reference<input value={p.reference} onChange={e=>set('reference',e.target.value)}/></label></details>
  <label>Notes<textarea rows={3} value={p.notes||''} onChange={e=>set('notes',e.target.value)}/></label><div className="save-total"><span>Purchase total<b>{money(total(p))}</b></span><button className="primary" disabled={busy||p.categoryAllocations.reduce((n:number,r:any)=>n+r.amount,0)!==total(p)||total(p)<0}>{busy?'Saving…':'Save purchase'}</button></div>
 </form>;
}
