// A form ID identifies one unfinished submission, including when several refunds
// belong to the same purchase. Clone the complete form to retain its retry ID.
export const draftKey = (kind, value) => kind + ':' + (kind==='stock'?value._draft?.operationId:value.id);
export function keepDraft(drafts, kind, value) {
 drafts[draftKey(kind,value)] = {m:kind,value:structuredClone(value)};
}
