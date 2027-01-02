import {inventoryUnitWeight} from './movement-service.mjs';
import {actorKey,resolveActor} from './comet-token-instances.mjs';
import {itemDenied,serialFor,activeWM,stockSerial,unresolvedStock,canOwn} from './comet-integrity.mjs';
import { showCricDialog, confirmCricDialog } from '../utils/dialog-v14.mjs';
import { CometRoundService } from './comet-round-service.mjs';

// D38a: family capacities are provisional. Do not infer a specific weapon's family without confirmation.
export const AMMO_FAMILIES=Object.freeze({
 bow:{label:'Ordinary bow',capacity:1,ready:true}, crossbow:{label:'Crossbow / single projectile',capacity:1},
 sling:{label:'Sling / improvised launcher',capacity:1,ready:true}, revolver:{label:'Revolver-like sidearm',capacity:6},
 sidearm:{label:'Magazine-fed sidearm',capacity:8}, compact:{label:'Compact longarm',capacity:10},
 rifle:{label:'General rifle',capacity:5}, scatter:{label:'Scatter weapon',capacity:2}, cell:{label:'Cell-fed technology',capacity:1}
});
const active=i=>!itemDenied(i);
const e=s=>foundry.utils.escapeHTML(String(s??''));
export const canManage=canOwn;
export function ammoProfile(item){
 const state=item?.getFlag?.('crichtonis','ammoProfile')??item?.flags?.crichtonis?.ammoProfile;
 return state?.confirmed===true&&AMMO_FAMILIES[state.family]&&Number.isInteger(state.capacity)&&state.capacity>0?state:null;
}
export function ammoReady(item){return Math.max(0,Number(item?.getFlag?.('crichtonis','readyAmmo')??item?.flags?.crichtonis?.readyAmmo??0)||0)}
export const equipmentRows=actor=>Array.from(actor.items??[]).filter(i=>['weapon','armor','gear','ammo','gem','consumable','tool','mount','vehicle','mountModule','augmentation','synapsearm','spellbrand','printPlate','container','trinket'].includes(i.type)).map(i=>({
 id:i.id,name:i.name,type:i.type,hp:i.system?.itemHealth??'—',max:i.getFlag?.('crichtonis','maxItemHealth')??i.system?.maxItemHealth??'WM',quality:i.system?.quality||'—',quantity:i.system?.quantity??1,
 ammunition:!!i.system?.consumesAmmo,ammoFamily:ammoProfile(i)?.family??'WM confirmation',ready:ammoReady(i),capacity:ammoProfile(i)?.capacity??'—',
 linked:actor.getLinkedAmmoForWeapon?.(i)?.name??'Not linked',spare:actor.getLinkedAmmoForWeapon?.(i)?.system?.quantity??0,
 gems:(i.system?.embeddedGems??[]).map(id=>actor.items.get(id)?.name??'Missing reference').join(', '),maintenance:(i.getFlag?.('crichtonis','maintenanceLog')??[]).at(-1)?.note??''
}));
import {formValues, readForm} from './comet-form-service.mjs';
export {formValues, readForm} from './comet-form-service.mjs';
export class CometEquipmentService {
 static async configureAmmo(actor,item){
  if(!game.user?.isGM||!active(item)||item.type!=='weapon'||!item.system?.consumesAmmo)return ui.notifications.warn('WM must confirm the weapon ammunition profile.');
  const old=ammoProfile(item);
  const v=await readForm('Confirm ammunition profile', '<form><p>D38a provisional families. Confirm compatible ammunition and an item-specific capacity. Loaded ammunition stays separate from spares.</p><label>Family<select name="family">'+Object.entries(AMMO_FAMILIES).map(([k,p])=>'<option value="'+k+'" '+(old?.family===k?'selected':'')+'>'+e(p.label)+' — '+p.capacity+'</option>').join('')+'</select></label><label>Capacity override (blank = family)<input name="capacity" type="number" min="1" placeholder="Family value"></label><label>Compatible spare ammunition<select name="ammo"><option value="">Select…</option>'+actor.getAmmoItems().filter(active).map(a=>'<option value="'+e(a.id)+'" '+(item.system?.linkedAmmoItemId===a.id?'selected':'')+'>'+e(a.name)+'</option>').join('')+'</select></label><label>Source / WM confirmation<input name="source" value="D38a — provisional"></label></form>',['family','capacity','ammo','source']);
  if(!v)return;
  const family=AMMO_FAMILIES[v.family], capacity=v.capacity===''?family?.capacity:Number(v.capacity), ammo=actor.items.get(v.ammo);
  if(!family||!Number.isInteger(capacity)||capacity<=0||ammo?.type!=='ammo'||!active(ammo)||!v.source.trim())return ui.notifications.warn('Choose a valid family, capacity, source and ammunition item.');
  if(ammoReady(item)>0)return ui.notifications.warn('Unload or expend current ready ammunition before changing its profile.');
  await item.update({'system.linkedAmmoItemId':ammo.id,'system.ammoKind':ammo.system?.ammoKind||''});
  await item.setFlag('crichtonis','ammoProfile',{family:v.family,capacity,confirmed:true,source:v.source,by:game.user.id});
 }
 static async reload(actor,item){
  if(!canManage(actor)||!active(item))return;
  const p=ammoProfile(item),ammo=actor.getLinkedAmmoForWeapon(item);
  if(!p||!active(ammo))return ui.notifications.warn('WM must confirm a compatible ammunition profile first.');
  if(AMMO_FAMILIES[p.family].ready)return ui.notifications.info('Ordinary bow/sling readiness occurs with the attack when ammunition is accessible.');
  const amount=Math.min(p.capacity-ammoReady(item),Number(ammo.system.quantity||0));
  if(amount<=0)return ui.notifications.warn('No space or no compatible spare ammunition.');
  if(!await confirmCricDialog({title:'Reload — main action',content:'<p>Load '+amount+' '+e(ammo.name)+' into '+e(item.name)+'? In an encounter this uses the main action.</p>'}))return;
  const r=await equipmentOperation(actor,item,'reload',amount);if(!r.ok)ui.notifications.warn(r.message);return r;
 }
 static async unload(actor,item){
  if(!canManage(actor))return;
  const ammo=actor.getLinkedAmmoForWeapon(item),n=ammoReady(item);
  if(!ammo||!n)return;
  if(!await confirmCricDialog({title:'Unload',content:'<p>Return '+n+' ready units to matching spare ammunition? WM confirms handling is feasible.</p>'}))return;
  if(!game.user.isGM)return ui.notifications.warn('WasteMaster confirms unloading.');
  const r=await equipmentOperation(actor,item,'unload',n);if(!r.ok)ui.notifications.warn(r.message);return r;
 }
 static async maintenance(actor,item){
  if(!canManage(actor))return;
  const v=await readForm('Equipment maintenance: '+item.name,'<form><p>Record actual repair, damage, replacement or servicing. HP and maximum are independent. Active WM records actual maintenance and mechanical changes. Player owners can review and request a correction from the WM.</p><label>Note<textarea name="note" required></textarea></label>'+(game.user.isGM?'<label>Current HP<input name="hp" type="number" min="0" value="'+Number(item.system?.itemHealth||0)+'"></label><label>Documented maximum HP<input name="max" type="number" min="0" value="'+e(item.getFlag?.('crichtonis','maxItemHealth')??item.system?.maxItemHealth??'')+'"></label>':'')+'</form>',['note','hp','max']);
  if(!v?.note.trim())return;
  if(!activeWM())return ui.notifications.warn('The active WasteMaster records actual maintenance; send them the notes for approval.');
  return stockSerial(async()=>{
   item=actor.items.get(item.id);if(!active(item)||unresolvedStock(actor))return ui.notifications.warn('Missing/ineligible item or unresolved stock receipt.');
   const prior=item.getFlag('crichtonis','maintenanceLog')??[],hp0=Number(item.system?.itemHealth??0),max0=item.getFlag('crichtonis','maxItemHealth')??item.system?.maxItemHealth??null;
   const max=v.max===''?null:Number(v.max),hp=Number(v.hp);
   if(max!==null&&(!Number.isSafeInteger(max)||!Number.isSafeInteger(hp)||max<0||hp<0||hp>max))return ui.notifications.warn('Current and maximum HP must be valid.');
   const id=foundry.utils.randomID(),r={id,kind:'maintenance',actor:actorKey(actor),item:item.id,before:{hp:hp0,max:max0},state:'prepared',note:v.note,at:Date.now()};
   const save=()=>actor.setFlag('crichtonis','cometEquipmentReceipts',{...priorReceipts(actor),[id]:{...r}});
   await save();try{
    if(max!==null){await item.update({'system.itemHealth':hp,'flags.crichtonis.maxItemHealth':max});if(Number(item.system.itemHealth)!==hp||Number(item.getFlag('crichtonis','maxItemHealth'))!==max)throw Error('HP correction did not persist.');}
    await item.setFlag('crichtonis','maintenanceLog',[...prior,{note:v.note,who:game.user.id,at:Date.now(),receipt:id}]);
    r.state='committed';r.after={hp:Number(item.system.itemHealth),max:item.getFlag('crichtonis','maxItemHealth')??max0};await save();return r;
   }catch(err){r.state='needs-reconciliation';r.error=String(err.message??err);await save();throw err;}
  });
 }
 static async consume(actor,item,ammo,shots){
  const p=ammoProfile(item);if(!p)return {ok:false,message:'WM must confirm an ammunition profile in Equipment Management.'};
  if(AMMO_FAMILIES[p.family].ready&&!await confirmCricDialog({title:'Ready ammunition',content:'<p>Confirm '+e(ammo.name)+' is immediately accessible for this attack. If not, WM determines readiness.</p>'}))return {ok:false,message:'Readiness canceled.'};
  const r=await equipmentOperation(actor,item,'consume',shots);return {...r,ammo,spent:r.ok?shots:0};
 }
}
const priorReceipts=a=>a.getFlag('crichtonis','cometEquipmentReceipts')??{};
const inFlight=new Set();
/** Single authority, exact source/quantity check, persistent prepared/committed/recovery receipts. */
export async function applyEquipmentOperation(actor,item,kind,n,id=foundry.utils.randomID()){
 if(!activeWM())throw Error('Active WasteMaster required.');
 return stockSerial(async()=>{
  item=actor.items?.get?.(item?.id);
  if(!item||unresolvedStock(actor))return {ok:false,message:'Source disappeared or an incomplete stock receipt requires reconciliation.'};
  if(['ration','water'].includes(kind)){
   if(n!==1||!active(item)||!actor.getConsumableItems?.(kind)?.some(i=>i.id===item.id))return {ok:false,message:'Actual eligible ration/water item required.'};
   const before=Number(item.system.quantity);
   if(!Number.isSafeInteger(before)||before<1||priorReceipts(actor)[id])return {ok:false,message:'No available unit or duplicate request.'};
   const field=kind==='ration'?'daysWithoutFood':'daysWithoutWater',r={id,kind,actor:actorKey(actor),item:item.id,before:{quantity:before,days:actor.system.survival?.[field]},state:'prepared',at:Date.now()};
   const save=()=>actor.setFlag('crichtonis','cometEquipmentReceipts',{...priorReceipts(actor),[id]:{...r}});
   await save();try{await item.update({'system.quantity':before-1});await actor.update({['system.survival.'+field]:0});await actor.syncConsumableResources?.();if(Number(item.system.quantity)!==before-1||Number(actor.system.survival?.[field])!==0)throw Error('Consumption did not persist.');r.state='committed';r.after={quantity:before-1,days:0};await save();return {ok:true,receipt:id};}catch(err){r.state='needs-reconciliation';r.error=String(err.message??err);await save();return {ok:false,message:r.error+' — reconcile before retrying.'};}
  }
  if(kind==='consumable'){
   if(item.type!=='consumable'||!active(item)||n!==1)return {ok:false,message:'This consumable is not eligible.'};
   const before=Number(item.system?.consumableData?.uses??item.system?.quantity??0);
   if(!Number.isSafeInteger(before)||before<=0||priorReceipts(actor)[id]||Object.values(priorReceipts(actor)).some(r=>['prepared','needs-reconciliation'].includes(r.state)))return {ok:false,message:'No remaining uses, or equipment receipt requires reconciliation.'};
   const r={id,kind,actor:actorKey(actor),item:item.id,before:{uses:before},state:'prepared',at:Date.now()};
   const save=()=>actor.setFlag('crichtonis','cometEquipmentReceipts',{...priorReceipts(actor),[id]:{...r}});
   await save();
   try{const result=await item.useConsumable({actor,authority:true});if(result?.uses!==before-1||Number(item.system?.consumableData?.uses??item.system?.quantity)!==before-1)throw Error('Consumable use did not persist as expected.');r.state='committed';r.after={uses:result.uses};await save();return {ok:true,uses:result.uses,receipt:id};}
   catch(err){r.state='needs-reconciliation';r.error=String(err.message??err);await save();return {ok:false,message:r.error+' — inspect receipt before retry.'};}
  }
  if(!['reload','unload','consume'].includes(kind)||!Number.isSafeInteger(n)||n<=0||!active(item))return {ok:false,message:'Invalid ammunition request.'};
  const p=ammoProfile(item),ammo=actor.getLinkedAmmoForWeapon(item),ready=ammoReady(item),qty=Number(ammo?.system?.quantity??0);
  if(!p||!active(ammo)||!Number.isSafeInteger(qty)||qty<0)return {ok:false,message:'Compatible approved ammunition no longer available.'};
  if(priorReceipts(actor)[id]||Object.values(priorReceipts(actor)).some(r=>['prepared','needs-reconciliation'].includes(r.state)))return {ok:false,message:'Equipment operation already recorded or incomplete; WM reconcile first.'};
  const immediate=AMMO_FAMILIES[p.family].ready;
  if(kind==='reload'&&(immediate||n>qty||n>p.capacity-ready)||kind==='unload'&&n!==ready||kind==='consume'&&(n!==Math.max(1,Number(item.system?.shotsPerUse||1))||(immediate?n>qty:n>ready)))return {ok:false,message:'Expected ammunition state changed; re-open the action.'};
  const r={id,kind,actor:actorKey(actor),item:item.id,ammo:ammo.id,before:{ready,qty,spent:Number(ammo.system.spent??0)},count:n,at:Date.now(),state:'prepared'};
  const save=()=>actor.setFlag('crichtonis','cometEquipmentReceipts',{...priorReceipts(actor),[id]:{...r}});
  await save();
  try{
   if(['reload','consume'].includes(kind)&&!await CometRoundService.commitMain(actor,(kind==='reload'?'Reload: ':'Attack: ')+item.name)){r.state='declined';await save();return {ok:false,message:'Main action unavailable.'};}
   const nextReady=kind==='reload'?ready+n:kind==='unload'?0:immediate?ready:ready-n;
   const nextQty=kind==='reload'?qty-n:kind==='unload'?qty+n:immediate?qty-n:qty;
   const nextSpent=r.before.spent+(kind==='consume'&&(item.system?.recoverableAmmo??ammo.system?.recoverable??false)?n:0);
   await ammo.update({'system.quantity':nextQty,'system.spent':nextSpent});
   await item.update({'flags.crichtonis.readyAmmo':nextReady,'flags.crichtonis.readyAmmoUnitWeight':inventoryUnitWeight(ammo)});
   if(Number(ammo.system.quantity)!==nextQty||ammoReady(item)!==nextReady||Number(ammo.system.spent??0)!==nextSpent)throw Error('Ammunition state did not persist as expected.');
   r.state='committed';r.after={ready:nextReady,qty:nextQty,spent:nextSpent};await save();return {ok:true,message:kind+' '+n+' '+ammo.name,receipt:id,actionCommitted:['reload','consume'].includes(kind)};
  }catch(err){r.state='needs-reconciliation';r.error=String(err.message??err);await save();return {ok:false,message:r.error+' — inspect equipment receipt before retry.'};}
 });
}
export async function consumeConsumable(actor,item){
 if(!canManage(actor)||!active(item))return null;
 if(!await confirmCricDialog({title:'Use consumable',content:'<p>Use one approved use of '+e(item.name)+'?</p>'}))return null;
 const r=await equipmentOperation(actor,item,'consumable',1);if(!r.ok){ui.notifications.warn(r.message);return null;}return r;
}
export async function consumeSurvival(actor,kind){
 if(!canOwn(actor)||!['ration','water'].includes(kind))return;
 const items=actor.getConsumableItems(kind).filter(i=>active(i)&&Number(i.system.quantity)>0);
 if(!items.length)return ui.notifications.warn('No eligible '+kind+' remaining.');
 const v=await readForm('Consume '+kind,'<form><label>Actual stock<select name="item">'+items.map(i=>'<option value="'+e(i.id)+'">'+e(i.name)+' × '+e(i.system.quantity)+'</option>').join('')+'</select></label></form>',['item'],'Consume one');
 const item=items.find(i=>i.id===v?.item);if(!item)return;
 const r=await equipmentOperation(actor,item,kind,1);if(!r.ok)ui.notifications.warn(r.message);return r;
}
async function equipmentOperation(actor,item,kind,n){
 if(activeWM())return applyEquipmentOperation(actor,item,kind,n);
 const gm=game.users?.activeGM;if(!gm)return {ok:false,message:'An active WasteMaster is required.'};
 const id=foundry.utils.randomID();
 return new Promise(resolve=>{
  let hook,timer;const done=r=>{clearTimeout(timer);Hooks.off('createChatMessage',hook);resolve(r)};
  hook=Hooks.on('createChatMessage',msg=>{const r=msg.flags?.crichtonis?.cometEquipmentResponse;if(r?.id===id&&msg.author?.id===gm.id)done(r)});
  timer=setTimeout(()=>done({ok:false,message:'Request timed out; ask WM to inspect receipt before retrying.'}),20000);
  ChatMessage.create({whisper:[gm.id,game.user.id],content:'<p>Confirmed equipment operation.</p>',flags:{crichtonis:{cometEquipmentRequest:{id,actor:actorKey(actor),item:item.id,kind,n,round:CometRoundService.key()}}}}).catch(err=>done({ok:false,message:String(err.message??err)}));
 });
}
export function registerEquipmentAuthority(){
 Hooks.on('createChatMessage',async msg=>{
  const req=msg.flags?.crichtonis?.cometEquipmentRequest;if(!activeWM()||!req||inFlight.has(msg.id))return;
  inFlight.add(msg.id);const user=msg.author??game.users.get(msg._source?.author);let r={ok:false,message:'Source, access or round changed.'};
  try{const a=await resolveActor(req.actor),item=a?.items?.get(req.item);
   if(a&&item&&user&&typeof req.id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(req.id)&&a.testUserPermission(user,'OWNER')&&req.round===CometRoundService.key()&&['reload','consume','consumable','ration','water'].includes(req.kind))r=await applyEquipmentOperation(a,item,req.kind,req.n,user.id+'-'+req.id);
  }catch(err){r.message=String(err.message??err);}
  await ChatMessage.create({whisper:[user?.id??game.user.id,game.user.id],content:'<p>Equipment operation '+(r.ok?'committed':'declined')+'.</p>',flags:{crichtonis:{cometEquipmentResponse:{...r,id:req.id}}}});
 });
}
export async function reconcileEquipment(actor,id,note){
 if(!activeWM()||!String(note??'').trim())throw Error('WM inspection and correction note required.');
 return stockSerial(async()=>{const old=priorReceipts(actor),r=old[id];if(!r||!['prepared','needs-reconciliation'].includes(r.state))throw Error('Receipt is not awaiting reconciliation.');await actor.setFlag('crichtonis','cometEquipmentReceipts',{...old,[id]:{...r,state:'wm-reconciled',note,by:game.user.id}})});
}
