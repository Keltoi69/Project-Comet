// Source-specific WM adjudication. No invented attacks, targets, damage, or action costs.
import {activeWM,serialFor} from './comet-integrity.mjs';
import {npcProfileIssue,PROFILE_ATTRIBUTES} from './comet-npc-profile.mjs';
import {readForm} from './comet-form-service.mjs';
const f=a=>a?.flags?.crichtonis??{};
const e=x=>foundry.utils.escapeHTML(String(x??''));
export function sourceActionIssue(actor,source,dossierUuid){
 if(actor?.type!=='npc'||actor.pack||!actor.uuid)return 'Import an actual NPC before adjudicating.';
 if(!dossierUuid||f(actor).cometCastDossier!==dossierUuid||!source?.anchor||source.anchor!==f(actor).cometSourceAnchor)return 'Exact source dossier or anchor does not match.';
 if(source.version!==1||!['action','tactics'].includes(source.kind)||typeof source.printed!=='string'||!source.printed.trim()||!Array.isArray(source.entries)||!source.entries.length||source.entries.some(x=>typeof x!=='string'||!x.trim())||source.entries.join(source.kind==='action'?', ':'')!==source.printed)return 'Invalid source action data.';
 return '';
}
export function actionSelectionIssue(actor,source,v,profileIssue=npcProfileIssue(actor)){
 if(!v?.confirm||!v.note?.trim()||!source.entries.includes(v.entry))return 'Choose an exact printed action and provide a confirmed adjudication note.';
 if(v.mode==='manual')return '';
 if(v.mode!=='check')return 'Choose manual or coin check.';
 if(profileIssue)return profileIssue;
 if(!PROFILE_ATTRIBUTES.includes(v.attribute)||!/^\d+$/.test(String(v.difficulty))||!Number.isSafeInteger(Number(v.difficulty))||Number(v.difficulty)<1)return 'Choose an attribute and positive whole difficulty.';
 return '';
}
export async function openSourceActions(actor){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 try{
  const uuid=f(actor).cometCastDossier,dossier=uuid&&await fromUuid(uuid);
  const source=f(dossier).cometSourceActions;
  const issue=sourceActionIssue(actor,source,dossier?.uuid);
  if(issue)return ui.notifications.warn(issue+' Update the private adventure supplement or open the linked dossier.');
  const original=JSON.stringify(source),profile=npcProfileIssue(actor);
  const v=await readForm('Source action — '+actor.name,'<form><p>'+e(source.anchor)+'</p><p><strong>Printed '+e(source.kind)+':</strong> '+e(source.printed)+'</p>'+['pressure','morale','aftermath'].filter(k=>source[k]).map(k=>'<p><strong>'+e(k)+':</strong> '+e(source[k])+'</p>').join('')+'<p>'+e(profile||'Reviewed profile available. A check does not execute an attack or spend an action.')+'</p><label>Printed action / tactic<select name="entry">'+source.entries.map(x=>'<option>'+e(x)+'</option>').join('')+'</select></label><label>Resolution<select name="mode"><option value="manual">Record narrative adjudication</option>'+(!profile?'<option value="check">Attribute coin check</option>':'')+'</select></label><label>Attribute (check only)<select name="attribute">'+PROFILE_ATTRIBUTES.map(k=>'<option>'+e(k)+'</option>').join('')+'</select></label><label>Difficulty (check only)<input name="difficulty" type="number" min="1"></label><label>WM adjudication / consequences<textarea name="note"></textarea></label><label><input name="confirm" type="checkbox"> I confirm this exact NPC and source. No automatic damage, condition, loot or action expenditure.</label></form>',['entry','mode','attribute','difficulty','note','confirm'],'Adjudicate');
  if(!v)return;
  return await serialFor('source-action:'+actor.uuid,async()=>{
   if(!activeWM())throw Error('Active WasteMaster changed.');
   const actual=await fromUuid(actor.uuid),fresh=await fromUuid(uuid),s=f(fresh).cometSourceActions;
   const invalid=sourceActionIssue(actual,s,fresh?.uuid);
   if(invalid||JSON.stringify(s)!==original)throw Error(invalid||'Source changed; reopen.');
   const selection=actionSelectionIssue(actual,s,v);if(selection)throw Error(selection);
   let check=null;
   if(v.mode==='check'){
    // Standard attribute workflow preserves origin and contextual prompts and coin visuals.
    check=await actual.rollAttribute(v.attribute,{difficulty:Number(v.difficulty),label:actual.name+' — '+v.entry,context:{type:'source-action'}});
    if(!check)return ui.notifications.info('Check cancelled; nothing recorded.');
   }
   const receipt={actor:actual.uuid,dossier:uuid,anchor:s.anchor,entry:v.entry,mode:v.mode,attribute:v.mode==='check'?v.attribute:null,difficulty:v.mode==='check'?Number(v.difficulty):null,check:check?.uuid??null,note:v.note.trim(),by:game.user.id};
   await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:actual}),whisper:[game.user.id],content:'<h3>Source action adjudication</h3><p>'+e(actual.name)+' — '+e(v.entry)+'</p><p>'+e(v.note)+'</p><p>'+e(s.anchor)+'</p><p>Manual consequences only.</p>',flags:{crichtonis:{cometSourceActionReceipt:receipt}}});
  });
 }catch(error){console.error('Crichtonis | source action',error);ui.notifications.warn(String(error.message??error));}
}
export function hazardExposureIssue(plan,hazard,region,token,sceneUuid){
 if(!plan?.id||hazard?.state!=='staged'||!region?.id||region.id!==hazard.regionId||region.parent?.uuid!==sceneUuid)return 'Choose an actual staged Region in this scene.';
 const flags=f(region).cometHazard;
 if(flags?.planId!==plan.id||flags?.id!==hazard.id||Array.from(region.behaviors??[]).length)return 'Region identity or behaviors changed; review staging.';
 if(!token?.actor||token.parent?.uuid!==sceneUuid||!token.uuid)return 'Choose an actual actor token on this scene.';
 return '';
}
export async function recordHazardExposure(j,plan,scene,assertFresh){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 try{
  const hazards=plan.hazards.filter(h=>h.state==='staged'),tokens=Array.from(scene.tokens??[]).filter(t=>t.actor);
  if(!hazards.length||!tokens.length)return ui.notifications.warn('Stage a hazard Region and place an actor token first.');
  const v=await readForm('Adjudicate hazard exposure','<form><p>Choose the exact Region and token. Exposure, including level, elevation and geometry, must be confirmed by WM. This is not an automatic Region trigger.</p><label>Hazard<select name="hazard">'+hazards.map(h=>'<option value="'+e(h.id)+'">'+e(h.label)+'</option>').join('')+'</select></label><label>Token<select name="token">'+tokens.map(t=>'<option value="'+e(t.id)+'">'+e(t.name)+' — '+e(t.id)+'</option>').join('')+'</select></label></form>',['hazard','token'],'Inspect');
  if(!v)return;assertFresh(j,plan,scene);
  const h=hazards.find(x=>x.id===v.hazard),r=scene.regions.get(h?.regionId),t=scene.tokens.get(v.token);
  const issue=hazardExposureIssue(plan,h,r,t,scene.uuid);if(issue)throw Error(issue);
  const snapshot=x=>JSON.stringify(x.toObject());
  const before=[snapshot(r),snapshot(t)];
  const a=await readForm('Confirm exposure — '+h.label,'<form><p>'+e(h.source)+'</p><p>'+e(h.notes)+'</p><p>Token: '+e(t.name)+' · Elevation: '+e(t.elevation)+' · Region: '+e(r.name)+'</p><label>Actual result / consequence<textarea name="note"></textarea></label><label><input type="checkbox" name="confirm"> I confirmed actual exposure and any necessary check separately. Record only; do not change HP, conditions or movement.</label></form>',['note','confirm'],'Record exposure');
  if(!a?.confirm||!a.note?.trim())return;
  assertFresh(j,plan,scene);
  const actualRegion=scene.regions.get(r.id),actualToken=scene.tokens.get(t.id);
  const stale=hazardExposureIssue(plan,h,actualRegion,actualToken,scene.uuid);
  if(!activeWM()||stale||snapshot(actualRegion)!==before[0]||snapshot(actualToken)!==before[1])throw Error(stale||'Exposure evidence changed; reopen.');
  const receipt={plan:plan.id,hazard:h.id,region:actualRegion.uuid,token:actualToken.uuid,actor:actualToken.actor.uuid,source:h.source,note:a.note.trim(),by:game.user.id};
  await ChatMessage.create({whisper:[game.user.id],content:'<h3>Hazard exposure adjudication</h3><p>'+e(h.label)+' — '+e(actualToken.name)+'</p><p>'+e(a.note)+'</p><p>'+e(h.source)+'</p>',flags:{crichtonis:{cometHazardExposureReceipt:receipt}}});
 }catch(error){console.error('Crichtonis | hazard exposure',error);ui.notifications.warn(String(error.message??error));}
}
