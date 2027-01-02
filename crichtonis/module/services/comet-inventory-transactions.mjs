import {itemDenied,activeWM,stockSerial,unresolvedStock} from './comet-integrity.mjs';
import {parentContainer} from './comet-container-graph.mjs';
import {isPrivateStore,assertStorageChange} from './comet-storage-policy.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
import {actorKey,sameActor} from './comet-token-instances.mjs';
import {CrichtonisMovementService,inventoryWeightForItem,currencyWeightForAmount} from './movement-service.mjs';
const physical=new Set(['weapon','armor','gear','ammo','gem','consumable','tool','mountModule','spellbrand','printPlate','container','trinket','material','armorMod','synapsearm']);
export const CURRENCIES=Object.freeze(['tc','plumes','nibs']);
export const amountOf=(i)=>Number(i?.system?.quantity??1);
export const balance=(a,k)=>Number(a.system?.resources?.currency?.[k]??(k==='tc'?a.system?.resources?.tc:0)??0);
export const whole=n=>Number.isSafeInteger(n)&&n>=0;
export function transferable(i,actor=i?.actor){
 if(!i||i.flags?.crichtonis?.cometNonTransferableAttack||i.flags?.crichtonis?.cometAttackClassification?.role==='innate'||i.flags?.crichtonis?.cometAttackClassification?.role==='integrated'||!physical.has(i.type)||itemDenied(i)||i.system?.referenceOnly||i.system?.economy?.stockRole==='service'||!whole(amountOf(i))||amountOf(i)<=0)return false;
 const s=i.system??{},f=i.flags?.crichtonis??{};
 if(s.installed||s.installedIn||s.containerId||s.embeddedGems?.length||s.installedUpgrades?.length||s.installedModules?.length||s.synapsearm?.bondedActorId||f.cometLightBurn?.tokenUuid||f.controlledActorUuid||f.toilerShard||f.gemGranted||f.progressionLinkedItem||Number(f.readyAmmo??0)>0)return false;
 // Refuse to orphan other items or inventory contents. A normal carried weapon with a spare link can be detached first.
 return !Array.from(actor?.items??[]).some(x=>x.id!==i.id&&(parentContainer(actor,x)?.id===i.id||x.system?.linkedAmmoItemId===i.id||x.system?.embeddedGems?.includes(i.id)||x.system?.installedUpgrades?.some(r=>r.ownedItemId===i.id||String(r.ownedItemUuid??'').split('.').pop()===i.id)));
}
export function inventoryManifest(actor){
 return Array.from(actor.items??[]).filter(i=>transferable(i,actor)).map(i=>({id:i.id,name:i.name,type:i.type,quality:i.system?.quality??'',hp:i.system?.itemHealth??null,qty:amountOf(i),unitTC:explicitValue(i)}));
}
export function explicitValue(i){
 const val=i.system?.economy?.valueTC??i.system?.value;
 if(val==null||String(val).trim()==='')return '';
 const s=String(val).trim().replace(/\s*TC$/i,'');
 return /^\d+(?:\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?s:'';
}
function decimal(s){s=String(s).trim();if(!/^\d+(?:\.\d{1,8})?$/.test(s)||s.length>21)throw Error('Enter a nonnegative explicit decimal value (up to eight fractional places).');const [a,b='']=s.split('.');return [BigInt(a+b),b.length]}
export function multiplyDecimal(...values){
 let n=1n,places=0;for(const v of values){const [x,p]=decimal(v);n*=x;places+=p}
 const raw=n.toString().padStart(places+1,'0');if(!places)return raw;
 return (raw.slice(0,-places)+'.'+raw.slice(-places)).replace(/0+$/,'').replace(/\.$/,'');
}
export function exactQuote(item,vendor,direction,qty){
 const value=explicitValue(item);if(value==='')return null;
 const modifier=vendor.system?.vendor?.[direction==='buy'?'buyModifier':'sellModifier']??1;
 return multiplyDecimal(value,modifier,qty);
}
export function projectLoad(actor,{item=null,qty=0,currency=null,coins=0}={}){
 const m=CrichtonisMovementService.calculate(actor);
 const delta=(item&&qty?inventoryWeightForItem(item,qty):0)+(currency?currencyWeightForAmount(currency,coins):0);
 const carried=Math.max(0,m.carriedWeight+delta),capacity=m.capacity,ratio=capacity>0?carried/capacity:carried>0?Infinity:0;
 return {carried,capacity,ratio,label:ratio<=1?'Within capacity':ratio<=1.25?'−5 ft/round':ratio<=1.5?'−10 ft/round':ratio<=2?'−20 ft/round':'WM determines possible movement'};
}
function transferData(item,qty,receipt){
 const d=structuredClone(item.toObject());delete d._id;delete d._stats;delete d.sort;
 d.system={...d.system,quantity:qty,equipped:false,installed:false,inventoryState:'carried',containerId:'',container:'',installedIn:'',linkedAmmoItemId:'',fromKit:false,fromOrigin:false};
 d.flags={...d.flags,crichtonis:{...d.flags?.crichtonis,cometTransferReceipt:receipt,cometTransferSource:item.uuid}};
 for(const k of ['lootSuggestion','creationGrant','fromKit','resolvedChoice','structuredGrant','stockRole','progressionSourceItemId'])delete d.flags.crichtonis[k];
 // Vendor stock status must not turn the purchased inventory into a service or another stock record.
 if(d.system.economy)d.system.economy={...d.system.economy,stockRole:'goods'};
 return d;
}
export function requireWM(){if(!activeWM())throw Error('The designated active WasteMaster must approve inventory transactions.')}
const receiptKey='cometInventoryReceipts';
const serial=stockSerial;
function checkAmount(n){if(!whole(n)||n<=0)throw Error('Enter a positive whole physical quantity.');return n}
function pendingRecord(r){return ['prepared','source-debited','settlement-debited','destination-credited','needs-reconciliation'].includes(r.state)}
async function save(j,r){await j.setFlag('crichtonis',receiptKey,{...(j.getFlag('crichtonis',receiptKey)??{}),[r.id]:r})}
async function changeCurrency(actor,k,value){if(!whole(value))throw Error('Invalid physical currency balance.');const d={['system.resources.currency.'+k]:value};if(k==='tc')d['system.resources.tc']=value;await actor.update(d,{cometInventoryTransfer:true});if(balance(actor,k)!==value)throw Error('Currency did not persist as expected.')}
export async function executeTransfer({source,destination,itemId=null,currency=null,qty,requestId,reason,settlement=null,acceptOverload=false,validate=null,after=null,preserveContainerPublication=false}){
 requireWM();
 return serial(async()=>{
  requireWM();checkAmount(qty);
  if(!source||!destination||sameActor(source,destination)||!String(requestId??'').trim()||!String(reason??'').trim())throw Error('Valid distinct source, destination, request and WM reason required.');
  const journal=await CometCampaignService.campaignJournal(),records=journal.getFlag('crichtonis',receiptKey)??{};
  if(records[requestId])throw Error('This transaction already has a receipt; never replay it.');
  const sk=actorKey(source),dk=actorKey(destination);
  if(unresolvedStock(source)||unresolvedStock(destination))throw Error('An incomplete equipment or daily stock receipt requires WM reconciliation.');
  if(Object.values(records).some(r=>pendingRecord(r)&&[r.source,r.destination].some(k=>k===sk||k===dk)))throw Error('An incomplete inventory transaction affects one of these actors. Review the recovery queue first.');
  if(validate&&!await validate())throw Error('Source or published entitlement changed; open a new request.');
  const i=itemId?source.items?.get(itemId):null;
  if(itemId&&(!transferable(i,source)||amountOf(i)<qty))throw Error('Stock unavailable or has dependent/installed equipment; WM must detach dependencies before transfer.');
  if(!itemId&&(!CURRENCIES.includes(currency)||!whole(balance(source,currency))||balance(source,currency)<qty))throw Error('Named currency quantity unavailable.');
  if(itemId&&currency)throw Error('Choose item or currency, not both.');
  const beforeItem=i?structuredClone(i.toObject()):null;
  const r={id:requestId,source:sk,destination:dk,itemId:i?.id??null,itemName:i?.name??currency,quantity:qty,sourceQuantity:i?amountOf(i):balance(source,currency),currency,reason,settlement,at:Date.now(),by:game.user.id,state:'prepared',beforeItem};
  if(settlement){
   if(!i)throw Error('Settlement is only for a physical item trade.');
   const k=settlement.currency,n=Number(settlement.amount);
   if(!whole(n)||n>0&&!CURRENCIES.includes(k)||!String(settlement.note??'').trim()||!String(settlement.quote??'').trim())throw Error('Explicit locked quote and physical payment or WM-negotiated credit/barter required.');
   decimal(settlement.quote);
   // Buyer pays the seller, in the reverse direction of the item transfer.
   if(n>0&&(!whole(balance(destination,k))||balance(destination,k)<n||!whole(balance(source,k))||!whole(balance(source,k)+n)))throw Error('Insufficient or invalid currency balance.');
   r.paymentBefore=n>0?{payer:balance(destination,k),payee:balance(source,k)}:null;
  }
  const itemWeight=i?inventoryWeightForItem(i,qty):0,paymentWeight=settlement?.amount?currencyWeightForAmount(settlement.currency,settlement.amount):0,weight=i?itemWeight:currencyWeightForAmount(currency,qty);
  assertStorageChange(source,-weight+paymentWeight);assertStorageChange(destination,weight-paymentWeight);
  if(!isPrivateStore(destination)&&!destination.system?.vendor?.enabled){
   const m=projectLoad(destination,{item:i,qty:i?qty:0,currency:itemId?settlement?.currency:currency,coins:itemId?-(settlement?.amount??0):qty});
   r.projectedLoad=m; // positive overload is permitted only by explicit WM confirmation, not an invented weight cap.
   if(m.ratio>1&&!acceptOverload)throw Error('Receiving actor would exceed capacity; confirm D126a consequence first.');
  }
  if(settlement?.amount>0&&!isPrivateStore(source)&&!source.system?.vendor?.enabled){
   const m=projectLoad(source,{item:i,qty:-qty,currency:settlement.currency,coins:settlement.amount});r.sellerProjectedLoad=m;
   if(m.ratio>1&&!acceptOverload)throw Error('Seller would exceed capacity after payment; confirm D126a consequence first.');
  }
  await save(journal,r);
  try{
   // Debit first. If a later write fails, the recorded snapshot supports manual recovery, not blind replay.
   if(i){const remaining=r.sourceQuantity-qty;if(remaining)await i.update({'system.quantity':remaining},{cometInventoryTransfer:true});else await source.deleteEmbeddedDocuments('Item',[i.id],{cometInventoryTransfer:true});
    if(remaining?amountOf(source.items.get(i.id))!==remaining:!!source.items.get(i.id))throw Error('Source debit did not persist.');
   }else{r.destinationCurrencyBefore=balance(destination,currency);if(!whole(r.destinationCurrencyBefore)||!whole(r.destinationCurrencyBefore+qty))throw Error('Invalid receiving balance.');await changeCurrency(source,currency,r.sourceQuantity-qty);}
   r.state='source-debited';await save(journal,r);
   if(settlement?.amount>0){await changeCurrency(destination,settlement.currency,r.paymentBefore.payer-settlement.amount);r.state='settlement-debited';await save(journal,r);await changeCurrency(source,settlement.currency,r.paymentBefore.payee+settlement.amount);}
   if(i){const [newItem]=await destination.createEmbeddedDocuments('Item',[transferData({toObject:()=>beforeItem,uuid:i.uuid},qty,r.id)],{cometInventoryTransfer:true});if(newItem)r.destinationItem=newItem.id;if(!newItem||amountOf(newItem)!==qty||newItem.system?.quality!==beforeItem.system?.quality||Number(newItem.system?.itemHealth??0)!==Number(beforeItem.system?.itemHealth??0))throw Error('Destination item quantity, quality or health did not persist.');}
   else await changeCurrency(destination,currency,r.destinationCurrencyBefore+qty);
   r.state='destination-credited';await save(journal,r);
   if(after)await after(r);
   for(const a of [source,destination]){
    if(a.getFlag?.('crichtonis','cometPartyBacking')?.partyId)await (await import('./comet-party-service.mjs')).refreshPartyStore(a);
    if(!preserveContainerPublication&&a.getFlag?.('crichtonis','cometContainerBacking')?.noteUuid)await (await import('./comet-loot-market.mjs')).closeStoredContainer(a);
   }
   r.state='committed';await save(journal,r);return r;
  }catch(err){r.state='needs-reconciliation';r.error=String(err.message??err);await save(journal,r);throw err;}
 });
}
export async function reconcileInventoryReceipt(id,note){
 requireWM();if(!String(note??'').trim())throw Error('Provide the actual inspected correction and outcome.');
 return serial(async()=>{const j=await CometCampaignService.campaignJournal(),r=j.getFlag('crichtonis',receiptKey)?.[id];if(!r||!pendingRecord(r))throw Error('Only an incomplete receipt may be reconciled.');r.state='wm-reconciled';r.reconciliation={note,by:game.user.id,at:Date.now()};await save(j,r);return r;});
}
