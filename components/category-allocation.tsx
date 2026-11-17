'use client';
import {sortOptions} from '../lib/option-order';
import {useState} from 'react';
import {CategorySelect,AssignmentSelect} from './organisation';
import {financialView,defaultSpendingCategory,categoryNames,SHARED,UNALLOCATED} from '../lib/organisation.mjs';
import {categoryAmounts,gross,balance} from '../lib/spending.mjs';
import {categoryBalance,migrationRows} from '../lib/category-spending.mjs';
import {money} from '../lib/domain.mjs';

export function CategoryAllocation({s,rows,onChange,total,onCreate,busy}:any){
 const [split,Split]=useState(rows.length>1);
 const unused=categoryNames(financialView(s),{active:true}).find((name:string)=>!rows.some((r:any)=>r.category===name));
 const sum=rows.reduce((n:number,r:any)=>n+r.amount,0);
 return <section className="purchase-line">
 {!split?<CategorySelect s={financialView(s)} value={rows[0]?.category} label="Spending category" onCreate={onCreate} busy={busy} onChange={(category:string)=>onChange([{category,amount:total}])}/>:
 rows.map((row:any,index:number)=><div className="two" key={index}>
 <CategorySelect s={financialView(s)} value={row.category} label={'Category '+(index+1)} onCreate={onCreate} busy={busy} onChange={(category:string)=>onChange(rows.map((r:any,i:number)=>i===index?{...r,category}:r))}/>
 <label>Amount (£)<input type="number" min="0" step=".01" required value={row.amount/100} onChange={e=>onChange(rows.map((r:any,i:number)=>i===index?{...r,amount:Math.round(Number(e.target.value)*100)}:r))}/><button type="button" onClick={()=>onChange(rows.filter((_:any,i:number)=>i!==index))}>Remove</button></label>
 </div>)}
 <label className="check"><input type="checkbox" checked={split} onChange={e=>{Split(e.target.checked);if(!e.target.checked)onChange([{category:rows[0]?.category||defaultSpendingCategory(s),amount:total}]);}}/> Split between categories</label>
 {split&&<><button type="button" disabled={!unused} onClick={()=>onChange([...rows,{category:unused,amount:Math.max(0,total-sum)}])}>Add category / remainder</button><p role="status">Remaining {money(total-sum)}</p></>}
 </section>;
}
export function RefundCategories({p,value,onChange}:any){
 const remaining=categoryBalance(p);
 return <details><summary>Choose refund categories</summary><label className="check"><input type="checkbox" checked={!!value.categoryAllocations} onChange={e=>onChange(e.target.checked?Object.keys(remaining).map(category=>({category,amount:0})):undefined)}/> Attribute this refund to specific categories</label>
 {!value.categoryAllocations&&<small>Refunds are distributed proportionally across the remaining category balances.</small>}
 {value.categoryAllocations?.map((row:any,index:number)=><label key={row.category}>{row.category} · {money(remaining[row.category])} remaining<input type="number" min="0" max={remaining[row.category]/100} step=".01" value={row.amount/100} onChange={e=>onChange(value.categoryAllocations.map((r:any,i:number)=>i===index?{...r,amount:Math.round(Number(e.target.value)*100)}:r))}/></label>)}
 {value.categoryAllocations&&<p>Remaining to attribute {money(value.amount-value.categoryAllocations.reduce((n:number,r:any)=>n+r.amount,0))}</p>}
 </details>;
}
export function MigrationReview({s,onConfirm,busy}:any){
 const [choices,Choices]=useState<any>({}),[reservations,Reservations]=useState<any>({}),[confirmed,Confirmed]=useState(false);
 const total=s.purchases.reduce((n:number,p:any)=>n+gross(p),0),net=s.purchases.reduce((n:number,p:any)=>n+balance(p),0);
 const setChoice=(id:string,value:any)=>{Choices({...choices,[id]:value});Confirmed(false);};
 const sourceChoice=(p:any,source:string)=>({source,mapping:Object.fromEntries(migrationRows(p,source).map((row:any)=>[row.key,source==='categories'?row.key:row.key===SHARED?'Shared Equipment':!row.key||row.key===UNALLOCATED?'Unallocated':[...s.aircraft,...s.projects].find((a:any)=>a.id===row.key)?.name||'Unallocated']))});
 const preview:any={};
 for(const p of s.purchases){const choice=choices[p.id];if(choice)for(const row of migrationRows(p,choice.source)){const name=choice.mapping[row.key]||'Awaiting choice';preview[name]=(preview[name]||0)+row.amount;}}
 const affected=s.projects.filter((p:any)=>s.items.some((i:any)=>i.assignment?.type==='project'&&i.assignment.id===p.id));
 const ready=s.purchases.every((p:any)=>choices[p.id]&&Object.values(choices[p.id].mapping).every((name:any)=>name.trim()))&&affected.every((p:any)=>reservations[p.id]);
 return <section><p>Review each purchase and choose which existing classification to use. Category names can be edited here, including new custom names.</p>
 <datalist id="migration-categories">{sortOptions(s.spendingCategoryCatalog, (c:any)=>c.name).map((c:any)=><option key={c.id} value={c.name}/>)}</datalist>
 {s.purchases.map((p:any)=><section className="purchase-line" key={p.id}><h3>{p.lines[0].name}</h3><p>{money(gross(p))} total · {money(balance(p))} after refunds</p>
 <small>Existing categories {Object.entries(categoryAmounts(p)).map(([name,amount]:any)=>name+' '+money(amount)).join(' · ')}</small>
 <small className="space-top">Existing cost assignments {migrationRows(p,'assignments').map((row:any)=>([...s.aircraft,...s.projects].find((a:any)=>a.id===row.key)?.name||(row.key===SHARED?'Shared / General':'Unallocated'))+' '+money(row.amount)).join(' · ')}</small>
 <label>Classification to retain<select value={choices[p.id]?.source||''} onChange={e=>setChoice(p.id,sourceChoice(p,e.target.value))}><option value="" disabled>Choose after reviewing both classifications</option><option value="assignments">Existing aircraft / project cost assignments</option><option value="categories">Existing spending categories</option></select></label>
 {choices[p.id]&&migrationRows(p,choices[p.id].source).map((row:any)=><label key={row.key}>{money(row.amount)} → Spending category<input required maxLength={80} list="migration-categories" value={choices[p.id].mapping[row.key]} onChange={e=>setChoice(p.id,{...choices[p.id],mapping:{...choices[p.id].mapping,[row.key]:e.target.value}})}/></label>)}
 </section>)}
 {affected.map((p:any)=><section key={p.id}><h3>{p.name} · inventory reservations</h3><p>{s.items.filter((i:any)=>i.assignment?.id===p.id).length} inventory items</p><label>Move reservations to<select value={reservations[p.id]||''} onChange={e=>{Reservations({...reservations,[p.id]:e.target.value});Confirmed(false)}}><option value="" disabled>Choose destination</option><option value={SHARED}>General use</option><option value={UNALLOCATED}>Unallocated</option>{sortOptions(s.aircraft, (a:any)=>a.name).map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label></section>)}
 <h3>Proposed category totals</h3>{Object.entries(preview).map(([name,amount]:any)=><p className="cost-row" key={name}><span>{name}</span><b>{money(amount)}</b></p>)}<div className="totals"><p>Before · total / net <b>{money(total)} / {money(net)}</b></p><p>After · total / net <b>{money(total)} / {money(net)}</b></p></div>
 <p>The original records are retained in your backup data. Refunds will be distributed across the chosen category balances.</p>
 <label className="check"><input type="checkbox" disabled={!ready} checked={confirmed} onChange={e=>Confirmed(e.target.checked)}/> I have reviewed these mappings and confirm the migration.</label>
 <button className="primary full" disabled={busy||!ready||!confirmed} onClick={()=>onConfirm({type:'migrateCategories',confirmed:true,purchases:choices,reservations,label:'Migrated spending categories and reservations'})}>Apply reviewed migration</button>
 </section>;
}
