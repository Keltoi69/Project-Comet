import { showCricDialog } from '../utils/dialog-v14.mjs';
// D178: independently sourced psychic exhaustion; no HP or universal reserve.
export const D178_TIERS=Object.freeze({1:{rating:1,coins:1,turns:1},2:{rating:2,coins:1,turns:2},3:{rating:3,coins:2,turns:null}});
export function psychicPenalty(entries,encounter) {
 return Math.max(0,...Object.values(entries??{}).filter(e=>e.encounter===encounter&&(e.turns===null||e.turns>0)).map(e=>Number(e.coins)||0));
}
export function applyPsychicSource(entries,source,tier,encounter,refresh=false) {
 const p=D178_TIERS[tier];if(!p)throw Error('Unsupported Psychic Vampirism tier.');
 const old=entries?.[source];
 if(old?.encounter===encounter&&(old.turns===null||old.turns>0)&&!refresh)return {...entries};
 return {...entries,[source]:{...p,encounter,source}};
}
export function tickPsychic(entries,encounter) {
 return Object.fromEntries(Object.entries(entries??{}).filter(([,e])=>e.encounter===encounter).map(([id,e])=>[id,{...e,turns:e.turns===null?null:e.turns-1}]).filter(([,e])=>e.turns===null||e.turns>0));
}
export function maxRestoration(tier,current,capacity) {
 if(!D178_TIERS[tier]||![current,capacity].every(Number.isFinite)||current<0||capacity<current)throw Error('Confirm an eligible documented resource and actual capacity.');
 return Math.min(D178_TIERS[tier].rating,capacity-current);
}
export class CometPsychicService {
 static tier(item){const m=/^Psychic Vampirism \(Tier ([123])\)$/i.exec(item?.name??'');return m?Number(m[1]):0}
 static penalty(actor,context={}){return context.psychicExhaustionApplicable===true?psychicPenalty(actor.getFlag?.('crichtonis','psychicExhaustion'),game.combat?.id):0}
 static active(actor){return psychicPenalty(actor.getFlag?.('crichtonis','psychicExhaustion'),game.combat?.id)}
 static async endTurn(actor,combat,turnKey) {
  if(!game.user?.isGM||!actor?.getFlag)return;
  const entries=actor.getFlag('crichtonis','psychicExhaustion');if(!entries||actor.getFlag('crichtonis','psychicLastEnd')===turnKey)return;
  await actor.setFlag('crichtonis','psychicLastEnd',turnKey);
  await actor.setFlag('crichtonis','psychicExhaustion',tickPsychic(entries,combat.id));
 }
 static async resolve(actor,item,target,{eligible=false,shielded=false,defenseAttribute='resistance',mode='weaken',refresh=false,restoration=null,applicableAttacker=false,applicableDefender=false}={}) {
  const tier=this.tier(item);
  if(!game.user?.isGM||!actor||!target||actor.id===target.id||!tier||!eligible||shielded||!game.combat?.id||!['mind','power','resistance','precision','tact'].includes(defenseAttribute))return {ok:false,reason:'WM confirmation, eligible unshielded target, applicable defense and tracked encounter required.'};
  if(!(actor.items?.get?.(item.id)||actor.items?.some?.(i=>i.id===item.id)))return {ok:false,reason:'Actor does not own this feature.'};
  if(tier===1&&!['weaken','restore'].includes(mode))return {ok:false,reason:'Choose weaken OR restore before checking.'};
  let restoreAmount=0;
  if(restoration && (tier!==1||mode==='restore')) {
   if(!restoration.description?.trim())return {ok:false,reason:'Document eligible psychic feature or impairment.'};
   restoreAmount=maxRestoration(tier,restoration.current,restoration.capacity);
  }
  const attack=actor.flipCheck('resistance',1,0,{forceFlip:true,context:{type:'attack',tags:['psychic'],psychicExhaustionApplicable:applicableAttacker}});
  const defense=target.flipCheck(defenseAttribute,1,0,{forceFlip:true,context:{type:'defense',tags:['psychic'],psychicExhaustionApplicable:applicableDefender}});
  const success=attack.successes>0&&attack.successes>defense.successes;
  if(!success)return {ok:true,success:false,attack,defense,restoreAmount:0};
  if(tier!==1||mode==='weaken') {
   const entries=target.getFlag?.('crichtonis','psychicExhaustion')??{};
   await target.setFlag('crichtonis','psychicExhaustion',applyPsychicSource(entries,actor.uuid??actor.id,tier,game.combat.id,refresh));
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
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<p><strong>Psychic Vampirism — tier ${tier}</strong>: ${result.attack.successes} vs ${result.defense.successes}. ${result.success?'Successful drain.':'Resisted; no effect.'} ${result.restoreAmount?('WM may restore '+result.restoreAmount+' to '+foundry.utils.escapeHTML(result.restorationDescription)+'. Record once.'):''}</p>`});
  return result;
 }
}
