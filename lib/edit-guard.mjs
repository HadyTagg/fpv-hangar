export function canonical(value){if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).filter(k=>value[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';return JSON.stringify(value);}
export const editCollection=type=>({purchaseV2:'purchases',purchase:'purchases',item:'items',aircraft:'aircraft',linkInventory:'purchases',deletePurchase:'purchases',reverseRefund:'purchases'})[type];
export function checkEdit(state,command,required=false){
 const collection=editCollection(command.type);if(!collection)return;
 const guard=command.editGuard;if(!guard){if(required)throw Error('Reload the app before saving: this form has no original record snapshot.');return;}
 const current=state[collection].find(r=>r.id===(command.value?.id||command.id));
 if(guard.intent==='create'){if(current)throw Error('This record already exists. Review the latest record before saving.');}
 else if(guard.intent==='edit'){if(!current)throw Error('This record was deleted. Your draft has been kept; it cannot recreate the record.');if(canonical(current)!==canonical(guard.original))throw Error('This record changed in another window. Your draft has been kept. Review the latest record before saving.');}
 else throw Error('Choose creation or editing explicitly.');
}
