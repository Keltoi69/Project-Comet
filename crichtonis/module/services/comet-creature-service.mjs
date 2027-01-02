import {combatParticipantsIssue} from './comet-combat-target.mjs';
import {activeWM} from './comet-integrity.mjs';
import {selectedAttackTokens} from './comet-range-service.mjs';
import {sceneFeet} from './comet-range-contract.mjs';
import {preflightDirect} from './comet-range-service.mjs';
import {receiptFor} from '../ui/comet-coin-renderer.mjs';
import {disruptionCandidates,writeBeaconTag} from './comet-special-effects.mjs';
import {forcedDisplacementPreflight,commitForcedDisplacement,CometRoundService} from './comet-round-service.mjs';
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
export function coneContains(origin,aim,point,feetPerPixel,range=15,angle=60){
 const ax=aim.x-origin.x,ay=aim.y-origin.y,dx=point.x-origin.x,dy=point.y-origin.y;
 const n=Math.hypot(dx,dy),a=Math.hypot(ax,ay);if(!n||!a||!Number.isFinite(feetPerPixel)||feetPerPixel<=0)return false;
 return n*feetPerPixel<=range+1e-8&&(ax*dx+ay*dy)/(a*n)>=Math.cos(angle*Math.PI/360)-1e-9;
}
function coneTargets(actor,item){
 const {source,target,error}=selectedAttackTokens(actor);if(error||!source||!target){ui.notifications.warn('Select the exact caster and one token to aim the cone.');return null;}
 const grid=canvas.scene.grid, factor=sceneFeet(Number(grid.distance),grid.units)/Number(grid.size);
 if(!(factor>0))return null;
 const p=item.flags?.crichtonis?.cometApprovedArea;
 if(!p||p.shape!=='cone')return null;
 const selected=[];
 for(const t of canvas.tokens.placeables??[]){
  if(!t.actor||t.document.uuid===source.document.uuid||!coneContains(source.center,target.center,t.center,factor,p.range,p.angle))continue;
  if(t.document.elevation!==source.document.elevation||String(t.document.level?.id??t.document.level??'')!==String(source.document.level?.id??source.document.level??''))continue;
  try{if(source.checkCollision(t.center,{type:'sight',mode:'any'})!==false)continue;}catch{ui.notifications.warn('Cone line of effect could not be verified.');return null;}
  const receipt={sourceTokenUuid:source.document.uuid,targetTokenUuid:t.document.uuid};
  const cover=game.crichtonis.sharedCover.targeting(actor,t.actor,'torso',receipt);
  if(cover.ambiguous?.length){ui.notifications.warn('Confirm ambiguous cover before using the cone.');return null;}
  if(!cover.full)selected.push({targetActor:t.actor,rangeReceipt:receipt});
 }
 return selected;
}
export class CometCreatureService {
 static decision(item){return item.flags?.crichtonis?.cometSpecialDecision??null}
 static async specialContest(actor,item,id){
  if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
  const combat=game.combat, targets=Array.from(game.user.targets??[]);
  if(!combat?.id||targets.length!==1||!targets[0].actor||targets[0].actor.uuid===actor.uuid)return ui.notifications.warn('Select one eligible target in a tracked encounter.');
  const target=targets[0].actor, once=['D163','D165'].includes(id), used=actor.getFlag('crichtonis','creatureUses')??{};
  const issue=combatParticipantsIssue(actor,[target],'torso',{damage:false});if(issue)return ui.notifications.warn(issue);
  if(once&&used[id]===combat.id)return ui.notifications.warn('Already used in this encounter.');
  const token=targets[0].document,origin={x:token.x,y:token.y},e=x=>foundry.utils.escapeHTML(String(x??''));
  const candidates=disruptionCandidates(target);
  const extra=id==='D161'?'<label>Exact nonessential function<select name="functionId"><option value="">Select function</option>'+candidates.map(i=>'<option value="'+e(i.id)+'">'+e(i.name)+'</option>').join('')+'</select></label><label><input name="nonessential" type="checkbox"> Confirm susceptible, nonessential linked interface</label>':id==='D165'?'<label>Destination token X (scene pixels)<input name="destX" type="number"></label><label>Destination token Y (scene pixels)<input name="destY" type="number"></label>':id==='D167'?'<label>Source-supported detection and removal<textarea name="removal"></textarea></label>':'';
  const fields=await new Promise(resolve=>showCricDialog({title:item.name,content:'<form><p>'+SPECIAL_NOTES[id]+'</p><label><input name="eligible" type="checkbox"> Confirm physical exposure, range/interface and main action</label><label>Applicable defense<select name="def">'+(id==='D161'?'<option>mind</option><option>resistance</option>':id==='D167'?['precision','mind','resistance','power','tact'].map(x=>'<option>'+x+'</option>').join(''):'<option>resistance</option>')+'</select></label>'+extra+'<label>Confirmed function / tag / permissible destination (where applicable)<textarea name="detail"></textarea></label></form>',buttons:{ok:{label:'Resolve actual contest',callback:h=>{const f=(h[0]??h).querySelector('form');resolve({eligible:f.eligible.checked,def:f.def.value,detail:f.detail.value.trim(),functionId:f.functionId?.value,nonessential:f.nonessential?.checked,destX:f.destX?.value,destY:f.destY?.value,removal:f.removal?.value.trim()})}},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
  if(!fields?.eligible||(id!=='D163'&&!fields.detail))return null;
  if(game.combat?.id!==combat.id||!activeWM())return ui.notifications.warn('Encounter or active WasteMaster changed; reopen the action.');
  const recheck=combatParticipantsIssue(actor,[target],'torso',{damage:false});if(recheck)return ui.notifications.warn(recheck);
  const to={x:Number(fields.destX),y:Number(fields.destY)};
  if(id==='D161'&&target.getFlag('crichtonis','cometDisruptedFunction')?.encounter===combat.id)return ui.notifications.warn('An existing disruption must expire or be reviewed first.');
  if(id==='D161'&&(!fields.nonessential||!disruptionCandidates(target).some(i=>i.id===fields.functionId)))return ui.notifications.warn('Select and confirm an exact eligible nonessential function.');
  if(id==='D167'&&!fields.removal)return ui.notifications.warn('Document detection and removal first.');
  if(id==='D165'){if(!fields.destX?.trim()||!fields.destY?.trim())return ui.notifications.warn('Enter both destination coordinates.');const problem=forcedDisplacementPreflight(token,to,combat);if(problem)return ui.notifications.warn(problem);}
  if(once&&actor.getFlag('crichtonis','creatureUses')?.[id]===combat.id)return ui.notifications.warn('Already used in this encounter.');
  if(!await CometRoundService.commitMain(actor,'Special ability: '+item.name))return null;
  if(once)await actor.setFlag('crichtonis','creatureUses',{...(actor.getFlag('crichtonis','creatureUses')??{}),[id]:combat.id});
  const att=actor.flipCheck(id==='D167'?'precision':'mind',1,0,{forceFlip:true}),def=target.flipCheck(fields.def,1,0,{forceFlip:true});
  let success=att.successes>def.successes;
  if(att.successes===def.successes)success=await confirmCricDialog({title:'Ordinary contest tie',content:'<p>Confirm the initiator succeeds under the established tie procedure.</p>'});
  let outcome="";
  if(success){
   if(id==='D163')await target.setFlag('crichtonis','cometTemporalMovement',{encounter:combat.id,pending:true,source:actor.uuid});
   if(id==='D161')await target.setFlag('crichtonis','cometDisruptedFunction',{encounter:combat.id,source:actor.uuid,detail:fields.detail,itemId:fields.functionId,pending:true,active:false});
   if(id==='D167')await writeBeaconTag(target,{detail:fields.detail,source:actor.uuid,target:token.uuid,removal:fields.removal,at:Date.now()});
   if(id==='D165'){try{await commitForcedDisplacement(token,to,origin,combat);outcome='Forced displacement recorded; voluntary movement unchanged.';}catch(error){outcome='Displacement requires WM reconciliation: '+error.message;ui.notifications.warn(outcome);}}
  }
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),flags:{crichtonis:{coinVisualReceipt:receiptFor(att,item.name),coinDefenseReceipts:[receiptFor(def,'Opposed check')].filter(Boolean)}},content:'<p>'+id+' — '+att.successes+' vs '+def.successes+'; '+(success?'confirmed success':'no effect')+'. No HP loss. '+(success?foundry.utils.escapeHTML(fields.detail):'')+(outcome?' '+foundry.utils.escapeHTML(outcome):'')+'</p>'});
  return {success,att,def};
 }
 static async startTurn(actor,combat){
  if(!activeWM())return;
  for(const key of ['cometTemporalMovement','cometDisruptedFunction']){
   const v=actor.getFlag('crichtonis',key);if(v?.encounter===combat.id&&v.pending)await actor.setFlag('crichtonis',key,{...v,pending:false,active:true,round:combat.round});
  }
 }
 static async endTurn(actor,combat){
  if(!activeWM())return;
  for(const key of ['cometTemporalMovement','cometDisruptedFunction']){
   const v=actor.getFlag('crichtonis',key);if(v?.encounter===combat.id&&v.active)await actor.unsetFlag('crichtonis',key);
  }
 }
 static async activate(actor,item) {
  const id=this.decision(item);
  if(!id)return null;
  if(!activeWM())return ui.notifications.warn('Active WasteMaster must confirm this special feature.');
  const sourceIssue=combatParticipantsIssue(actor,[],'torso',{damage:false});if(sourceIssue)return ui.notifications.warn(sourceIssue);
  if(["D161","D163","D165","D167"].includes(id))return this.specialContest(actor,item,id);
  const profile=COLD_PROFILES[id];
  if(!profile){ui.notifications.info(SPECIAL_NOTES[id]??'Resolve using the exact approved profile.');return null;}
  const combat=game.combat;
  if(!combat?.id)return ui.notifications.warn('Start an encounter for this profile.');
  const used=actor.getFlag('crichtonis','creatureUses')??{};
  if(profile.once&&used[id]===combat.id)return ui.notifications.warn('Already used in this encounter.');
  let targets;
  if(id==='D159')targets=coneTargets(actor,item);
  else{
   const chosen=Array.from(game.user.targets??[]);if(chosen.length!==1)return ui.notifications.warn('Select one exact target token.');
   const t=chosen[0].actor;if(!t)return null;
   const receipt=id==='D172'?await preflightDirect(actor,item,t):null;
   if(id==='D172'&&!receipt)return null;
   targets=[{targetActor:t,rangeReceipt:receipt??{targetTokenUuid:chosen[0].document.uuid}}];
  }
  if(!targets?.length)return ui.notifications.warn('No eligible exposed targets.');
  const issue=combatParticipantsIssue(actor,targets.map(t=>t.targetActor));if(issue)return ui.notifications.warn(issue);
  const confirm=await confirmCricDialog({title:item.name,content:'<p>Confirm Close range, line of effect and exposed targets; include any exposed allies for the cone. Resolve actual defenses. No automatic Frostbite, stun, freeze or movement penalty.</p>'});
  if(!confirm)return;
  if(game.combat?.id!==combat.id||!activeWM())return ui.notifications.warn('Encounter or active WasteMaster changed; reopen the action.');
  const recheck=combatParticipantsIssue(actor,targets.map(t=>t.targetActor));if(recheck)return ui.notifications.warn(recheck);
  if(!await CometRoundService.commitMain(actor,'Special ability: '+item.name))return null;
  // One roll for all exposed targets; all resolve actual defenses separately.
  const roll=actor.flipCheck('precision',1,0,{forceFlip:true,context:{type:'attack',tags:['cold']}});
  if(profile.once)await actor.setFlag('crichtonis','creatureUses',{...used,[id]:combat.id});
  for(const {targetActor,rangeReceipt} of targets){
   const result={actor,item,targetActor,rangeReceipt,calledShot:false,limb:'torso',defense:'prompt',attackRoll:roll,attackAttribute:'precision',hit:roll.successes>0,baseDamage:roll.successes>0?profile.damage:0,finalDamage:roll.successes>0?profile.damage:0,defenseSummary:'',consequences:[],damageType:'cold',cometNoAutoCondition:true};
   if(result.hit){const status=await game.crichtonis.combat.requestDefense(result);if(status==='pending')continue;await game.crichtonis.combat.applyResolvedDamage(result,targetActor,item,'cold')}
   await game.crichtonis.combat.postAttackCard(result,{});
  }
  return roll;
 }
}
