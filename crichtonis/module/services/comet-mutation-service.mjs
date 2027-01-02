import {receiptFor} from '../ui/comet-coin-renderer.mjs';
import {combatParticipantsIssue} from './comet-combat-target.mjs';
import {activeWM,serialFor} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
import {CrichtonisConditionEngine} from './condition-engine.mjs';
import {CometRoundService} from './comet-round-service.mjs';
import { showCricDialog, confirmCricDialog } from '../utils/dialog-v14.mjs';
import {MUSCLE, DERMAL, eligibleMutation, approvedMusclePower, dermalReduction} from './comet-mutation-contract.mjs';
export {MUSCLE, DERMAL, approvedMusclePower, dermalReduction} from './comet-mutation-contract.mjs';
export function radiologicalCharge(state,damage,now){
 if(!Number.isFinite(now)||!Number.isFinite(damage)||damage<0)throw Error('Confirm actual attack HP damage and world time.');
 if((state.cooldownUntil??0)>now)return {...state};
 const points=Math.min(10,(state.points??0)+Math.floor(((state.remainder??0)+damage)/2));
 return {...state,points,remainder:points===10?0:((state.remainder??0)+damage)%2};
}
export function dischargeRadiological(state,now){if((state.cooldownUntil??0)>now||state.points!==10)throw Error('Requires 10 points and no cooldown.');return {points:0,remainder:0,cooldownUntil:now+86400};}
export const D65_GUIDANCE={
 'Callus':'D65-M03: passive 1 HP at confirmed callused location, physical damage only.',
 'Dermal Plates':'D65-M03: passive 1 HP at torso/confirmed forearm, physical damage only.',
 'Hardened Carapace':'D65-M03: passive 2 HP at confirmed shell location, physical damage only; highest tier only.',
 'Appendage':'D65-M07: limited 2 lb handling; no weapon/tool/shield/extra action.',
 'Extra Limb':'D65-M07: functional upgrade; no extra action; WM confirms anatomy and allocation.',
 'Multiple Limbs':'D65-M07: once per round, choose one actual Precision/Tact coin OR one quick object interaction. WM records use.',
 'Bulky':'D65-M10: derived +1 Power, highest tier only.',
 'Enhanced Musculature':'D65-M10: derived +2 Power, highest tier only.',
 'Hulking':'D65-M10: derived +3 Power, highest tier only.',
 'Gaping Maw':'D65-M11: eligible bite max(1,floor(effective Power/3))+3 piercing, main action; separate clamp contest.',
 'Sashimi':'D65-M11: same non-stacking bite and clamp; WM-confirmed swallow main action only.',
 'Radiation Emission':'D65-M14: passive exposure, WM resolves; suspended 24h after actual Glowing discharge.',
 'Energy Absorption':'D65-M14: 1 stored point per 2 post-mitigation attack HP lost, carry odd remainder, cap 10; no charging during cooldown.',
 'Glowing':'D65-M14: successful discharge consumes 10 points, 24h emission and charge suspension; WM adjudicates exposure.',
 'Thermal Reception':'D65-M17: 10 ft thermal gradients, deliberate Mind check; normal sight not restored.',
 'Infrared Vision':'D65-M17: 60 ft thermal silhouettes; +1 actual Mind coin on confirmed thermal tracking/detection. No other bonus.'
};

