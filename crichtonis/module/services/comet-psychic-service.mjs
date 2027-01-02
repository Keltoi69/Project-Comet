import {combatParticipantsIssue} from './comet-combat-target.mjs';
import {receiptFor} from '../ui/comet-coin-renderer.mjs';
import {itemDenied,serialFor,activeWM} from './comet-integrity.mjs';
import {sameActor,actorKey} from './comet-token-instances.mjs';
import { CometRoundService } from './comet-round-service.mjs';
import { showCricDialog } from '../utils/dialog-v14.mjs';
// D178: independently sourced psychic exhaustion; no HP or universal reserve.
export const D178_TIERS=Object.freeze({1:{rating:1,coins:1,turns:1},2:{rating:2,coins:1,turns:2},3:{rating:3,coins:2,turns:null}});
// ObjectField treats dotted UUID keys as paths. Encode keys while retaining the exact source UUID.
export const psychicSourceKey=source=>'s_'+encodeURIComponent(String(source)).replace(/\./g,'%2E');
export function normalizePsychic(entries){
 const out={};
 function visit(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return;
  if(typeof value.source==='string'&&typeof value.encounter==='string'){
   const p=D178_TIERS[value.rating];
   if(!p||value.coins!==p.coins||!(p.turns===null?value.turns===null:Number.isInteger(value.turns)&&value.turns>0&&value.turns<=p.turns))return;
   const key=psychicSourceKey(value.source);
   if(!out[key])out[key]={...p,turns:value.turns,source:value.source,encounter:value.encounter};
   return;
  }
  for(const v of Object.values(value))visit(v);
 }
 // Prefer already-normalized entries to legacy nested duplicates.
 for(const [k,v] of Object.entries(entries??{}))if(v?.source&&k===psychicSourceKey(v.source))visit(v);
 visit(entries);return out;
}
async function persistPsychic(actor,entries,turnKey){
 const patch={'flags.crichtonis.psychicExhaustion':foundry.data.operators.ForcedReplacement.create(entries)};
 if(turnKey!==undefined)patch['flags.crichtonis.psychicLastEnd']=turnKey;
 await actor.update(patch);
 const actual=actor.getFlag('crichtonis','psychicExhaustion')??{};
 if(Object.keys(actual).length!==Object.keys(entries).length||Object.entries(entries).some(([k,v])=>!actual[k]||Object.keys(v).some(f=>actual[k][f]!==v[f]))||turnKey!==undefined&&actor.getFlag('crichtonis','psychicLastEnd')!==turnKey)throw Error('Psychic exhaustion update did not persist: '+actorKey(actor));
}
export function psychicPenalty(entries,encounter) {
 return Math.max(0,...Object.values(normalizePsychic(entries)).filter(e=>e.encounter===encounter&&(e.turns===null||e.turns>0)).map(e=>Number(e.coins)||0));
}
export function applyPsychicSource(entries,source,tier,encounter,refresh=false) {
 const p=D178_TIERS[tier];if(!p)throw Error('Unsupported Psychic Vampirism tier.');
 entries=normalizePsychic(entries);const key=psychicSourceKey(source),old=entries[key];
 if(old?.encounter===encounter&&(old.turns===null||old.turns>0)&&!refresh)return {...entries};
 return {...entries,[key]:{...p,encounter,source}};
}
export function tickPsychic(entries,encounter) {
 return Object.fromEntries(Object.entries(normalizePsychic(entries)).filter(([,e])=>e.encounter===encounter).map(([id,e])=>[id,{...e,turns:e.turns===null?null:e.turns-1}]).filter(([,e])=>e.turns===null||e.turns>0));
}
export function maxRestoration(tier,current,capacity) {
 if(!D178_TIERS[tier]||![current,capacity].every(Number.isFinite)||current<0||capacity<current)throw Error('Confirm an eligible documented resource and actual capacity.');
 return Math.min(D178_TIERS[tier].rating,capacity-current);
}
export class CometPsychicService {
 static tier(item){const m=/^Psychic Vampirism \(Tier ([123])\)$/i.exec(item?.flags?.crichtonis?.sourceItemName??item?.name??'');return m?Number(m[1]):0}
 static penalty(actor,context={}){return context.psychicExhaustionApplicable===true?psychicPenalty(actor.getFlag?.('crichtonis','psychicExhaustion'),game.combat?.id):0}
 static active(actor){return psychicPenalty(actor.getFlag?.('crichtonis','psychicExhaustion'),game.combat?.id)}
 static async endTurn(actor,combat,turnKey) {
  if(!activeWM()||!actor?.getFlag)return;
  return serialFor('psychic:'+actorKey(actor),async()=>{
   const entries=actor.getFlag('crichtonis','psychicExhaustion');if(!entries||actor.getFlag('crichtonis','psychicLastEnd')===turnKey)return;
   await persistPsychic(actor,tickPsychic(entries,combat.id),turnKey);
  });
 }
 static async resolve(actor,item,target,{eligible=false,shielded=false,defenseAttribute='resistance',mode='weaken',refresh=false,restoration=null,applicableAttacker=false,applicableDefender=false}={}) {
  const tier=this.tier(item),encounter=game.combat?.id;
  if(!activeWM()||itemDenied(item)||!actor||!target||sameActor(actor,target)||!tier||!eligible||shielded||!game.combat?.id||!['mind','power','resistance','precision','tact'].includes(defenseAttribute))return {ok:false,reason:'WM confirmation, eligible unshielded target, applicable defense and tracked encounter required.'};
  const issue=combatParticipantsIssue(actor,[target],'torso',{damage:false});if(issue)return {ok:false,reason:issue};
  const owned=actor.items?.get?.(item.id)??actor.items?.find?.(i=>i.id===item.id);
  if(!owned||owned!==item&&(!owned.uuid||owned.uuid!==item.uuid))return {ok:false,reason:'Actor does not own this feature.'};
  if(tier===1&&!['weaken','restore'].includes(mode))return {ok:false,reason:'Choose weaken OR restore before checking.'};
  let restoreAmount=0;
  if(restoration && (tier!==1||mode==='restore')) {
   if(!restoration.description?.trim())return {ok:false,reason:'Document eligible psychic feature or impairment.'};
   restoreAmount=maxRestoration(tier,restoration.current,restoration.capacity);
  }
  if(CometRoundService.participant(actor)&&!await CometRoundService.commitMain(actor,'Psychic Vampirism'))return {ok:false,reason:'Main action already used.'};
  const attack=actor.flipCheck('resistance',1,0,{forceFlip:true,context:{type:'attack',tags:['psychic'],psychicExhaustionApplicable:applicableAttacker}});
  const defense=target.flipCheck(defenseAttribute,1,0,{forceFlip:true,context:{type:'defense',tags:['psychic'],psychicExhaustionApplicable:applicableDefender}});
  const success=attack.successes>0&&attack.successes>defense.successes;
  if(!success)return {ok:true,success:false,attack,defense,restoreAmount:0};
  if(tier!==1||mode==='weaken') {
   await serialFor('psychic:'+actorKey(target),async()=>{
    if(game.combat?.id!==encounter)throw Error('Encounter changed during psychic resolution; WM review required.');
    const entries=target.getFlag('crichtonis','psychicExhaustion')??{};
    await persistPsychic(target,applyPsychicSource(entries,actorKey(actor),tier,encounter,refresh));
   });
  }
  // Only a WM-confirmed documented resource can be restored. Never mutate arbitrary actor fields.
  return {ok:true,success,attack,defense,restoreAmount,restorationDescription:restoration?.description??null,manualRestoration:restoreAmount>0};
 }
 static async open(actor,item) {
  if(!game.user?.isGM)return ui.notifications.warn('Ask the WM to resolve Psychic Vampirism. No costs were paid.');
  const targets=Array.from(game.user.targets??[]);if(targets.length!==1)return ui.notifications.warn('Select exactly one eligible target.');
  const target=targets[0].actor;const tier=this.tier(item);
  const opts=await new Promise(resolve=>showCricDialog({title:item.name,content:`<form><label><input name="eligible" type="checkbox"> Confirm eligibility, range and exposure</label><label><input name="shielded" type="checkbox"> Explicit shielding prevents drain</label><label>Applicable defense<select name="defense">${['resistance','mind','power','precision','tact'].map(x=>`<option>${x}</option>`).join('')}</select></label>${tier===1?'<label>Before rolling<select name="mode"><option value="weaken">Weaken</option><option value="restore">Restore</option></select></label>':''}<label><input name="refresh" type="checkbox"> Confirm duration refresh if successful</label><label><input name="ap" type="checkbox"> Attacker exhaustion applicable</label><label><input name="dp" type="checkbox"> Defender exhaustion applicable</label><label>Eligible psychic feature/resource or impairment (optional)<input name="resource"></label><label>Current documented value<input name="current" type="number" min="0" value="0"></label><label>Actual documented capacity<input name="capacity" type="number" min="0" value="0"></label><p>Restoration must be recorded manually by WM; no HP, Power or invented pool.</p></form>`,buttons:{resolve:{label:'Resolve one main action',callback:h=>{const f=(h[0]??h).querySelector('form');resolve({eligible:f.eligible.checked,shielded:f.shielded.checked,defenseAttribute:f.defense.value,mode:f.mode?.value??'weaken',refresh:f.refresh.checked,applicableAttacker:f.ap.checked,applicableDefender:f.dp.checked,restoration:f.resource.value.trim()?{description:f.resource.value,current:Number(f.current.value),capacity:Number(f.capacity.value)}:null})}},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
  if(!opts)return null;
  const result=await this.resolve(actor,item,target,opts);if(!result.ok)return ui.notifications.warn(result.reason);
  const j=await (await import('./comet-campaign-service.mjs')).CometCampaignService.campaignJournal();
  const id=foundry.utils.randomID();
  await serialFor('psychic-receipts',async()=>{await j.setFlag('crichtonis','cometPsychicReceipts',{...(j.getFlag('crichtonis','cometPsychicReceipts')??{}),[id]:{id,actor:actor.uuid,target:target.uuid,item:item.uuid,tier,mode:opts.mode,success:result.success,restoration:result.restorationDescription,amount:result.restoreAmount,state:result.restoreAmount?'manual-restoration-pending':'resolved',at:Date.now(),by:game.user.id}})});
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),flags:{crichtonis:{coinVisualReceipt:receiptFor(result.attack,"Psychic Vampirism"),coinDefenseReceipts:[receiptFor(result.defense,"Psychic defense")].filter(Boolean)}},content:`<p><strong>Psychic Vampirism — tier ${tier}</strong>: ${result.attack.successes} vs ${result.defense.successes}. ${result.success?'Successful drain.':'Resisted; no effect.'} ${result.restoreAmount?('WM may restore '+result.restoreAmount+' to '+foundry.utils.escapeHTML(result.restorationDescription)+'. Record once in private psychic receipt '+id+'.'):''}</p>`});
  return result;
 }
}
