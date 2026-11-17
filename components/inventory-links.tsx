'use client';
import {useState} from 'react';
import {receiptLines} from '../lib/stock.mjs';
export function InventoryLinks({s,p,value,onChange}:any){
 const [search,Search]=useState('');
 const fixed=new Set((p?.priceMode==='combined'?p.components||[]:receiptLines(p)).flatMap((l:any)=>[l.itemId,...(l.relatedItems||[])].filter(Boolean)));
 for(const refund of p?.refunds||[])for(const [id,qty] of Object.entries(refund.returns||{}))if(Number(qty)>0)fixed.add(id);
 return <section><p>Connect this purchase to equipment already in your inventory. <strong>Quantities and spending stay unchanged.</strong></p><label>Find inventory<input value={search} onChange={e=>Search(e.target.value)} placeholder="Search equipment or spares…"/></label><div className="inventory-picker">{s.items.filter((i:any)=>(!i.archived||fixed.has(i.id)||value.includes(i.id))&&i.name.toLowerCase().includes(search.toLowerCase())).map((i:any)=><label className="check" key={i.id}><input type="checkbox" disabled={fixed.has(i.id)} checked={fixed.has(i.id)||value.includes(i.id)} onChange={e=>onChange(e.target.checked?[...value,i.id]:value.filter((id:string)=>id!==i.id))}/><span>{i.name}{fixed.has(i.id)&&<small>Linked through a purchase line · edit that line to change it</small>}</span></label>)}</div><p className="footnote">Manual links can be removed here. They do not assign a price or received quantity to an item.</p></section>;
}