export function mutationRoundUseIssue(expected,current,used,authorized=true){
 if(!authorized)return 'Active WasteMaster changed.';
 if(!expected||expected!==current)return 'Encounter round changed; reopen the mutation.';
 if(expected===used)return 'Multiple Limbs already used this round.';
 return '';
}
export class CometMutationService {
 static has(actor,name){return actor?.items?.some(i=>eligibleMutation(i)&&i.name===name)}
 static async confirmDermal(actor,limb,type,damage) {
  if(damage<=0||!game.user?.isGM||!Object.keys(DERMAL).some(n=>this.has(actor,n)))return 0;
  const physical=/^(blunt|bludgeoning|bashing|impact|slashing|piercing|stabbing|physical)$/i.test(type);
  if(!physical)return 0;
  const names=Object.keys(DERMAL).filter(n=>this.has(actor,n)&&(n!=='Dermal Plates'||['torso','leftArm','rightArm'].includes(limb)));
  if(!names.length)return 0;
  const selections=await new Promise(resolve=>showCricDialog({title:'Confirm passive dermal coverage',content:'<form><p>Confirm only applicable protection on this physical hit. Do not count armor or another layer twice.</p>'+names.map(n=>'<label><input type="checkbox" name="layer" value="'+n+'"> '+n+'</label>').join('')+'</form>',buttons:{ok:{label:'Apply confirmed coverage',callback:h=>resolve(Array.from((h[0]??h).querySelectorAll('[name=layer]:checked')).map(e=>e.value))},none:{label:'No applicable layer',callback:()=>resolve([])}},close:()=>resolve([])}));
  return dermalReduction(actor.items.filter(i=>selections.includes(i.name)),limb,{eligiblePhysical:true,confirmedLocations:selections.map(n=>n==='Dermal Plates'?'forearm:'+limb:n+':'+limb)});
 }
 static async onAttackDamage(actor,loss){
  if(!loss||!activeWM()||!this.has(actor,'Energy Absorption')&&!this.has(actor,'Glowing'))return;
  return serialFor('radiological:'+actor.uuid,async()=>{
   if(!activeWM()||!this.has(actor,'Energy Absorption')&&!this.has(actor,'Glowing'))return;
   const now=Number(game.time?.worldTime);if(!Number.isFinite(now))return;
   const previous=actor.getFlag('crichtonis','radiologicalCharge')??{};
   await actor.setFlag('crichtonis','radiologicalCharge',radiologicalCharge(previous,loss,now));
  });
 }
 static async confirmedCheck(actor,key,label,beforeFlip=null,extra=1) {
  const difficulty=await new Promise(resolve=>showCricDialog({title:label,content:'<label>WM-confirmed check difficulty <input name="diff" type="number" min="1" value="1"></label>',buttons:{ok:{label:"Flip",callback:h=>resolve(Number((h[0]??h).querySelector("[name=diff]").value))},cancel:{label:"Cancel",callback:()=>resolve(null)}},close:()=>resolve(null)}));
  if(!Number.isInteger(difficulty)||difficulty<1)return null;if(!activeWM())return ui.notifications.warn('Active WasteMaster changed.');if(beforeFlip&&await beforeFlip()===false)return null;return actor.rollAttribute(key,{difficulty,label,context:{forceFlip:true,cometExtraCoin:extra}});
 }
 static async maw(actor,item){
  if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
  const held=actor.getFlag('crichtonis','cometMawHeld');
  const target=Array.from(game.user.targets??[])[0]?.actor;
  if(held&&held.actorUuid!==target?.uuid)return ui.notifications.warn('Jaw occupied. Select the held creature or resolve release manually.');
  if(!target||target.uuid===actor.uuid||Array.from(game.user.targets??[]).length!==1)return ui.notifications.warn('Select exactly one anatomically eligible target.');
  const choice=await new Promise(resolve=>showCricDialog({title:item.name,content:'<form><p>Confirm main action, Reach, functioning jaw, anatomy and target eligibility. No automatic swallowed damage or additional action.</p><label>Applicable defending attribute<select name="def"><option>power</option><option>resistance</option><option>precision</option></select></label><label>Applicable attacker skill rank<input name="rank" type="number" min="0" value="0"></label><label>Applicable defender skill rank<input name="drank" type="number" min="0" value="0"></label><label><input name="coin" type="checkbox"> WM confirms one extra actual coin for this check</label></form>',buttons:Object.fromEntries([...(held?['release','escape',...(item.name==='Sashimi'&&held.kind==='clamp'?['swallow']:[])]:['bite','clamp']),'cancel'].map(k=>[k,{label:k,callback:h=>{const f=(h[0]??h).querySelector('form');resolve(k==='cancel'?null:{action:k,def:f.def.value,rank:Number(f.rank.value),drank:Number(f.drank.value),extra:f.coin.checked?1:0})}}])),close:()=>resolve(null)}));
  if(!choice||![choice.rank,choice.drank].every(n=>Number.isInteger(n)&&n>=0&&n<=3))return;
  if(choice.action==='release'){await actor.unsetFlag('crichtonis','cometMawHeld');return target.unsetFlag('crichtonis','cometMawRestrained');}
  if(choice.action==='swallow'&&!await confirmCricDialog({title:'Confirm eligible swallow',content:'<p>Confirm the already secured creature fits the canonical basketball-sized bite and that swallowing is physically feasible. No automatic injury or death.</p>'}))return;
  if(!activeWM())return ui.notifications.warn('Active WasteMaster changed; reopen the action.');
  const issue=combatParticipantsIssue(actor,[target],'torso',{damage:choice.action==='bite'});if(issue)return ui.notifications.warn(issue);
  const {CrichtonisWoundService}=await import('./wound-service.mjs');
  const power=CrichtonisWoundService.effectiveAttribute(actor,'power');
  if(choice.action!=='escape'&&!await CometRoundService.commitMain(actor,'Mutation: '+item.name))return;
  const attacker=actor.flipCheck('power',1,choice.rank,{forceFlip:true,context:{forceFlip:true,cometExtraCoin:choice.extra}});
  if(choice.action==='bite'){
   const damage=Math.max(1,Math.floor(power/3))+3;
   const result={actor,item,targetActor:target,calledShot:false,limb:'torso',defense:'prompt',attackRoll:attacker,attackAttribute:'power',hit:attacker.successes>0,baseDamage:attacker.successes>0?damage:0,finalDamage:attacker.successes>0?damage:0,defenseSummary:'',consequences:[],damageType:'piercing',cometNoAutoCondition:true};
   if(result.hit){const state=await game.crichtonis.combat.requestDefense(result);if(state==='pending')return result;await game.crichtonis.combat.applyResolvedDamage(result,target,item,'piercing');}
   return game.crichtonis.combat.postAttackCard(result,{});
  }
  const defender=target.flipCheck(choice.def,1,choice.drank,{forceFlip:true,context:{forceFlip:true}});
  let success=choice.action==='escape'?defender.successes>attacker.successes:attacker.successes>defender.successes;
  if(attacker.successes===defender.successes)success=await confirmCricDialog({title:'Tied contest',content:'<p>Resolve the ordinary contest tie: confirm the requested action succeeds?</p>'});
  if(success){
   if(choice.action==='escape'){await actor.unsetFlag('crichtonis','cometMawHeld');await target.unsetFlag('crichtonis','cometMawRestrained');}
   else {const kind=choice.action==='swallow'?'swallowed':'clamp';await actor.setFlag('crichtonis','cometMawHeld',{actorUuid:target.uuid,kind});await target.setFlag('crichtonis','cometMawRestrained',{source:actor.uuid,kind});}
  }
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),flags:{crichtonis:{coinVisualReceipt:receiptFor(attacker,'Gaping Maw and Sashimi'),coinDefenseReceipts:[receiptFor(defender,'Opposed check')].filter(Boolean)}},content:'<p>D65-M11 '+choice.action+': '+attacker.successes+' vs '+defender.successes+'; '+(success?'confirmed success':'no effect')+'. No automatic HP loss.</p>'});return success;
 }
 static async activate(actor,item) {
  const note=D65_GUIDANCE[item.name]??'Use the exact source profile.';
  if(!activeWM()){ui.notifications.info(note+' Ask the active WasteMaster to confirm use.');return null}
  if(!eligibleMutation(item)||!actor.items?.get?.(item.id))return ui.notifications.warn('Exact owned mutation is required.');
  if(['Gaping Maw','Sashimi'].includes(item.name))return this.maw(actor,item);
  if(item.name==='Glowing'){
   const now=Number(game.time?.worldTime),state=actor.getFlag('crichtonis','radiologicalCharge')??{};
   if(!Number.isFinite(now)||state.points!==10||state.cooldownUntil>now)return ui.notifications.warn('Discharge requires ten stored points, no active cooldown and tracked world time.');
   if(!await confirmCricDialog({title:'Glowing — D65-M14',content:'<p>Confirm the discharge has successfully occurred after resolving exposure. Spend ten points and suspend emission and accumulation for 24 hours.</p>'}))return;
   return serialFor('radiological:'+actor.uuid,async()=>{
    if(!activeWM()||!this.has(actor,'Glowing'))return ui.notifications.warn('Mutation or WasteMaster changed.');
    const actual=actor.getFlag('crichtonis','radiologicalCharge')??{},time=Number(game.time?.worldTime);
    if(!Number.isFinite(time)||actual.points!==10||actual.cooldownUntil>time)return ui.notifications.warn('Radiological charge changed; reopen before discharging.');
    return actor.setFlag('crichtonis','radiologicalCharge',dischargeRadiological(actual,time));
   });
  }
  if(item.name==='Multiple Limbs'){
   const c=game.combat;if(!c?.id||!c.round)return ui.notifications.warn('Start an encounter.');
   const key=c.id+':'+c.round;if(actor.getFlag('crichtonis','multilimbRound')===key)return ui.notifications.warn('Already used this round.');
   const action=await new Promise(resolve=>showCricDialog({title:'Multiple Limbs — D65-M07',content:'<p>Confirm an eligible interaction or Precision/Tact check. Use only one option per round.</p>',buttons:{precision:{label:'Precision check +1 coin',callback:()=>resolve('precision')},tact:{label:'Tact check +1 coin',callback:()=>resolve('tact')},quick:{label:'Quick object interaction',callback:()=>resolve('quick')},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
   if(!action)return null;
   const reserve=()=>serialFor('multilimb:'+actor.uuid,async()=>{
    const current=CometRoundService.key(),issue=mutationRoundUseIssue(key,current,actor.getFlag('crichtonis','multilimbRound'),activeWM()&&this.has(actor,'Multiple Limbs'));
    if(issue){ui.notifications.warn(issue);return false;}
    await actor.setFlag('crichtonis','multilimbRound',key);
    if(actor.getFlag('crichtonis','multilimbRound')!==key)throw Error('Mutation round-use receipt did not persist.');
    return true;
   });
   if(action==='quick'){if(!await reserve())return null;return ChatMessage.create({content:'<p>Multiple Limbs: WM confirmed one quick object interaction.</p>',speaker:ChatMessage.getSpeaker({actor})});}
   return this.confirmedCheck(actor,action,'Multiple Limbs — confirmed check',reserve);
  }
  if(item.name==='Thermal Reception'){
   if(!await confirmCricDialog({title:'Thermal Reception — D65-M17',content:'<p>Confirm deliberate analysis of distinct temperature gradients within 10 ft and line of effect. Passive awareness needs no roll. Does not restore conventional sight.</p>'}))return null;
   return this.confirmedCheck(actor,'mind','Thermal analysis',null,0);
  }
  if(['Adaptation','Extreme Adaptation'].includes(item.name)){
   if(!await confirmCricDialog({title:'Adaptation — D65-M05',content:'<p>Confirm this Resistance check specifically concerns extreme heat or cold. Apply exactly one additional actual coin for +1 effective Resistance; retain reduced tactile sensitivity. Toxic tolerance and storage are separately adjudicated.</p>'}))return null;
   return this.confirmedCheck(actor,'resistance','Extreme-temperature Resistance');
  }
  if(item.name==='Parasitic Regeneration'){
   const j=await CometCampaignService.campaignJournal();
   const limbs=Object.entries(actor.system?.limbs??{}).filter(([k,l])=>k!=='handsFeet'&&Number(l.hp)<Number(l.max));
   if(!limbs.length)return ui.notifications.warn('No missing HP.');
   const e=s=>foundry.utils.escapeHTML(String(s??''));
   const v=await readForm('Parasitic Regeneration — D65-M18','<form><p>Only actual already consumed HP from an eligible life-drain event may be restored. This does not attack or damage another actor or cure conditions.</p><label>Unique prior drain event/reference<input name="event"></label><label>Actual HP consumed<input name="amount" type="number" min="1" step="1"></label><label>Location to heal<select name="limb">'+limbs.map(([k,l])=>'<option value="'+e(k)+'">'+e(k)+' '+l.hp+'/'+l.max+'</option>').join('')+'</select></label><label><input name="confirm" type="checkbox"> WM confirms eligible drain and allocation</label></form>',['event','amount','limb','confirm']);
   if(!v?.confirm||!v.event.trim()||!Number.isInteger(Number(v.amount))||Number(v.amount)<=0||!limbs.some(([k])=>k===v.limb))return;
   const old=j.getFlag('crichtonis','cometParasiticHealing')??[];
   if(old.some(r=>r.actor===actor.uuid&&r.event===v.event.trim()))return ui.notifications.warn('This drain event was already used.');
   const l=actor.system.limbs[v.limb],restored=Math.min(Number(v.amount),Math.max(0,l.max-l.hp));
   if(!restored)return;
   const hp=l.hp+restored,wounded=hp*2<l.max;
   await j.setFlag('crichtonis','cometParasiticHealing',[...old,{actor:actor.uuid,event:v.event.trim(),limb:v.limb,restored,at:Date.now()}]);
   await actor.update({['system.limbs.'+v.limb+'.hp']:hp,['system.limbs.'+v.limb+'.wounded']:wounded});
   await CrichtonisConditionEngine.syncWound(actor,v.limb,wounded);
   return {restored,limb:v.limb};
  }
  if(item.name==='Infrared Vision'){
   if(!await confirmCricDialog({title:item.name,content:'<p>Confirm an eligible Mind thermal-tracking/detection check within 60 ft; not normal sight.</p>'}))return null;
   return this.confirmedCheck(actor,'mind','Infrared Vision — thermal tracking');
  }
  ui.notifications.info(note+' Apply the approved profile; no generic activation cost or check.');return null;
 }
}
