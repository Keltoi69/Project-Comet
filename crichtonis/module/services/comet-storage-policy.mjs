// Administrative storage only. Capacity is WM-entered, never a new canonical size rule.
import {inventoryWeightForItem,currencyWeightForAmount} from './movement-service.mjs';
const flag=(a,k)=>a?.getFlag?.('crichtonis',k)??a?.flags?.crichtonis?.[k];
export const isPrivateStore=a=>!!(flag(a,'cometContainerBacking')||flag(a,'cometPartyBacking'));
export function storagePolicy(actor){
 const raw=flag(actor,'cometStoragePolicy')??{};
 const mode=['public','restricted','private'].includes(raw.mode)?raw.mode:'public';
 const capacity=raw.capacity==null||raw.capacity===''?null:Number(raw.capacity);
 return {...raw,mode,locked:raw.locked===true,archived:raw.archived===true,capacity:Number.isFinite(capacity)&&capacity>=0?capacity:null,users:Array.isArray(raw.users)?raw.users:[]};
}
export function validateStoragePolicy(raw){
 const capacity=raw.capacity===''||raw.capacity==null?null:Number(raw.capacity);
 if(capacity!==null&&(!Number.isFinite(capacity)||capacity<0))throw Error('Capacity must be blank (unknown) or a finite nonnegative lb value.');
 if(!['public','restricted','private'].includes(raw.mode)||!Array.isArray(raw.users)||raw.mode==='restricted'&&!raw.users.length)throw Error('Select access mode and at least one permitted user for restricted access.');
 if(capacity!==null&&!String(raw.source??'').trim())throw Error('Document the WM-confirmed capacity source.');
 return {capacity,mode:raw.mode,users:[...new Set(raw.users)],locked:!!raw.locked,archived:!!raw.archived,source:String(raw.source??''),note:String(raw.note??'')};
}
export function allowedStorage(policy,user){
 return !!user&&(user.isGM||!policy.locked&&!policy.archived&&(policy.mode==='public'||policy.mode==='restricted'&&policy.users.includes(user.id)));
}
export function storageWeight(actor){
 const r=actor?.system?.resources??{},curr=r.currency??{};
 return Array.from(actor?.items??[]).reduce((n,i)=>n+inventoryWeightForItem(i,Number(i.system?.quantity??1)),0)+['tc','plumes','nibs'].reduce((n,k)=>n+currencyWeightForAmount(k,Number(curr[k]??(k==='tc'?r.tc:0)??0)),0);
}
export function assertStorageChange(actor,delta){
 if(!isPrivateStore(actor))return;
 const p=storagePolicy(actor);
 if(p.archived)throw Error('This storage record is archived; restore it before transferring inventory.');
 const after=storageWeight(actor)+delta;
 if(!Number.isFinite(after))throw Error('Storage weight cannot be calculated.');
 if(delta>0&&p.capacity!==null&&after>p.capacity+1e-7)throw Error('Destination storage capacity would be exceeded ('+after.toFixed(2)+' / '+p.capacity+' lb).');
}
export function registerStoragePolicies(){
 Hooks.on('preDeleteActor',(a,opts,u)=>{if(u===game.user.id&&isPrivateStore(a)){ui.notifications.warn('Archive managed storage through its management workflow; do not delete the backing Actor.');return false}});
 Hooks.on('preDeleteItem',(i,opts,u)=>{if(u===game.user.id&&isPrivateStore(i.parent)&&(!game.user.isGM||storagePolicy(i.parent).archived)){ui.notifications.warn('Restore or reconcile this WM-managed storage first.');return false}});

 // Native single template creation and quantity corrections are checked too. Transaction path checks before debit.
 Hooks.on('preCreateItem',(doc,data,opts,userId)=>{
  const a=doc.parent;if(!isPrivateStore(a)||userId!==game.user?.id)return;
  if(!game.user.isGM){ui.notifications.warn('Private storage is WM managed.');return false;}
  if(opts?.cometInventoryTransfer)return;
  try{assertStorageChange(a,inventoryWeightForItem(doc,Number(doc.system?.quantity??1)))}catch(err){ui.notifications.warn(err.message);return false;}
 });
 Hooks.on('preUpdateItem',(doc,changes,opts,userId)=>{
  const a=doc.parent;if(!isPrivateStore(a)||userId!==game.user?.id||opts?.cometInventoryTransfer)return;
  if(!game.user.isGM)return false;
  const s={...(doc.system?.toObject?.()??doc.system),...(changes.system??{})};
  for(const k of ['quantity','weight'])if(Object.hasOwn(changes,'system.'+k))s[k]=changes['system.'+k];
  const before=inventoryWeightForItem(doc,Number(doc.system?.quantity??1)),after=inventoryWeightForItem({name:doc.name,type:doc.type,system:s},Number(s.quantity??1));
  try{assertStorageChange(a,after-before)}catch(err){ui.notifications.warn(err.message);return false;}
 });
 // Native direct currency edits use the same capacity and archival policy; transactional changes are preflighted together.
 Hooks.on('preUpdateActor',(doc,changes,opts,userId)=>{
  if(!isPrivateStore(doc)||userId!==game.user?.id||opts?.cometInventoryTransfer)return;
  const old=doc.system?.resources??{},next=changes.system?.resources??{};let delta=0,touched=false;
  for(const k of ['tc','plumes','nibs']){
   const value=changes['system.resources.currency.'+k]??next.currency?.[k]??(k==='tc'?(changes['system.resources.tc']??next.tc):undefined);
   if(value===undefined)continue;touched=true;const n=Number(value);
   if(!Number.isSafeInteger(n)||n<0){ui.notifications.warn('Use whole nonnegative physical currency.');return false;}
   delta+=currencyWeightForAmount(k,n-Number(old.currency?.[k]??(k==='tc'?old.tc:0)??0));
  }
  if(!touched)return;
  if(!game.user.isGM)return false;
  try{assertStorageChange(doc,delta)}catch(err){ui.notifications.warn(err.message);return false;}
 });
 // Refresh player publications on native WM inventory edits, never during transactional debits or credits.
 const synchronize=(a,opts,userId)=>{
  if(!isPrivateStore(a)||(opts?.cometInventoryTransfer||opts?.cometStorageExplicit)||userId!==game.user?.id||!game.user.isGM||game.users?.activeGM?.id!==game.user.id)return;
  Promise.resolve().then(async()=>{
   if(flag(a,'cometPartyBacking')?.partyId)await (await import('./comet-party-service.mjs')).refreshPartyStore(a);
   if(flag(a,'cometContainerBacking')?.noteUuid)await (await import('./comet-loot-market.mjs')).closeStoredContainer(a);
  }).catch(err=>ui.notifications.warn('Refresh managed storage publication: '+err.message));
 };
 for(const h of ['createItem','deleteItem'])Hooks.on(h,(doc,opts,userId)=>synchronize(doc.parent,opts,userId));
 Hooks.on('updateItem',(doc,change,opts,userId)=>synchronize(doc.parent,opts,userId));
 Hooks.on('updateActor',(doc,change,opts,userId)=>{
  const keys=Object.keys(change),partyPolicyChanged=flag(doc,'cometPartyBacking')&&(change.flags?.crichtonis?.cometStoragePolicy||keys.some(k=>k.startsWith('flags.crichtonis.cometStoragePolicy')));
  if(change.system?.resources||keys.some(k=>k.startsWith('system.resources.'))||partyPolicyChanged)synchronize(doc,opts,userId);
 });

}
