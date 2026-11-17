'use client';
import {useState} from 'react';
import {sortOptions} from '../lib/option-order';

export function PurchaseItemPicker({items,ids,multiple,onChange}:{
 items:any[], ids:string[], multiple:boolean, onChange:(ids:string[])=>void
}){
 const [query,setQuery]=useState('');
 const selected=ids.map(id=>items.find(i=>i.id===id)).filter(Boolean);
 const matches=sortOptions(items.filter(i=>!i.archived&&!ids.includes(i.id)&&i.name.toLowerCase().includes(query.trim().toLowerCase())),i=>i.name);
 return <div className="purchase-picker">
 {selected.map(i=><div className="section-head" key={i.id}><strong>{i.name} <small>{i.available} available</small></strong><button type="button" onClick={()=>{onChange(ids.filter(id=>id!==i.id));setQuery('')}}>{multiple?'Remove link':'Change item'}</button></div>)}
 {(multiple||!ids.length)&&<><label>{multiple?'Link recorded inventory':'Find existing item'}<input type="search" placeholder="Search inventory…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
 <div className="item-suggestions picker-matches">{matches.map(i=><button type="button" key={i.id} onClick={()=>{onChange(multiple?[...ids,i.id]:[i.id]);setQuery('')}}><span>{i.name}<small>{i.available} available</small></span><span>{multiple?'Link':'Select'}</span></button>)}{!matches.length&&<small>No matching items</small>}</div></>}
 </div>;
}
