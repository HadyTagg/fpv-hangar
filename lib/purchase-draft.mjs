import {gross} from './spending.mjs';
// Auto-follow price changes for a single category, but preserve explicit edits.
export function updatePurchaseDraft(previous,next){
 if(next.categoryAllocations.length===1&&gross(next)!==gross(previous))
  return {...next,categoryAllocations:[{...next.categoryAllocations[0],amount:gross(next)}]};
 return next;
}
