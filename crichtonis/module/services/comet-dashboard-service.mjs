import {itemDenied} from './comet-integrity.mjs';
import {actorKey,resolveActor} from './comet-token-instances.mjs';
import { CometRoundService } from './comet-round-service.mjs';
import { CrichtonisMovementService } from './movement-service.mjs';
import {equipmentRows, canManage} from './comet-equipment-service.mjs';
import {readForm} from './comet-form-service.mjs';
import { CometCoverService } from './comet-cover-service.mjs';
import { confirmCricDialog, showCricDialog } from '../utils/dialog-v14.mjs';

const e=s=>foundry.utils.escapeHTML(String(s??''));
const validLimb=(k,v)=>k!=='handsFeet'&&Number(v?.max)>0;
export function dashboardState(actor,combat=game.combat){
 let movement,error='';
 try{movement=CometRoundService.current(actor,combat)}catch(err){error=err.message;}
 const base=CrichtonisMovementService.calculate(actor),key=CometRoundService.key(combat);
 return {id:actor.id,name:actor.name,uuid:actorKey(actor),round:combat?.round||'—',movement:movement??{allowance:base.effectiveSpeed,remaining:'—',spent:'—'},movementMessage:error,action:CometRoundService.actionAvailable(actor,combat)?'Available':'Used',actionReason:actor.getFlag?.('crichtonis','mainAction')?.reason??'',dodge:!key?'WM adjudication':actor.getFlag?.('crichtonis','lastDodgeRound')===key?'Used':'Available',limbs:Object.entries(actor.system?.limbs??{}).filter(([k,v])=>validLimb(k,v)).map(([k,v])=>({label:k.replace(/[A-Z]/g,m=>' '+m.toLowerCase()),hp:v.hp,max:v.max,wounded:Number(v.hp)*2<Number(v.max)})),defenses:Array.from(actor.items??[]).filter(i=>!itemDenied(i)&&Number(i.system?.itemHealth)>0&&Number(i.system?.block??i.system?.blockRating??0)>0&&(i.system?.equipped||i.system?.inventoryState==='equipped'||i.system?.inventoryState==='carried'&&!i.system?.containerId)).map(i=>i.name+' (WM confirms location and physical availability)').join(', '),statuses:(actor.getTrackedStatuses?.()??[]).map(x=>x.name).join(', ')};
}
export function transportState(actor){
 const t=actor.getFlag?.('crichtonis','transportLedger')??{};
 const rows=equipmentRows(actor);
 const carrying=CrichtonisMovementService.calculate(actor).carriedWeight;
 const capacity=Number(t.payloadCapacity);
 const payload=carrying+Number(t.occupantWeight??0)+Number(t.mountedEquipmentWeight??0)+Number(t.otherPayload??0);
 return {...t,cargo:carrying,payload,payloadIncomplete:t.occupantWeightUnknown===true,known:t.payloadCapacity!==undefined&&t.payloadCapacity!==''&&Number.isFinite(capacity)&&capacity>=0,overloaded:t.payloadCapacity!==undefined&&t.payloadCapacity!==''&&payload>capacity,components:rows.filter(r=>r.type==='mountModule'||r.type==='augmentation'||r.type==='synapsearm')};
}
export async function editTransport(actor){
 if(!canManage(actor))return;
 const t=transportState(actor), structured=actor.type==='vehicle'&&actor.getFlag?.('crichtonis','cometVehicleCrewManaged'), fields=[['travel','Travel speed and unit'],['tactical','Tactical feet / round'],['payloadCapacity','Documented payload capacity (lb)'],['occupants','Occupant / crew list'],['occupantWeight','Occupant load (lb)'],['mountedEquipmentWeight','Mounted equipment not already counted in cargo (lb)'],['otherPayload','Other payload (lb)'],['towing','Towing load / rating (separate from payload)'],['source','Source / WM confirmation']].filter(([k])=>!structured||!['occupants','occupantWeight'].includes(k));
 const v=await readForm('Transport ledger — '+actor.name,'<form><p>Keep printed and encounter movement separate. Leave unknown values blank; WM adjudicates missing capacity and overload consequences. Cargo includes carried inventory once.</p>'+fields.map(([k,l])=>'<label>'+l+'<input name="'+k+'" value="'+e(t[k]??'')+'"></label>').join('')+'</form>',fields.map(([k])=>k));if(!v)return;
 for(const k of ['tactical','payloadCapacity','occupantWeight','mountedEquipmentWeight','otherPayload'])if(v[k]!==undefined&&v[k]!==''&&(!Number.isFinite(Number(v[k]))||Number(v[k])<0))return ui.notifications.warn('Invalid numeric transport value.');
 if(!v.source.trim())return ui.notifications.warn('Record source or WM confirmation.');
 if(!game.user.isGM&&(v.payloadCapacity!==String(t.payloadCapacity??'')||v.tactical!==String(t.tactical??'')||v.travel!==String(t.travel??'')))return ui.notifications.warn('Only WasteMaster confirms movement and payload specifications; owners edit load and crew.');
 await actor.setFlag('crichtonis','transportLedger',{...(actor.getFlag('crichtonis','transportLedger')??{}),...v,...Object.fromEntries(['tactical','payloadCapacity','occupantWeight','mountedEquipmentWeight','otherPayload'].filter(k=>v[k]!==undefined&&v[k]!=='').map(k=>[k,Number(v[k])]))});
 if(game.user.isGM&&v.tactical!=='')await actor.setFlag('crichtonis','tacticalAllowance',Number(v.tactical));
}
// WM overview uses native encounter combatants, otherwise visible scene tokens. No player display of adversary data.
export async function openWMDashboard(){
 if(!game.user?.isGM)return;
 const encounter=game.combat;
 const combatants=Array.from(encounter?.combatants??[]).map(c=>({actor:c.actor,initiative:c.initiative,token:c.token?.name})).filter(r=>r.actor);
 const rows=combatants.length?combatants:Array.from(globalThis.canvas?.tokens?.placeables??[]).map(t=>({actor:t.actor,token:t.name})).filter(r=>r.actor);
 const states=rows.map(r=>({...dashboardState(r.actor,encounter),initiative:r.initiative??'—',token:r.token??r.actor.name}));
 const html='<form><p>Encounter round '+e(encounter?.round??'not started')+' · players, adversaries and controlled assets. Refresh after a turn or update.</p><div style="overflow:auto;max-height:60vh"><table><thead><tr><th>Actor / initiative</th><th>Movement (ft)</th><th>Action / dodge</th><th>Health and conditions</th></tr></thead><tbody>'+states.map(s=>'<tr><td>'+e(s.token)+'<br>'+e(s.initiative)+'</td><td>'+e(s.movement.remaining)+'/'+e(s.movement.allowance)+'<br>'+e(s.movementMessage)+'</td><td>'+e(s.action)+' / '+e(s.dodge)+'</td><td>'+s.limbs.map(l=>e(l.label)+' '+e(l.hp)+'/'+e(l.max)+(l.wounded?' Wounded':'')).join('; ')+'<br>'+e(s.statuses)+'<br>Defenses: '+e(s.defenses)+'</td></tr>').join('')+'</tbody></table></div><label>Actor<select name="actor">'+states.map(s=>'<option value="'+e(s.uuid)+'">'+e(s.token)+'</option>').join('')+'</select></label></form>';
 const v=await new Promise(resolve=>showCricDialog({title:'WasteMaster combat dashboard',content:html,buttons:{refresh:{label:'Refresh',callback:()=>resolve({mode:'refresh'})},sheet:{label:'Open actor',callback:h=>resolve({mode:'sheet',uuid:h[0].querySelector('form').elements.actor.value})},correct:{label:'Correct main action / dodge',callback:h=>resolve({mode:'correct',uuid:h[0].querySelector('form').elements.actor.value})},cover:{label:'Shared cover',callback:()=>resolve({mode:'cover'})},close:{label:'Close',callback:()=>resolve(null)}},close:()=>resolve(null)}));
 if(!v)return;
 if(v.mode==='cover')return CometCoverService.manageDialog();
 if(v.mode==='refresh')return openWMDashboard();
 const actor=await resolveActor(v.uuid);if(!actor)return;
 if(v.mode==='sheet')return actor.sheet.render({force:true});
 if(v.mode==='correct'&&await confirmCricDialog({title:'Correct round bookkeeping',content:'<p>Clear this participant’s main action and dodge markers only if the WasteMaster confirms they should be available. No HP or movement change.</p>'})){await CometRoundService.resetMain(actor);await actor.unsetFlag('crichtonis','lastDodgeRound');return openWMDashboard();}
}
