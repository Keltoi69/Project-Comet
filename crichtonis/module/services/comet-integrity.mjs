// Common source activation gate and local serialization. Cross-client operations use the active WM.
export function itemDenied(item) {
 const s=item?.system??{},f=item?.flags?.crichtonis??{};
 return !item||s.disabled===true||s.creationPendingApproval===true||s.active===false||(!s.approvalStatus&&f.creationPendingApproval===true)||
 ['pending','rejected'].includes(String(s.approvalStatus||f.approvalStatus||'').toLowerCase())||f.lootSuggestion===true;
}
const queue=new Map();
export function serialFor(key,fn){
 const prior=queue.get(key)??Promise.resolve();
 const result=prior.catch(()=>{}).then(fn);queue.set(key,result);
 result.finally(()=>{if(queue.get(key)===result)queue.delete(key)}).catch(()=>{});
 return result;
}
export const activeWM=()=>!!game.user?.isGM&&(!game.users?.activeGM||game.users.activeGM.id===game.user.id);
// V14 ownership is a numeric mapping: never put a nested deletion operator in it.
const ops=()=>foundry.data.operators;
export const validOwnership=own=>!!own&&typeof own==='object'&&!Array.isArray(own)&&Object.entries(own).every(([k,v])=>k&&!k.includes('.')&&Number.isInteger(v)&&v>=-1&&v<=3);
export function mergeOwnership(base,change={}){
 const {ForcedReplacement,ForcedDeletion}=ops();
 let out={...base};
 const patch=change.ownership;
 if(patch instanceof ForcedReplacement)out={...ForcedReplacement.get(patch)};
 else if(patch!==undefined){
  if(!patch||typeof patch!=='object'||Array.isArray(patch))return null;
  for(const [k,v] of Object.entries(patch)){if(k.startsWith('-='))delete out[k.slice(2)];else if(v instanceof ForcedDeletion)delete out[k];else out[k]=v;}
 }
 for(const [k,v] of Object.entries(change))if(k.startsWith('ownership.')){
  const id=k.slice(10);if(id.startsWith('-='))delete out[id.slice(2)];else if(v instanceof ForcedDeletion)delete out[id];else out[id]=v;
 }
 return validOwnership(out)?out:null;
}
export function ownerPatch(doc,next){
 if(!validOwnership(next)||!Object.hasOwn(next,'default'))throw Error('Invalid explicit ownership map.');
 return {ownership:ops().ForcedReplacement.create({...next})};
}
const sameOwnership=(a,b)=>validOwnership(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
export async function setDocumentOwnership(doc,next){
 if(!activeWM())throw Error('Active WasteMaster required to set ownership.');
 const patch=ownerPatch(doc,next);
 if(!sameOwnership(doc.ownership,next))await doc.update(patch);
 if(!sameOwnership(doc.ownership,next))throw Error('Ownership did not persist for '+doc.uuid);
 return doc;
}

// A single active-WM queue coordinates stock mutations across otherwise separate services.
export const stockSerial=fn=>serialFor('comet:stock',fn);
export function canOwn(actor,user=game.user){return !!(user&&(user.isGM||actor?.testUserPermission?.(user,'OWNER')||user.id===game.user?.id&&actor?.isOwner));}
export function unresolvedStock(actor){
 const key=actor?.isToken&&actor?.token?.uuid?actor.token.uuid:actor?.uuid??actor?.id;
 const pending=['prepared','source-debited','settlement-debited','destination-credited','needs-reconciliation','reversing'];
 if(['cometEquipmentReceipts','cometDayReceipts'].some(k=>Object.values(actor?.getFlag?.('crichtonis',k)??{}).some(r=>pending.includes(r.state))))return true;
 const j=game.journal?.find?.(d=>d.getFlag?.('crichtonis','cometJournalKind')==='wmCampaign');
 if(!j)return false;
 return ['cometInventoryReceipts','cometWorkbenchProjects','cometAdvancementTransactions'].some(k=>Object.values(j.getFlag('crichtonis',k)??{}).some(r=>pending.includes(r.state)&&[r.actor,r.source,r.destination].includes(key)));
}
