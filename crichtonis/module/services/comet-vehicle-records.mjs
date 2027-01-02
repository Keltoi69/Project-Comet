// Vehicle sheet bookkeeping, not a new encounter or damage engine.
import {CRIC_DAMAGE_TYPES} from '../data/mechanics-taxonomy.mjs';
import {canManage} from './comet-equipment-service.mjs';
import {readForm} from './comet-form-service.mjs';
import {actorKey} from './comet-token-instances.mjs';
import {requireWM} from './comet-inventory-transactions.mjs';
const c=x=>Array.from(x??[]),e=x=>foundry.utils.escapeHTML(String(x??'')),flag=(a,k)=>a.getFlag?.('crichtonis',k)??a.flags?.crichtonis?.[k],id=()=>foundry.utils.randomID();
const sel=(k,rows)=>'<select name="'+k+'">'+rows.map(([v,n])=>'<option value="'+e(v)+'">'+e(n)+'</option>').join('')+'</select>';
export const VEHICLE_LANES=Object.freeze({head:'Controls / sensors',leftArm:'Left frame / mounting point',rightArm:'Right frame / mounting point',torso:'Hull / frame',leftLeg:'Left propulsion / track',rightLeg:'Right propulsion / track',handsFeet:'Cargo frame / couplings'});
const extraKey='cometVehicleExtraComponents',damageKey='cometVehicleDamageHistory';
export function crewRows(actor){return c(actor.system?.physical?.passengers).map((r,i)=>({...r,id:r.id??'legacy-'+i,name:r.name??r.actorName??r.label??'Unspecified passenger',role:r.role??'Passenger',position:r.position??'',actorUuid:r.actorUuid??'',weight:r.weight===undefined||r.weight===''||r.weight===null?null:Number(r.weight),notes:r.notes??''}));}
export function crewWeight(rows){const known=rows.every(r=>r.weight!==null&&r.weight!==''&&Number.isFinite(Number(r.weight))&&Number(r.weight)>=0);return {known,weight:rows.reduce((n,r)=>n+(r.weight!==null&&Number.isFinite(Number(r.weight))&&Number(r.weight)>=0?Number(r.weight):0),0)};}
export function validateCrew(rows){
 const ids=new Set(),links=new Set();
 for(const r of rows){if(!r.id||ids.has(r.id)||!String(r.name??'').trim()||!String(r.role??'').trim()||(!String(r.position??'').trim()&&!r.id.startsWith('legacy-')))throw Error('Each occupant needs a unique record, name, role and position.');ids.add(r.id);
  if(r.actorUuid){if(links.has(r.actorUuid))throw Error('The same linked occupant cannot occupy two positions.');links.add(r.actorUuid);}
  if(r.weight!==null&&(!Number.isFinite(Number(r.weight))||Number(r.weight)<0))throw Error('Use nonnegative occupant weight or leave it unconfirmed.');
 }
 return rows;
}
async function crewSave(actor,rows){validateCrew(rows);const w=crewWeight(rows),prev=flag(actor,'transportLedger')??{};
 await actor.update({'system.physical.passengers':rows,'system.physical.carriedPassengerWeight':w.weight,'flags.crichtonis.cometVehicleCrewManaged':true,'flags.crichtonis.transportLedger':{...prev,occupants:rows.map(r=>r.name+' ('+r.role+' — '+r.position+')').join('; '),occupantWeight:w.weight,occupantWeightUnknown:!w.known}});
}
export async function manageVehicleCrew(actor){
 if(actor?.type!=='vehicle'||!canManage(actor))return;
 const rows=crewRows(actor);
 const v=await readForm('Crew positions — '+actor.name,'<form><p>Operators, crew and passengers share this roster. Enter actual seat or station and weight (blank if not confirmed). Occupant weight contributes to payload once; towing is separate.</p><ul>'+rows.map(r=>'<li>'+e(r.name)+' — '+e(r.role)+' · '+e(r.position||'position not recorded')+'</li>').join('')+'</ul><label>Occupant'+sel('row',[['new','Add occupant'],...rows.map(r=>[r.id,r.name])])+'</label><label>Action'+sel('op',[['edit','Add / edit position'],['remove','Remove occupant']])+'</label></form>',['row','op']);if(!v)return;
 const old=rows.find(r=>r.id===v.row);
 if(v.op==='remove'&&old)return crewSave(actor,rows.filter(r=>r.id!==old.id));
 const actors=[...new Map([...c(game.actors),...c(globalThis.canvas?.tokens?.placeables).map(t=>t.actor)].filter(a=>a&&a.type!=='vehicle'&&(game.user.isGM||a.isOwner||a.testUserPermission?.(game.user,'OBSERVER'))).map(a=>[actorKey(a),a])).values()];
 const links=[['','Unlinked named occupant'],...actors.map(a=>[actorKey(a),a.name])];if(old?.actorUuid&&!links.some(x=>x[0]===old.actorUuid))links.push([old.actorUuid,old.name+' (existing link)']);
 if(old?.actorUuid)links.sort((a,b)=>(b[0]===old.actorUuid)-(a[0]===old.actorUuid));
 const w=await readForm('Occupant station','<form><label>Linked actor (optional)'+sel('actor',links)+'</label><label>Name (optional when linked)<input name="name" value="'+e(old?.name??'')+'"></label><label>Role (pilot, driver, gunner, operator, crew, passenger…)<input name="role" value="'+e(old?.role??'Passenger')+'"></label><label>Position/seat/station<input name="position" value="'+e(old?.position??'')+'"></label><label>Actual occupant load lb (blank if unknown)<input name="weight" type="number" min="0" step="any" value="'+e(old?.weight??'')+'"></label><label>Notes (restraint, mounted system, duties)<textarea name="notes">'+e(old?.notes??'')+'</textarea></label></form>',['actor','name','role','position','weight','notes']);if(!w)return;
 if(!w.position.trim())throw Error('Record the occupant position or station.');
 const a=actors.find(x=>actorKey(x)===w.actor);
 const n={...old,id:old?.id??id(),actorUuid:w.actor,name:a?.name??w.name,role:w.role,position:w.position,weight:w.weight===''?null:Number(w.weight),notes:w.notes};
 return crewSave(actor,[...rows.filter(r=>r.id!==n.id),n]);
}
export function componentRows(actor){
 const lanes=Object.entries(VEHICLE_LANES).map(([key,name])=>{const r=actor.system?.limbs?.[key]??{};return {id:'limb:'+key,kind:'limb',key,name,hp:r.hp??null,max:r.max??null,status:r.wounded?'Impaired':'',source:'Existing vehicle durability track'}});
 const items=c(actor.items).filter(i=>(i.system?.installed||i.system?.equipped||i.system?.installedIn||i.system?.inventoryState==='installed'||i.type==='mountModule'));
 const embedded=items.map(i=>({id:'item:'+i.id,kind:'item',key:i.id,name:i.name,hp:i.system?.itemHealth??null,max:flag(i,'maxItemHealth')??i.system?.maxItemHealth??null,status:i.system?.disabled?'Disabled':i.type==='mountModule'&&!i.system?.installed&&!i.system?.equipped&&!i.system?.installedIn&&i.system?.inventoryState!=='installed'?'Installation not confirmed':'',source:'Actual owned equipment'}));
 return [...lanes,...embedded,...c(flag(actor,extraKey)).map(r=>({...r,id:'extra:'+r.key,kind:'extra'}))];
}
export async function vehicleRecords(actor){
 const crew=crewRows(actor),defined=actor.system?.assetSystems?.components??[],sourceUuid=actor.system?.asset?.linkedInventoryItemUuid||flag(actor,'sourceItemUuid');
 let source=null;if(sourceUuid&&typeof fromUuid==='function')source=await fromUuid(sourceUuid).catch(()=>null);
 const raw=source?.system?.vehicleSystems?.components??{};
 return {crew,crewWeight:crewWeight(crew),components:componentRows(actor).map(r=>({...r,hp:r.hp??'WM',max:r.max??'WM'})),profile:c(defined).map(r=>typeof r==='string'?r:r.name??r.id??'Source component').join(', '),sourceProfile:Object.entries(raw).filter(([k,v])=>k!=='summary'&&v!==''&&v!=null).map(([k,v])=>({label:k,value:v})),sourceName:source?.name??'',damage:c(flag(actor,damageKey)).slice(-15).reverse()};
}
export function damageChange(row,mode,amount,type,note){
 if(!row||!['damage','repair','note'].includes(mode)||!String(type??'').trim()||!String(note??'').trim())throw Error('Select a component, damage type and documented cause or outcome.');
 if(mode==='note')return {before:row.hp,after:row.hp};
 if(row.hp==null||row.max==null||!Number.isFinite(Number(row.hp))||!Number.isFinite(Number(row.max))||Number(row.hp)<0||Number(row.max)<Number(row.hp)||!Number.isSafeInteger(amount)||amount<0)throw Error('Confirm current/max HP and a nonnegative whole final damage or repair amount first.');
 return {before:Number(row.hp),after:mode==='damage'?Math.max(0,Number(row.hp)-amount):Math.min(Number(row.max),Number(row.hp)+amount)};
}
async function editExtra(actor,row=null){
 requireWM();const s=c(flag(actor,extraKey)),v=await readForm('Additional documented component','<form><p>Use only for a distinct actual component not already represented by a durability lane or owned Item. Confirm source; do not duplicate module/hull HP.</p><label>Name<input name="name" value="'+e(row?.name??'')+'"></label><label>Current HP (blank if unresolved)<input type="number" min="0" name="hp" value="'+e(row?.hp??'')+'"></label><label>Documented maximum (blank if unresolved)<input type="number" min="0" name="max" value="'+e(row?.max??'')+'"></label><label>Source reference<input name="source" value="'+e(row?.source??'')+'"></label><label>Condition/notes<textarea name="notes">'+e(row?.status??'')+'</textarea></label></form>',['name','hp','max','source','notes']);if(!v?.name.trim()||!v.source.trim())return;
 const hp=v.hp===''?null:Number(v.hp),max=v.max===''?null:Number(v.max);
 if((hp===null)!==(max===null)||hp!==null&&(!Number.isSafeInteger(hp)||!Number.isSafeInteger(max)||hp<0||max<hp))throw Error('Use an explicit valid HP pair or leave both unknown.');
 if(componentRows(actor).some(r=>r.id!==row?.id&&r.name.toLowerCase()===v.name.trim().toLowerCase()))throw Error('Component already represented.');
 const next={key:row?.key??id(),name:v.name.trim(),hp,max,source:v.source,status:v.notes};
 await actor.setFlag('crichtonis',extraKey,[...s.filter(x=>x.key!==next.key),next]);
}
export async function manageVehicleDamage(actor){
 if(actor?.type!=='vehicle'||!canManage(actor))return;requireWM();
 const rows=componentRows(actor),v=await readForm('Vehicle component record','<form><label>Component'+sel('row',rows.map(r=>[r.id,r.name+' · '+(r.hp??'WM')+'/'+(r.max??'WM')]))+'</label><label>Operation'+sel('mode',[['damage','Record confirmed eligible damage'],['repair','Record confirmed repair'],['note','Record type / condition without HP change'],['add','Add source-confirmed distinct component'],['configure','Confirm additional component profile / HP']])+'</label><label>Damage type'+sel('type',[...CRIC_DAMAGE_TYPES.map(x=>[x,x]),['other','Other source-confirmed type']])+'</label><label>Other type (only if selected)<input name="other"></label><label>Actual HP change after all adjudication<input type="number" name="amount" min="0" step="1" value="0"></label><label>Cause / source / condition and consequences<textarea name="note"></textarea></label><label><input type="checkbox" name="confirm"> Confirm actual resolved damage or repair; no automatic crew or encounter effects</label></form>',['row','mode','type','other','amount','note','confirm']);if(!v)return;
 if(v.mode==='add')return editExtra(actor);
 if(v.mode==='configure'){const r=rows.find(r=>r.id===v.row);if(r?.kind!=='extra')throw Error('Use native durability or equipment fields for existing components.');return editExtra(actor,r);}
 if(!v.confirm)return;const row=rows.find(r=>r.id===v.row),type=v.type==='other'?v.other.trim():v.type;
 if(!row)return;const current=componentRows(actor).find(x=>x.id===row.id);if(JSON.stringify(current)!==JSON.stringify(row))throw Error('Component state changed. Reopen before recording.');
 const change=damageChange(row,v.mode,Number(v.amount),type,v.note),r={id:id(),component:row.name,componentId:row.id,mode:v.mode,type,...change,note:v.note,by:game.user.id,at:Date.now(),state:'prepared'};
 const records=c(flag(actor,damageKey));await actor.setFlag('crichtonis',damageKey,[...records,r]);
 try{
  if(v.mode!=='note'){
   if(row.kind==='limb')await actor.update({['system.limbs.'+row.key+'.hp']:change.after,['system.limbs.'+row.key+'.wounded']:change.after*2<Number(row.max)});
   else if(row.kind==='item'){const item=actor.items.get(row.key);if(!item)throw Error('Component item missing.');await item.update({'system.itemHealth':change.after});}
   else await actor.setFlag('crichtonis',extraKey,c(flag(actor,extraKey)).map(x=>x.key===row.key?{...x,hp:change.after,status:v.note}:x));
   if(Number(componentRows(actor).find(x=>x.id===row.id)?.hp)!==change.after)throw Error('HP change did not persist.');
  }
  r.state='committed';await actor.setFlag('crichtonis',damageKey,[...records,r]);
 }catch(err){r.state='needs-reconciliation';r.error=String(err.message??err);await actor.setFlag('crichtonis',damageKey,[...records,r]);throw err;}
}
