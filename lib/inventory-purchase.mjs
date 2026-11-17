// Purchase snapshots detect stale selections, including legacy lines without stable IDs.
export const purchaseSnapshot = purchase => JSON.stringify(purchase);
export const lineLinks = line => [...new Set([line.itemId, ...(line.relatedItems || [])].filter(Boolean))];
export function linkBlockReason(purchase, line) {
 if (purchase.components?.some(component => component.receipt)) return 'This bundle already has received components. Open its inventory links instead of adding the stock again.';
 if (line.receipt) return 'Stock has already been received. Open the linked inventory item instead.';
 if (purchase.priceMode !== 'combined' && lineLinks(line).length) return 'This purchase line is already linked. Open its inventory item to avoid duplicate stock.';
 return '';
}
export function inventoryPurchase(item, draft) {
 const lines = [['New', item.available - item.availableUsed, draft.newPrice], ['Used', item.availableUsed, draft.usedPrice]]
  .filter(([, qty]) => qty > 0)
  .map(([condition, qty, unit]) => ({lineId: `${draft.id}-${condition}`, name: item.name, category: item.category, qty, unit,
   itemId: item.id, stockAction: 'receive', stockCondition: condition}));
 return {id:draft.id, date:draft.date, supplier:draft.supplier || '', reference:draft.reference || '', notes:draft.notes || '',
  shipping:draft.shipping, discount:draft.discount, priceMode:'itemised', purpose:'Other', refunds:[], lines,
  categoryAllocations:draft.categoryAllocations};
}
export function createInventory(s, command, savePurchase) {
 const {value, purchaseMode, selection, purchase} = command;
 if (!['none', 'existing', 'new'].includes(purchaseMode)) throw Error('Choose a purchase option');
 if (s.items.some(item => item.id === value.id)) throw Error('This inventory item has already been saved. Refresh to view it; no duplicate was created.');
 const item = {...value, availableUsed:value.availableUsed ?? 0, assignment:value.assignment || {type:'shared'}, installed:{}, consumed:0, removed:0};
 if (!Number.isSafeInteger(item.available) || !Number.isSafeInteger(item.availableUsed) || item.availableUsed < 0 || item.available < item.availableUsed) throw Error('Enter valid New and Used quantities');
 if (purchaseMode === 'existing') {
  if (!selection?.purchaseId || !Number.isInteger(selection.lineIndex) || selection.lineIndex < 0) throw Error('Select a purchase line before saving');
  const p = s.purchases.find(p => p.id === selection?.purchaseId);
  if (!p || purchaseSnapshot(p) !== selection.snapshot) throw Error('The selected purchase changed or was deleted. Refresh purchases and select the line again; your inventory details are kept.');
  const line = p.lines[selection.lineIndex];
  if (!line || (selection.lineId || '') !== (line.lineId || '')) throw Error('Select a valid purchase line');
  const blocked = linkBlockReason(p, line);
  if (blocked) throw Error(blocked);
  // Preserve the primary link (including returned-stock attribution) and all prior links.
  if (!line.itemId && !line.relatedItems?.length) line.itemId = item.id;
  else line.relatedItems = [...new Set([...(line.relatedItems || []), item.id])];
  line.stockAction = 'link';
 } else if (purchaseMode === 'new') {
  if (!purchase?.id || s.purchases.some(p => p.id === purchase.id)) throw Error('This purchase has already been recorded');
  if (item.available < 1) throw Error('Enter at least one received unit for a new purchase');
  const p = inventoryPurchase(item, purchase);
  if (p.lines.some(line => !Number.isSafeInteger(line.unit) || line.unit < 0)) throw Error('Enter a unit price of £0 or more for each received condition');
  // Receipts are the sole source of initial stock for a new purchase.
  item.available = 0; item.availableUsed = 0;
  s.items.push(item);
  savePurchase(s, p);
  return;
 }
 s.items.push(item);
}
