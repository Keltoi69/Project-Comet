import {storagePolicy,storageWeight,isPrivateStore,assertStorageChange} from './comet-storage-policy.mjs';
import {requireWM,inventoryManifest,executeTransfer,amountOf,balance,whole,CURRENCIES,transferable} from './comet-inventory-transactions.mjs';
import {inventoryWeightForItem,currencyWeightForAmount} from './movement-service.mjs';
import {actorKey,sameActor} from './comet-token-instances.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??''));
export function actualRows(a){return [...inventoryManifest(a).map(r=>({...r,kind:'item'})),...CURRENCIES.flatMap(k=>whole(balance(a,k))&&balance(a,k)>0?[{kind:'currency',id:k,name:k.toUpperCase(),qty:balance(a,k),quality:''}]:[])];}
export function bulkPlan(source,destination,rows){
 if(!source||!destination||sameActor(source,destination)||!Array.isArray(rows)||!rows.length)throw Error('Select distinct inventories and actual quantities.');
 const seen=new Set();let weight=0;
 for(const r of rows){const k=r.kind+':'+r.id;if(seen.has(k)||!whole(r.qty)||r.qty<=0)throw Error('Choose each row once with positive whole quantity.');seen.add(k);
  if(r.kind==='item'){const i=source.items.get(r.id);if(!transferable(i,source)||amountOf(i)<r.qty)throw Error('Item stock changed or has dependencies.');weight+=inventoryWeightForItem(i,r.qty);}
  else if(r.kind==='currency'&&CURRENCIES.includes(r.id)&&whole(balance(source,r.id))&&balance(source,r.id)>=r.qty)weight+=currencyWeightForAmount(r.id,r.qty);
  else throw Error('Named physical currency unavailable.');
 }
 assertStorageChange(source,-weight);assertStorageChange(destination,weight);
 return {weight,rows:rows.map(r=>({...r}))};
}
export async function bulkTransfer(source,destination,rows,{reason,acceptOverload=false,validate=null,after=null,batchId=null}={}){
 requireWM();if(!reason?.trim())throw Error('Record a WM reason.');
 const plan=bulkPlan(source,destination,rows),batch=batchId??foundry.utils.randomID(),receipts=[];
 // Each row is an independently receipted move; stop on first error. Never replay complete rows.
 for(const [n,r] of plan.rows.entries()){
  try{const receipt=await executeTransfer({source,destination,itemId:r.kind==='item'?r.id:null,currency:r.kind==='currency'?r.id:null,qty:r.qty,reason,acceptOverload,requestId:batch+'-'+n,validate:validate?()=>validate(r):null,after:after?x=>after(r,x):null});receipts.push(receipt);}
  catch(err){throw Error('Batch '+batch+': '+receipts.length+' of '+plan.rows.length+' committed; stopped. '+err.message+' Review receipts before proceeding.');}
 }
 return {batch,receipts};
}
export async function bulkTransferDialog(source,destination,{reasonPrefix='WM inventory move',validate=null,after=null}={}){
 requireWM();const rows=actualRows(source);if(!rows.length)return ui.notifications.info('No transferable physical inventory.');
 const fields=rows.map((r,i)=>'q'+i);
 const v=await readForm('Move inventory — '+source.name+' → '+destination.name,'<form><p>Enter quantities to move; zero leaves stock in place. Existing health and quality are preserved. Each row receives its own receipt. A partial batch stops for review.</p><div style="max-height:50vh;overflow:auto">'+rows.map((r,i)=>'<label>'+e(r.name)+' · '+e(r.quality)+' · '+r.qty+' available<input name="q'+i+'" type="number" min="0" max="'+r.qty+'" step="1" value="0"></label>').join('')+'</div><label>Reason<textarea name="reason"></textarea></label><label><input name="overload" type="checkbox"> Confirm character overload if applicable; fixed storage capacity remains enforced</label></form>',[...fields,'reason','overload']);
 if(!v||!v.reason.trim())return;
 const selected=rows.flatMap((r,i)=>Number(v['q'+i])===0?[]:[{kind:r.kind,id:r.id,qty:Number(v['q'+i])}]);if(!selected.length)return;
 const plan=bulkPlan(source,destination,selected);
 if(!await confirmCricDialog({title:'Confirm physical transfer',content:'<p>'+selected.length+' rows, '+plan.weight.toFixed(2)+' lb of inventory. Move from '+e(source.name)+' to '+e(destination.name)+'?</p>'}))return;
 const r=await bulkTransfer(source,destination,selected,{reason:reasonPrefix+' — '+v.reason,acceptOverload:v.overload,validate,after});ui.notifications.info(r.receipts.length+' transfer rows completed.');return r;
}
export function storageSummary(a){const p=storagePolicy(a);return {weight:storageWeight(a),capacity:p.capacity,locked:p.locked,archived:p.archived};}
export function eligibleWorldInventories(exclude=null){
 return Array.from(game.actors??[]).filter(a=>!sameActor(a,exclude)&&(!isPrivateStore(a)||!storagePolicy(a).archived)&&['character','npc','vehicle','companion'].includes(a.type));
}
