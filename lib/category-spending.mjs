import {categoryAmounts, purchaseTargets, gross, splitPennies} from './spending.mjs';
import {categoryKey, cleanName, assignmentFromValue, SHARED, UNALLOCATED} from './organisation.mjs';

export function refundShares(p) {
 const remaining = {...categoryAmounts(p)};
 return p.refunds.map(refund => {
  const shares = refund.categoryAllocations
   ? Object.fromEntries(refund.categoryAllocations.map(row => [row.category, row.amount]))
   : splitPennies(refund.amount, Object.entries(remaining));
  for (const [category, amount] of Object.entries(shares)) remaining[category] = (remaining[category] || 0) - amount;
  return shares;
 });
}
export function categoryBalance(p) {
 const remaining = {...categoryAmounts(p)};
 for (const shares of refundShares(p)) for (const [name, amount] of Object.entries(shares)) remaining[name] -= amount;
 return remaining;
}
export function validateCategorySpending(s) {
 const catalog=s.spendingCategoryCatalog || s.categoryCatalog || [];
 const names = new Set(catalog.map(c => c.name));
 if(new Set(catalog.map(c=>categoryKey(c.name))).size!==catalog.length)throw Error('Duplicate spending categories');
 const checkRows = (rows, total, limits) => {
  if (!Array.isArray(rows) || !rows.length) throw Error('Choose a spending category');
  const seen = new Set();
  let sum = 0;
  for (const row of rows) {
   if (!names.has(row.category) || seen.has(row.category)) throw Error('Choose unique, existing spending categories');
   if (!Number.isSafeInteger(row.amount) || row.amount < 0) throw Error('Use valid category amounts');
   if (limits && row.amount > (limits[row.category] || 0)) throw Error('Refund exceeds the remaining amount in this category');
   seen.add(row.category); sum += row.amount;
  }
  if (sum !== total) throw Error('Category amounts must equal the total');
 };
 for (const p of s.purchases) {
  if (s.categoryWorkflowRevision && !p.categoryAllocations) throw Error('Purchase needs a spending category');
  if (p.categoryAllocations) checkRows(p.categoryAllocations, gross(p));
  const remaining = {...categoryAmounts(p)};
  const refunds=refundShares(p);
  p.refunds.forEach((refund, index) => {
   if (refund.categoryAllocations) checkRows(refund.categoryAllocations, refund.amount, remaining);
   const shares = refunds[index];
   for (const [name, amount] of Object.entries(shares)) {
    remaining[name] = (remaining[name] || 0) - amount;
    if (remaining[name] < 0) throw Error('Refund exceeds category balance');
   }
  });
 }
}
export function migrationRows(p, source) {
 return Object.entries(source === 'assignments' ? purchaseTargets(p) : categoryAmounts(p)).map(([key, amount]) => ({key, amount}));
}
export function migrateCategories(s, command) {
 if (s.categoryWorkflowRevision) return;
 if (!command.confirmed) throw Error('Review and confirm the migration first');
 const before = s.purchases.reduce((sum,p) => sum + gross(p), 0);
 s.categoryMigrationOriginal = {projects:structuredClone(s.projects || []), purchases:structuredClone(s.purchases), reservations:s.items.map(i=>({id:i.id,assignment:structuredClone(i.assignment)}))};
 const ensureCategory = raw => {
  const name = cleanName(raw);
  if (!name || name.length > 80) throw Error('Choose a category for every amount');
  const existing = s.spendingCategoryCatalog.find(c=>categoryKey(c.name)===categoryKey(name));
  if (existing) return existing.name;
  s.spendingCategoryCatalog.push({id:crypto.randomUUID(),name,archived:false});
  return name;
 };
 for (const p of s.purchases) {
  const choice = command.purchases?.[p.id];
  if (!choice || !['categories','assignments'].includes(choice.source)) throw Error('Review every purchase');
  const amounts = new Map();
  for (const row of migrationRows(p, choice.source)) {
   const name = ensureCategory(choice.mapping?.[row.key]);
   amounts.set(name,(amounts.get(name)||0)+row.amount);
  }
  p.categoryAllocations = [...amounts].map(([category,amount])=>({category,amount}));
  // Original classifications and refunds remain recoverable in the migration copy.
  for (const refund of p.refunds) delete refund.categoryAllocations;
  delete p.aircraft; delete p.scope; delete p.allocations; delete p.categoryOverride; delete p.mixedCategory;
 }
 for (const item of s.items) if (item.assignment?.type === 'project') {
  const destination = command.reservations?.[item.assignment.id];
  if (![SHARED,UNALLOCATED,...s.aircraft.map(a=>a.id)].includes(destination)) throw Error('Choose a reservation destination for every project');
  item.assignment = assignmentFromValue({...s,projects:[]},destination);
 }
 s.projects = [];
 s.categoryWorkflowRevision = 1;
 if (s.purchases.reduce((sum,p)=>sum+gross(p),0)!==before) throw Error('Migration total mismatch');
 validateCategorySpending(s);
}
