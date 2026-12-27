import { showCricDialog, confirmCricDialog } from '../utils/dialog-v14.mjs';
// Explicit D159/D168/D172 profiles. Other special abilities are WM-guided, not generic damage.
export const COLD_PROFILES=Object.freeze({D159:{damage:3,once:true,area:true},D168:{damage:2,once:false,area:false},D172:{damage:2,once:true,area:false}});
export const SPECIAL_NOTES=Object.freeze({
 D160:'No independent eruption attack. Distinct confirmed exposure uses E07 only.',
 D161:'Separate main action Mind contest vs Mind or Resistance; confirm susceptible linked interface, disrupt nonessential function through next target turn; no HP.',
 D162:'WM-approved explicit story/Psy/AI feature only. No default possession or ownership change.',
 D163:'Close single-target Mind vs Resistance; on win next-turn tactical movement half rounded down; once per encounter, no HP.',
 D164:'WM selects suitable existing Psy family and tier, with its explicit costs and limits.',
 D165:'Close single-target Mind vs Resistance; on win WM confirms physically permissible displacement up to 10 ft; once per encounter, no HP.',
 D166:'WM identifies exact eligible resource or active host effect; no universal drain.',
 D167:'Close single-target Precision vs applicable defense; confirm attachable or detectable tag, source and removal; no HP.',
 D169:'WM-confirmed shell-covered physical hit reduces 1 HP; no automatic Block or additional shell stacking.',
 D170:'One main action Close smoke zone, WM draws; until end next round unless disperses; once per encounter, no HP.',
 D171:'Ordinary movement and eligible attack only, situational confirmed shadow concealment.',
 D173:'Sulfur utility main action; WM confirms exposed area and condition/Resistance; no fixed HP.',
 D174:'Phosphorus cutting utility, about one foot, WM confirms material, difficulty and time; no automatic unlock or HP.',
 D175:'Selenium light suppression, WM confirms area and duration; no automatic Blinded or damage.',
 D176:'WM assigns ice cover HP/Block, physical dimension and melt time.',
 D177:'Eligible biological nerves or compatible cybernetic interface only; Precision as explicit tier.',
 D179:'Rail-only Synapsearm does not accept generic Gem socket; require documented variant or WM modification.'
});
export class CometCreatureService {
 static decision(item){return item.flags?.crichtonis?.cometSpecialDecision??null}
 static async specialContest(actor,item,id){
  const combat=game.combat, targets=Array.from(game.user.targets??[]);
  if(!combat?.id||targets.length!==1||!targets[0].actor||targets[0].actor.uuid===actor.uuid)return ui.notifications.warn('Select one eligible target in a tracked encounter.');
  const target=targets[0].actor, once=['D163','D165'].includes(id), used=actor.getFlag('crichtonis','creatureUses')??{};
  if(once&&used[id]===combat.id)return ui.notifications.warn('Already used in this encounter.');
  const fields=await new Promise(resolve=>showCricDialog({title:item.name,content:'<form><p>'+SPECIAL_NOTES[id]+'</p><label><input name="eligible" type="checkbox"> Confirm physical exposure, range/interface and main action</label><label>Applicable defense<select name="def">'+(id==='D161'?'<option>mind</option><option>resistance</option>':id==='D167'?['precision','mind','resistance','power','tact'].map(x=>'<option>'+x+'</option>').join(''):'<option>resistance</option>')+'</select></label><label>Confirmed function / tag / permissible destination (where applicable)<textarea name="detail"></textarea></label></form>',buttons:{ok:{label:'Resolve actual contest',callback:h=>{const f=(h[0]??h).querySelector('form');resolve({eligible:f.eligible.checked,def:f.def.value,detail:f.detail.value.trim()})}},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
  if(!fields?.eligible||(id!=='D163'&&!fields.detail))return null;
  if(once)await actor.setFlag('crichtonis','creatureUses',{...used,[id]:combat.id});
  const att=actor.flipCheck(id==='D167'?'precision':'mind',1,0,{forceFlip:true}),def=target.flipCheck(fields.def,1,0,{forceFlip:true});
  let success=att.successes>def.successes;
  if(att.successes===def.successes)success=await confirmCricDialog({title:'Ordinary contest tie',content:'<p>Confirm the initiator succeeds under the established tie procedure.</p>'});
  if(success){
   if(id==='D163')await target.setFlag('crichtonis','cometTemporalMovement',{encounter:combat.id,pending:true,source:actor.uuid});
   if(id==='D161')await target.setFlag('crichtonis','cometDisruptedFunction',{encounter:combat.id,source:actor.uuid,detail:fields.detail,pending:true});
   if(id==='D167'){const old=target.getFlag('crichtonis','cometBeaconTags')??{};await target.setFlag('crichtonis','cometBeaconTags',{...old,[actor.uuid]:{detail:fields.detail,source:actor.uuid}});}
  }
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:'<p>'+id+' — '+att.successes+' vs '+def.successes+'; '+(success?'confirmed success':'no effect')+'. No HP loss. '+(success?foundry.utils.escapeHTML(fields.detail):'')+(id==='D165'&&success?' WM adjusts position up to 10 ft only after confirming path and permissible destination.':'')+'</p>'});
  return {success,att,def};
 }
 static async startTurn(actor,combat){
  if(!game.user?.isGM)return;
  for(const key of ['cometTemporalMovement','cometDisruptedFunction']){
   const v=actor.getFlag('crichtonis',key);if(v?.encounter===combat.id&&v.pending)await actor.setFlag('crichtonis',key,{...v,pending:false,active:true,round:combat.round});
  }
 }
 static async endTurn(actor,combat){
  if(!game.user?.isGM)return;
  for(const key of ['cometTemporalMovement','cometDisruptedFunction']){
   const v=actor.getFlag('crichtonis',key);if(v?.encounter===combat.id&&v.active)await actor.unsetFlag('crichtonis',key);
  }
 }
 static async activate(actor,item) {
  const id=this.decision(item);
  if(!id)return null;
  if(!game.user?.isGM)return ui.notifications.warn('WM must confirm this special feature.');
  if(["D161","D163","D165","D167"].includes(id))return this.specialContest(actor,item,id);
  const profile=COLD_PROFILES[id];
  if(!profile){ui.notifications.info(SPECIAL_NOTES[id]??'Resolve using the exact approved profile.');return null;}
  const combat=game.combat;
  if(!combat?.id)return ui.notifications.warn('Start an encounter for this profile.');
  const used=actor.getFlag('crichtonis','creatureUses')??{};
  if(profile.once&&used[id]===combat.id)return ui.notifications.warn('Already used in this encounter.');
  const targets=Array.from(game.user.targets??[]).map(t=>t.actor).filter(Boolean);
  if(!targets.length||(!profile.area&&targets.length!==1))return ui.notifications.warn('Select the confirmed exposed target(s).');
  const confirm=await confirmCricDialog({title:item.name,content:'<p>Confirm Close range, line of effect and exposed targets; include any exposed allies for the cone. Resolve actual defenses. No automatic Frostbite, stun, freeze or movement penalty.</p>'});
  if(!confirm)return;
  // One roll for all exposed targets; all resolve actual defenses separately.
  const roll=actor.flipCheck('precision',1,0,{forceFlip:true,context:{type:'attack',tags:['cold']}});
  if(profile.once)await actor.setFlag('crichtonis','creatureUses',{...used,[id]:combat.id});
  for(const targetActor of targets){
   const result={actor,item,targetActor,calledShot:false,limb:'torso',defense:'prompt',attackRoll:roll,attackAttribute:'precision',hit:roll.successes>0,baseDamage:roll.successes>0?profile.damage:0,finalDamage:roll.successes>0?profile.damage:0,defenseSummary:'',consequences:[],damageType:'cold',cometNoAutoCondition:true};
   if(result.hit){const status=await game.crichtonis.combat.requestDefense(result);if(status==='pending')continue;await game.crichtonis.combat.applyResolvedDamage(result,targetActor,item,'cold')}
   await game.crichtonis.combat.postAttackCard(result,{});
  }
  return roll;
 }
}
