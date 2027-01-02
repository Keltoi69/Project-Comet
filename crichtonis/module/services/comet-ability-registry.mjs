import {itemDenied,activeWM,serialFor} from './comet-integrity.mjs';
import { SECONDARY_PROFILES } from '../data/comet-secondary-profiles.mjs';
import { SECONDARY_SOURCE_INDEX } from '../data/comet-secondary-source-index.mjs';
import {readForm} from './comet-form-service.mjs';
import { CrichtonisConditionEngine } from './condition-engine.mjs';
import { combatTargetIssue } from './comet-combat-target.mjs';
import { actorKey } from './comet-token-instances.mjs';
import { receiptFor } from '../ui/comet-coin-renderer.mjs';
const f=a=>a?.flags?.crichtonis??{},e=x=>foundry.utils.escapeHTML(String(x??''));
export function secondaryProfile(actor){
 if(!actor||actor.type!=='npc')return null;
 const flags=f(actor),linked=flags.cometSecondarySource;
 // Legacy imports carry the exact workbook origin. A display name is never proof.
 const row=Object.entries(SECONDARY_SOURCE_INDEX).find(([decision,r])=>linked
  ?linked.decision===decision&&linked.actorSource===r.actorSource
  :flags.workbookSheet==='Adversaries'&&flags.workbookSlug===r.slug);
 return row?SECONDARY_PROFILES.find(p=>p.decision===row[0])??null:null;
}
export function secondaryInjuryProfile(actor,item,actualLoss,avoided=false){
 if(avoided||!Number.isFinite(actualLoss)||actualLoss<=0||itemDenied(item)||item?.type!=='weapon'||actor?.items?.get?.(item.id)!==item)return null;
 const profile=secondaryProfile(actor),source=f(item).cometProfileId;
 const candidate=SECONDARY_SOURCE_INDEX[profile?.decision]?.items[source];
 const linked=f(item).cometSecondarySource;
 if(!candidate||linked&&(linked.decision!==profile.decision||linked.itemSource!==source||linked.status!==candidate.status))return null;
 return {...candidate,decision:profile.decision,source};
}
export function secondaryInputIssue(v,eligible){
 const whole=(x,min)=>/^\d+$/.test(String(x))&&Number.isSafeInteger(Number(x))&&Number(x)>=min;
 if(!v?.confirm||!v.note?.trim())return 'Confirm actual qualifying exposure and provide the source adjudication.';
 if(!whole(v.severity,0)||v.segments!==''&&!whole(v.segments,1))return 'Confirm severity and optional positive whole clock segments.';
 if(eligible.check&&!whole(v.difficulty,1))return 'Confirm positive whole Resistance difficulty.';
 return '';
}
export const SEPARATE_EXPOSURES=Object.freeze({
 'D137d-E07':[{status:'on-fire',clock:'fast',label:'Actual burning exposure'},{status:'frostbite',clock:'daily',label:'Actual frost injury'}],
 'D137d-E10':[{status:'blinded',clock:'manual',label:'Distinct confirmed blinding shadow effect'}],
 'D137d-E11':[{status:'obscured-by-smoke',clock:'scene',label:'Actual smoke exposure'},{status:'on-fire',clock:'fast',label:'Distinct burning exposure'}],
 'D137d-E13':[{status:'irradiated',clock:'scene',label:'Confirmed radiological exposure'}],
 'D137d-E17':[{status:'frostbite',clock:'daily',label:'Distinct cold injury'}]
});
export function separateExposureProfile(actor,status){
 const profile=secondaryProfile(actor);return SEPARATE_EXPOSURES[profile?.decision]?.find(x=>x.status===status)??null;
}
async function applySecondary(target,eligible,{source,limb='',severity,segments,notes}){
 const status='crichtonis.'+eligible.status;
 if(!CrichtonisConditionEngine.conditionForStatus(status))throw Error('Condition is not implemented.');
 const effect=await CrichtonisConditionEngine.apply(target,status,{source,targetLimb:limb,severity:Number(severity),noClock:true,clockType:eligible.clock});
 if(!effect)throw Error('Condition was not created.');
 if(segments!=='')await CrichtonisConditionEngine.startClock(target,status,{source,limb,clockType:eligible.clock,max:Number(segments),severity:Number(severity),notes});
 return effect;
}
async function secondaryReceipt(actor,target,eligible,{source,limb,note,severity,segments,roll,applied,error}){
 await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:Array.from(game.users??[]).filter(u=>u.isGM).map(u=>u.id),content:'<h3>Creature exposure — '+e(eligible.decision)+'</h3><p>'+e(actor.name)+' → '+e(target.name)+' · '+e(eligible.status)+'</p><p>'+e(note)+'</p>'+(roll?'<p>Resistance: '+e(roll.successes)+' / '+e(roll.target)+' — '+(roll.pass?'resisted':'failed')+'</p>':'')+'<p>'+e(error?'Manual reconciliation required: '+error:applied?'Condition recorded; no extra immediate damage.':'No condition applied.')+'</p>',flags:{crichtonis:{...(roll?{coinVisualReceipt:receiptFor(roll,'Resistance exposure')}:{}),cometSecondaryReceipt:{decision:eligible.decision,actor:actorKey(actor),target:actorKey(target),source,limb,note,severity,segments,applied,error:error??null}}}});
}
// Registry routes explicit approved profiles and keeps unquantified effects as WM adjudication.
export class CometAbilityRegistry {
 static describe(item){
  const f=item?.flags?.crichtonis??{},s=item?.system??{};
  return {sourceId:f.cometProfileId??f.sourceActionId??item?.uuid??item?._id,parent:f.sourceItemName??item?.name,source:f.cometSourceAnchor??s.sourcePageRef??f.sourcePack??'',decision:f.cometSpecialDecision??f.cometNaturalDecision??'',route:itemDenied(item)?'pending':f.profileRequiresWM?'wm-confirmed':s.referenceOnly?'reference':f.cometSpecialDecision?'special':f.cometNatural?'natural':/Psychic Vampirism \(Tier [123]\)/i.test(f.sourceItemName??item?.name??'')?'D178':s.combatProfile?.enabled?'combat':'existing-feature'};
 }
 static secondary(actor){return secondaryProfile(actor);}
 static async onInjury(result,target,actualLoss){
  if(!activeWM())return;
  const p=secondaryProfile(result.actor),eligible=secondaryInjuryProfile(result.actor,result.item,actualLoss,result.avoided);
  if(!eligible)return;
  const source=result.actor.uuid+':'+result.item.id+':'+p.decision,limb=result.limb;
  const v=await readForm(p.decision+' — '+p.creature,'<form><p>'+e(p.trigger)+'</p><p>'+e(p.procedure)+'</p><label><input name="confirm" type="checkbox"> Confirm actual qualifying exposure from this injury.</label><label>Source / exposure note<textarea name="note"></textarea></label>'+(eligible.check?'<label>Confirmed Resistance difficulty<input name="difficulty" type="number" min="1"></label>':'')+'<label>Confirmed severity<input name="severity" type="number" min="0"></label><label>Clock segments (blank = manually adjudicated condition)<input name="segments" type="number" min="1"></label></form>',['confirm','note','difficulty','severity','segments']);
  if(!v)return;
  const issue=secondaryInputIssue(v,eligible);if(issue){ui.notifications.warn(issue);return;}
  if(!activeWM()||combatTargetIssue(target,limb)||JSON.stringify(secondaryInjuryProfile(result.actor,result.item,actualLoss,result.avoided))!==JSON.stringify(eligible))return ui.notifications.warn('Exposure evidence changed; review the injury manually.');
  return serialFor('creature-exposure:'+actorKey(target),async()=>{
   let roll=null,applied=false,error=null;
   try{
    if(!activeWM())throw Error('Active WasteMaster changed.');
    if(eligible.check)roll=target.flipCheck('resistance',Number(v.difficulty),0,{forceFlip:true,context:{type:'creature-exposure'}});
    if(!roll||!roll.pass){await applySecondary(target,eligible,{source,limb,severity:v.severity,segments:v.segments,notes:p.procedure});applied=true;}
   }catch(err){error=String(err.message??err);ui.notifications.warn('Exposure requires manual reconciliation; do not replay the injury. '+error);}
   try{await secondaryReceipt(result.actor,target,eligible,{source,limb,note:v.note.trim(),severity:Number(v.severity),segments:v.segments,roll,applied,error});}
   catch(err){ui.notifications.warn('Exposure receipt could not be posted; review actual condition and clock. '+String(err.message??err));}
  });
 }
}
export async function openCreatureExposure(actor){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 const p=secondaryProfile(actor),options=SEPARATE_EXPOSURES[p?.decision]??[];
 if(!p)return;
 const {selectedAttackTokens,attackGeometrySnapshot}=await import('./comet-range-service.mjs');
 const {source,target,error}=selectedAttackTokens(actor);
 if(!source||!target||error||!target.actor||actorKey(target.actor)===actorKey(actor))return ui.notifications.warn('Select the exact source creature and one affected token.');
 if(combatTargetIssue(actor,'torso',{damage:false})||combatTargetIssue(target.actor,'torso',{damage:false}))return ui.notifications.warn('Review actual numerical profiles before applying conditions.');
 const before=JSON.stringify(attackGeometrySnapshot(source,target,canvas.scene));
 const v=await readForm(p.decision+' — '+p.creature,'<form><p>'+e(p.trigger)+'</p><p>'+e(p.procedure)+'</p><p>Separate, already-resolved exposure only. Confirm its source, actual target, geometry and any appropriate check before recording. This does not execute an attack or spend an action.</p><label>Outcome<select name="status"><option value="">Narrative record only</option>'+options.map(x=>'<option value="'+e(x.status)+'">'+e(x.label)+'</option>').join('')+'</select></label><label>Result / eligibility note<textarea name="note"></textarea></label><label>Severity (condition only)<input name="severity" type="number" min="0"></label><label>Optional clock segments<input name="segments" type="number" min="1"></label><label><input type="checkbox" name="confirm"> I confirmed this actual distinct exposure and check/result. No automatic damage, movement or action cost.</label></form>',['status','note','severity','segments','confirm'],'Record exposure');
 if(!v?.confirm||!v.note?.trim())return;
 return serialFor('creature-exposure:'+actorKey(target.actor),async()=>{
  const fresh=selectedAttackTokens(actor),s=fresh.source,t=fresh.target;
  if(!activeWM()||!s||!t||fresh.error||JSON.stringify(attackGeometrySnapshot(s,t,canvas.scene))!==before||combatTargetIssue(actor,'torso',{damage:false})||combatTargetIssue(t.actor,'torso',{damage:false})||secondaryProfile(actor)?.decision!==p.decision)return ui.notifications.warn('Source or target changed; reopen exposure.');
  const eligible=v.status&&separateExposureProfile(actor,v.status);
  if(v.status&&!eligible)return ui.notifications.warn('This condition is not an approved outcome of the source.');
  if(eligible){const issue=secondaryInputIssue(v,eligible);if(issue)return ui.notifications.warn(issue);}
  const sourceId=actorKey(actor)+':'+p.decision+':distinct-exposure',record={...(eligible??{status:'narrative'}),decision:p.decision};
  let applied=false,error=null;
  try{if(eligible){await applySecondary(t.actor,record,{source:sourceId,severity:v.severity,segments:v.segments,notes:p.procedure});applied=true;}}
  catch(err){error=String(err.message??err);ui.notifications.warn('Exposure needs manual reconciliation. '+error);}
  await secondaryReceipt(actor,t.actor,record,{source:sourceId,limb:'',note:v.note.trim(),severity:v.severity,segments:v.segments,applied,error});
 });
}
