export const normalizeChoiceType=type=>String(type||'').toLowerCase().replace(/\s+/g,'');
const strictBase=new Set(['mutation','augmentation','feat','language','skill','psypower','toileraffinity','weapon','armor','gem','tool','consumable','material','container','trinket','mount','vehicle','ammo','mountmodule','armormod','synapsearm','spellbrand','printplate']);
export function strictDocumentTypesForChoiceFilter(category,allowedTypes){
 const allowed=[...new Set(Array.from(allowedTypes??[]).map(normalizeChoiceType).filter(Boolean))],normalizedCategory=normalizeChoiceType(category);
 if(strictBase.has(normalizedCategory)){
  const strict=allowed.filter(type=>strictBase.has(type));
  return new Set(strict.length>1?strict:[normalizedCategory]);
 }
 const strict=allowed.filter(type=>strictBase.has(type));
 return new Set(strict.length&&strict.length===allowed.length?strict:[]);
}
export function acceptsSmallGem(doc,tags,category,preferredTags){
 if(normalizeChoiceType(doc?.type)!=='gem'||normalizeChoiceType(category)!=='gem'||!preferredTags?.has('small'))return true;
 const size=String(doc.system?.gemSize||doc.system?.size||'').trim().toLowerCase();
 return size==='small'||(!size&&(tags.has('small')||/\bsmall\b/i.test(doc.name||'')));
}
export function canSpendFreeAttributePoint(remaining,lock,cap,value){
 return Number(remaining)>0&&Number(lock)<0&&(Number(cap)<0||Number(value)<Number(cap));
}
