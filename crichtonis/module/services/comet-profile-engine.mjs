import {affinityConditionOptions,applyAffinityCondition} from './comet-affinity-conditions.mjs';
import {prepareAffinityArea,verifyAreaPlan,selectedGeometryIssue,areaShape} from './comet-affinity-geometry.mjs';
import {affinityLimits,validateAffinityMeasures} from '../data/comet-v35-affinity-limits.mjs';
import {dayLedger,exactDamageProfile,validateDamageEntries,isInstalledDraft,draftCode,heartTier} from './comet-v35-effects.mjs';
import {gemSocketCapacity,v35CheckOutcome} from './comet-v35-contract.mjs';
import {disruptionIssue} from './comet-special-effects.mjs';
import {combatParticipantsIssue} from './comet-combat-target.mjs';
import {receiptFor} from '../ui/comet-coin-renderer.mjs';
import {guidedCommitIssue,unresolvedGuidedReceipts} from './comet-guided-receipts.mjs';
import {itemDenied,serialFor,activeWM} from './comet-integrity.mjs';
// Central source identity and activation routing. Unknown or incompletely quantified profiles never fall through to generic attack formulas.
import {ABILITY_PROFILES} from '../data/comet-profile-catalog.mjs';
import {CometRoundService} from './comet-round-service.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
const attributes=['mind','power','resistance','precision','tact'];
export const normalizedProfileName=name=>String(name??'').trim();
const index=new Map();
for(const p of Object.values(ABILITY_PROFILES)){
 const k=p.type+':'+normalizedProfileName(p.name);const old=index.get(k)??[];old.push(p);index.set(k,old);
}
const denied=itemDenied;
const owned=(a,id)=>a?.items?.get?.(id)??a?.items?.find?.(i=>i.id===id);
const f=i=>i?.flags?.crichtonis??{};
// D173–175 apply only to a source-identified Lauriencian Multitool, never every ordinary Multi-tool.
export function multitoolProfile(host,gem,context){
 if(context!=='toolUse'||!host||!gem)return null;
 const named=/^Lauriencian Multi[- ]?tool$/i.test(String(host.name??'').trim());
 const confirmed=host.flags?.crichtonis?.cometLauriencianMultitool===true&&!!host.system?.sourcePageRef;
 if(!named&&!confirmed)return null;
 const element=String(gem.system?.gemType??'').trim().toLowerCase();
 return ({
 sulfur:{decision:'D173',label:'Noxious gas utility',guidance:'Confirm actual exposed area and any source-supported condition/Resistance if contested. No default HP, gas attack or inferred range.'},
 phosphorus:{decision:'D174',label:'Cutting utility',guidance:'Confirm material, actual difficulty and time; about one foot unless a better Gem/tool is documented. No automatic unlock or default HP.'},
 selenium:{decision:'D175',label:'Directed light suppression',guidance:'Confirm direction, area and actual duration. No automatic Blinded, stealth bonus or damage.'}
 })[element]??null;
}
export function catalogProfile(item,actor=item?.actor,seen=new Set()){
 if(!item||seen.has(item))return null;
 seen=new Set([...seen,item]);
 const flags=f(item),parentId=flags.progressionSourceItemId||flags.sourceItemId;
 if(flags.gemGranted){
  const gem=owned(actor,flags.gemId),host=owned(actor,flags.hostItemId);
  const installed=host?.system?.embeddedGems?.includes(gem?.id)||host?.system?.installedUpgrades?.some(r=>r.ownedItemId===gem?.id||String(r.ownedItemUuid??'').split('.').pop()===gem?.id);
  const hs=host?.system??{};
  const active=hs.activeSocketedEffects===true||hs.equipped===true||hs.installed===true||['active','operational','installed'].includes(String(hs.functionalStatus||hs.inventoryState||'').toLowerCase());
  if(denied(gem)||denied(host)||gem.system?.encapsulated===true||((hs.embeddedGems??[]).includes(gem?.id)&&(hs.embeddedGems??[]).length>gemSocketCapacity(host))||!installed||!active||(Number(host?.getFlag?.('crichtonis','maxItemHealth')??hs.itemHealthMax??hs.maxItemHealth??0)>0&&Number(hs.itemHealth)===0))return {id:'invalid-gem-link',name:item.name,route:'blocked',reason:'The exact active host and its socketed Gem are required.'};
  const p=catalogProfile(gem,actor,seen),ctx=flags.contextKey;
  if(!p?.contexts?.includes(ctx)||!gem.system?.contextualGemEffects?.[ctx])return {id:p?.id??'unknown-gem',name:item.name,route:'blocked',reason:'The exact Gem/host context is not documented; review with WM.'};
  const special=multitoolProfile(host,gem,ctx);
  return {...p,id:p.id+':'+ctx+':'+String(flags.mode??'context'),name:item.name,sourceItem:gem,host,context:ctx,route:'guided',status:'WM-confirmed',...(special?{...special,utility:true,source:'CR T76; GB T33',activation:{...p.activation,actionType:'action'}}:{})};
 }
 if(flags.progressionLinkedItem||flags.sourceItemName&&parentId){
  const parent=owned(actor,parentId);
  if(denied(parent)||parent===item)return {id:'invalid-linked-source',name:item.name,route:'blocked',reason:'The owned parent ability is missing, inactive or pending.'};
  // Generated actions retain the parent's source/tier. Never use their generic placeholder damage.
  const p=catalogProfile(parent,actor,seen);
  if(!p||p.route==='blocked')return {id:'unverified-linked-source',name:item.name,route:'blocked',reason:'The linked source profile cannot be validated.'};
  const sourceRoute=['mutation','psychic-vampirism','creature','passive','reference'].includes(p.route)?p.route:'guided';
  return {...p,name:item.name,sourceItem:parent,route:sourceRoute};
 }
 const pack=item.pack??actor?.pack;
 const sourceId=pack?(actor?.pack?pack+'.'+actor.id+'.'+item.id:pack+'.'+item.id):null;
 const id=sourceId??flags.cometProfileId,exact=ABILITY_PROFILES[id];
 // A stale copied profile flag cannot silently apply a previous tier.
 const candidates=index.get(item.type+':'+normalizedProfileName(item.name))??[];
 const p=exact?.type===item.type&&normalizedProfileName(exact?.name)===normalizedProfileName(item.name)?exact:candidates.length===1?candidates[0]:null;
 if(p)return {...p,sourceItem:item};
 if(flags.cometSpecialDecision)return {id:'decision:'+flags.cometSpecialDecision,name:item.name,route:['D159','D161','D163','D165','D167','D168','D172'].includes(flags.cometSpecialDecision)?'creature':'guided',sourceItem:item,decision:flags.cometSpecialDecision};
 if(flags.cometNatural)return {id:'natural:'+item.id,name:item.name,route:'natural',sourceItem:item};
 return null;
}
export function abilityRoute(item,actor){
 if(item?.flags?.crichtonis?.v35UpgradeDraft==='AU-V35-08')return {route:'blocked',reason:'Unapproved Social Network Matrix; reconcile the owned record with the WasteMaster.'};
 if(item?.type==='toilerAffinity'&&item.system?.affinity?.parentRecord&&Number(item.system.affinity.usesPerDay)===0)return {route:'reference',reason:'Immature affinity cannot activate before maturity.'};
 if(item?.flags?.crichtonis?.toilerShard)return {route:'reference',reason:'Use the linked Toiler affinity; the body shard is not an independent activation.'};
 if(item?.type==='toilerAffinity'&&item.system?.referenceOnly)return {route:'reference',reason:'Archived expression; use the single affinity parent.'};
 if(draftCode(item)&&!isInstalledDraft(item,draftCode(item)))return {route:'blocked',reason:'Install this draft augmentation before use.'};
 if(denied(item)||item.system?.referenceOnly===true&&item.type==='weapon')return {route:'blocked',reason:'Pending, disabled or reference-only item.'};
 const p=catalogProfile(item,actor);
 const problem=[item,p?.sourceItem,p?.host].filter(Boolean).map(i=>disruptionIssue(actor,i,globalThis.game?.combat?.id)).find(Boolean);
 if(problem)return {route:'blocked',reason:problem};
 if(item.type==='action'&&/passive|reference/i.test(item.system?.actionClassification??''))return {...(p??{id:'custom:'+String(item.uuid??item.id),sourceItem:item}),route:p?.route==='passive'?'passive':'reference',name:item.name};
 if(p?.route==='gem-context')return {...p,route:'reference',reason:'Use the documented Gem workbench or an active host’s generated contextual ability.'};
 if(p)return p;
 const type=item?.type;
 if(['mutation','psypower','gem','augmentation','toilerAffinity','action','synapsearm','weapon','mountModule','spellbrand','printPlate','gear','tool','feat'].includes(type))return {id:'custom:'+String(item.uuid??item.id),name:item.name,sourceItem:item,source:item.system?.sourcePageRef??'WM-authored local record',route:'guided',status:'WM-confirmed'};
 return {route:'legacy',name:item?.name};
}
const e=x=>foundry.utils.escapeHTML(String(x??''));
function currentCorruption(actor){return Number(actor.system?.resources?.corruption??0)}
function attemptCost(item){
 const n=Number(item?.system?.corruptionCost??0);
 return Number.isFinite(n)&&n>0?n:0;
}
const targetIds=()=>Array.from(game.user.targets??[]).map(t=>t.document?.uuid??t.actor?.uuid).filter(Boolean);
const busy=new Set();
export class CometProfileEngine {
 static describe(item,actor){return abilityRoute(item,actor)}
 static async request(actor,item,p){
  if(actor.isOwner===false)return ui.notifications.warn('You do not own this actor.');
  if(!await confirmCricDialog({title:'Request WasteMaster resolution',content:'<p>Send a private request for '+e(item.name)+'? No resources or actions are spent.</p>'}))return null;
  const users=Array.from(game.users??[]).filter(u=>u.isGM).map(u=>u.id);
  if(!users.length)return ui.notifications.warn('No WasteMaster recipient.');
  return ChatMessage.create({whisper:users,content:'<p>Ability request: '+e(actor.name)+' — '+e(item.name)+'. WM revalidates target and eligibility.</p>',flags:{crichtonis:{cometAbilityRequest:{actorUuid:actor.uuid,itemId:item.id,targets:targetIds(),profile:p.id,requestedBy:game.user.id,status:'pending'}}}});
 }
 static async guided(actor,item,p){
  if(!actor||actor.isOwner===false&&!game.user?.isGM)return null;
  if(!game.user?.isGM)return this.request(actor,item,p);
  if(!activeWM())return ui.notifications.warn('Only the active WasteMaster resolves guided profiles.');
  const parent=p.sourceItem??item;
  const key=actor.uuid+':'+(parent.id??item.id);if(busy.has(key))return ui.notifications.warn('This profile is already being resolved.');busy.add(key);
  try{
   const limits=parent.type==='toilerAffinity'?affinityLimits(parent):null;
   if(parent.type==='toilerAffinity'&&Number(parent.system.affinity?.usesPerDay)===0)return ui.notifications.warn('No affinity activations before maturity.');
   const areaPlan=limits&&areaShape(limits)?await prepareAffinityArea(actor,limits):null;
   const targets=Array.from(game.user.targets??[]).map(t=>t.actor).filter(Boolean),selectedTokens=targetIds().sort();
   if(parent.type==='toilerAffinity'){
    if(actor.items.filter(i=>i.type==='toilerAffinity').length!==1)return ui.notifications.warn('Reconcile multiple affinity items before activation.');
    const {dayEventId}=await import('./comet-calendar-service.mjs');
    const day=dayEventId();
    await serialFor('ability:'+actor.uuid,async()=>{const next=dayLedger(parent.system.affinity,day);if(next.lastResetDay!==parent.system.affinity.lastResetDay||next.usesSpent!==parent.system.affinity.usesSpent)await parent.update({'system.affinity.lastResetDay':next.lastResetDay,'system.affinity.usesSpent':next.usesSpent});});
   }
   const s=parent.system??{},ctx=p.context?s.contextualGemEffects?.[p.context]:null;
   const ref=ctx?[ctx.suggestedEffect,ctx.offensiveEffect,ctx.defensiveEffect,ctx.actionProfile?.duration].filter(Boolean).join(' | '):[s.description,s.automation?.output,s.notes].filter(Boolean).join(' | ')||'Consult the canonical source.';
   const sourceText=String([p.guidance,p.utility?'Use the approved host-specific utility; generic contextual damage and condition suggestions do not apply.':ref].filter(Boolean).join(' | ')).replace(/<[^>]*>/g,' ').slice(0,6000);
   if((p.decision==='D176'||/^Cryokinesis \(Tier 2\)$/i.test(parent.name))&&await confirmCricDialog({title:'Cryokinesis — D176',content:'<p>Use this approved tier to create temporary ice cover? Cancel continues to its other source-specific guided effects.</p>'})){
    const {CometCoverService}=await import('./comet-cover-service.mjs');
    if(!await confirmCricDialog({title:'Cryokinesis — D176',content:'<p>Confirm this exact tier, successful eligible creation, all applicable costs, physical size, and exposure. No preset HP or Block.</p>'}))return null;
    return CometCoverService.openDialog(null,{temporarySource:parent.uuid,authorize:async()=>await CometRoundService.commitMain(actor,'Cryokinesis ice cover')&&await actor.payItemActivationCost(parent)});
   }
   const bio=p.decision==='D177'||/bioelectric command/i.test(parent.name);
   if(bio&&(targets.length!==1||!await confirmCricDialog({title:'Bioelectric Command — D177',content:'<p>Confirm the exact source tier and one target with eligible biological nerves or an explicitly compatible cybernetic interface. No generic control of an unrelated machine.</p>'})))return null;
   const main=p.utility===true||String(p.activation?.actionType??p.resolution?.activationMode??'').toLowerCase()==='action'||s.activation?.actionCost==='main';
   const cost=attemptCost(parent),uses=parent.type==='toilerAffinity'?Number(s.affinity?.usesPerDay??0):0,spent=parent.type==='toilerAffinity'?Number(s.affinity?.usesSpent??0):0;
   if(!Number.isSafeInteger(uses)||uses<0||!Number.isSafeInteger(spent)||spent<0)return ui.notifications.warn('Invalid source use limit.');
   if(parent.type==='toilerAffinity'&&(uses===0||spent>=uses))return ui.notifications.warn('No affinity uses remain.');
   const heart=heartTier(parent)>=2&&!!game.combat?.started&&game.combat.combatants?.some(c=>c.actor?.uuid===actor.uuid);
   const damage=exactDamageProfile(parent),heal=isInstalledDraft(parent,'AU-V35-02')&&!!game.combat?.started;
   const encounter=game.combat?.id??'',round=game.combat?.round,day=s.affinity?.lastResetDay??'';
   const limbOptions=a=>Object.keys(a?.system?.limbs??{}).filter(k=>k!=='handsFeet').map(k=>'<option value="'+e(k)+'">'+e(k)+'</option>').join('');
   const typedFields=(damage&&targets.length>0&&targets.length<=damage.limit&&new Set(targets.map(t=>t.uuid)).size===targets.length)?'<fieldset><legend>Exact source HP consequence</legend><label><input type="checkbox" name="typedDamage"> Apply confirmed net HP loss (0–'+damage.max+' '+e(damage.type)+' per eligible target). Resolve all dodges, blocks, armor, resistance and cover first. Narrative alternative if unchecked.</label>'+targets.map((t,i)=>'<p>'+e(t.name)+'</p><select name="limb'+i+'">'+limbOptions(t)+'</select><input type="number" min="0" max="'+damage.max+'" step="1" name="hp'+i+'" value="0">').join('')+'</fieldset>':'';
   const heartFields=heart?'<label><input type="checkbox" name="heartSurge"> Activate Synthetic Heart surge for the current round; once per encounter; no main action.</label><label>Surge timing<select name="heartTiming"><option value="quick">Quick interaction on own turn</option><option value="reaction">Reaction immediately before physical check</option></select></label><label><input type="checkbox" name="heartReactionConfirmed"> Confirm this reaction immediately precedes an eligible physical Power or Resistance check</label>':'';
   const healFields=heal?'<fieldset><legend>Provisional Biosynthetic Core</legend><label><input type="checkbox" name="typedHeal"> Restore 2 HP to one eligible existing limb of wearer (once this encounter). Do not use for missing limb, death or zero torso.</label><select name="healLimb">'+limbOptions(actor)+'</select></fieldset>':'';
   const modeRefs=parent.type==='toilerAffinity'?Object.entries(s.affinity?.modeProfiles??{}).map(([mode,info])=>'<p><strong>'+e(mode)+' reference (only when consistent with exact tier):</strong> '+e(info.text)+'</p>').join(''):'';
   const modeFields=parent.type==='toilerAffinity'?modeRefs+'<label>Expression<select name="expression"><option value="utility">Utility / narrative</option><option value="offensive">Offensive</option><option value="defensive">Defensive</option></select></label>':'';
   const utilityFields=p.utility?'<p><strong>'+e(p.label)+'</strong></p><label>Actual area / material / direction<input name="utilityTarget"></label><label>Confirmed range / duration / time<input name="utilityTime"></label><label><input type="checkbox" name="utilityConfirmed"> Confirm physical source-specific limits and no inferred damage</label>':'';
   const limitFields=limits?'<fieldset><legend>Core v3.5 canonical affinity limits</legend><p>'+e(limits.application+' — '+limits.shape+'; '+limits.duration+'; '+limits.impact+'; '+limits.alternatives)+'</p>'+(areaShape(limits)&&!areaPlan?'<p>For board area targeting, select the exact caster and one center/direction anchor before opening the ability (self-centered bursts need no anchor). Otherwise use WM alternate.</p>':'')+'<label>Application<select name="scope"><option value="principal">Principal quantified effect</option><option value="alternate">Other source-specific WM adjudication</option></select></label>'+[['reach','Distance (ft)'],['extent','Extent (ft)'],['angle','Full angle (degrees)'],['mass','Mass (lb)'],['volume','Liquid (gal)']].filter(([k])=>limits[k]!==null).map(([k,label])=>'<label>'+e(label)+' (maximum '+e(limits[k])+')<input type="number" name="'+k+'" min="0" max="'+limits[k]+'" step="any" '+(areaPlan?.measure?.[k]!==undefined?'value="'+areaPlan.measure[k]+'" readonly':'')+'></label>').join('')+'<p>Opposition when applicable: '+e(limits.resistance)+'</p><label>Alternate scope and eligibility<input name="alternate"></label></fieldset>':'';
   const v=await readForm('Resolve source ability — '+item.name,'<form><p><strong>'+e(p.source)+' '+e(p.decision)+'</strong></p><p>'+e(sourceText)+'</p><p>Selected targets: '+e(targets.map(t=>t.name).join(', ')||'none')+'. Confirm eligibility, range, host, shielding and applicable canon. No inferred damage/status.</p>'+utilityFields+modeFields+limitFields+typedFields+healFields+heartFields+'<label><input name="eligible" type="checkbox"> Confirm exact source, prerequisites and targets</label><label>Resolution<select name="mode"><option value="manual">WM adjudication (no automatic check)</option><option value="check">Confirmed coin check</option><option value="contest">Confirmed opposed coin check (each eligible area target)</option></select></label><label>Attribute<select name="attribute">'+attributes.map(a=>'<option>'+a+'</option>').join('')+'</select></label><label>Opposed attribute<select name="defense">'+attributes.map(a=>'<option>'+a+'</option>').join('')+'</select></label><label>Canonical difficulty<input name="difficulty" type="number" min="1"></label><label>Applicable skill rank (0–3)<input name="rank" type="number" min="0" max="3" value="0"></label><label>Defender applicable skill rank (0–3)<input name="drank" type="number" min="0" max="3" value="0"></label><label><input name="main" type="checkbox" '+(main?'checked disabled':'')+'> This is a main action</label><p>Documented corruption cost: '+e(cost)+'. Other explicit costs must be handled by WM; this does not spend Dynamic Power as a universal reserve.</p><label><input name="costConfirmed" type="checkbox"> Confirm all applicable costs and their timing; other costs accounted for separately</label><label>Source-specific consequence on success / manual resolution<textarea name="consequence"></textarea></label></form>',['eligible','mode','attribute','defense','difficulty','rank','drank','main','costConfirmed','consequence','utilityTarget','utilityTime','utilityConfirmed','expression','typedDamage','typedHeal','healLimb','heartSurge','heartTiming','heartReactionConfirmed','scope','alternate','reach','extent','angle','mass','volume',...targets.flatMap((t,i)=>['limb'+i,'hp'+i])]);
   if(!v?.eligible||!v.costConfirmed||!v.consequence.trim()||p.utility&&(!v.utilityConfirmed||!v.utilityTarget?.trim()||!v.utilityTime?.trim()))return null;
   const measure=limits?validateAffinityMeasures(limits,v):null;
   if(measure?.issue)return ui.notifications.warn(measure.issue);
   const geometryIssue=()=>measure?.scope==='principal'&&targets.length?(areaPlan?verifyAreaPlan(actor,areaPlan,measure):selectedGeometryIssue(actor,limits,measure)):'';
   if(geometryIssue())return ui.notifications.warn(geometryIssue());
   if(measure?.scope==='alternate'&&v.typedDamage)return ui.notifications.warn('Alternate applications are WM-adjudicated; no automatic typed damage.');
   if(measure?.scope==='principal'&&v.mode==='contest'&&limits.resistance!=='WM')v.defense=limits.resistance.toLowerCase();
   const areaContest=!!(areaPlan&&measure?.scope==='principal'&&v.mode==='contest'&&targets.length>1&&targets.length<=12&&new Set(targets.map(t=>t.uuid)).size===targets.length);
   const entries=v.typedDamage?targets.map((t,i)=>({uuid:t.uuid,limb:v['limb'+i],damage:Number(v['hp'+i])})):null;
   if(entries&&(!typedFields||!validateDamageEntries(damage,entries)||entries.some((x,i)=>!targets[i].system?.limbs?.[x.limb]||combatParticipantsIssue(actor,[targets[i]],x.limb,{damage:true}))||parent.type==='toilerAffinity'&&v.expression!=='offensive'))return ui.notifications.warn('Invalid source damage or target; no resources spent.');
   if(v.heartSurge&&(!heart||actor.flags?.crichtonis?.v35HeartSurge?.combat===encounter))return ui.notifications.warn('Surge is not eligible or has already been used.');
   if(v.heartSurge&&(!['quick','reaction'].includes(v.heartTiming)||v.mode!=='manual'||v.typedDamage||v.typedHeal||(v.heartTiming==='quick'&&game.combat?.combatant?.actor?.uuid!==actor.uuid||v.heartTiming==='reaction'&&!v.heartReactionConfirmed)))return ui.notifications.warn('Choose quick interaction on own turn or reaction before physical check; do not combine surge with another effect.');
   if(v.typedHeal&&(!heal||!actor.system?.limbs?.[v.healLimb]||actor.system.limbs[v.healLimb].hp<=0||actor.system?.combat?.dying||actor.system?.limbs?.[v.healLimb]?.max<=0))return ui.notifications.warn('Invalid eligible healing target; no resources spent.');
   if(bio){if(v.mode==='manual')return ui.notifications.warn('Use the exact tier-specific Precision check or opposed check.');v.attribute='precision';}
   const diff=Number(v.difficulty),rank=Number(v.rank),drank=Number(v.drank);
   if(!attributes.includes(v.attribute)||!attributes.includes(v.defense)||!['check','contest','manual'].includes(v.mode)||![rank,drank].every(x=>Number.isInteger(x)&&x>=0&&x<=3)||v.mode!=='manual'&&(!Number.isInteger(diff)||diff<1)||v.mode==='contest'&&(!areaContest&&targets.length!==1||targets.some(t=>t.uuid===actor.uuid)))return ui.notifications.warn('Invalid confirmed check or target.');
   return await serialFor('ability:'+actor.uuid,async()=>{
   // Final preflight after dialog: never spend on cancellation or invalid source.
   const preflight=()=>geometryIssue()||guidedCommitIssue({profile:p.id,targets:selectedTokens,cost,limit:uses},{activeWM:activeWM(),owned:!!owned(actor,item.id)&&!!owned(actor,parent.id)&&!denied(owned(actor,parent.id))&&abilityRoute(owned(actor,item.id),actor).route!=='blocked',profile:abilityRoute(owned(actor,item.id),actor).id,targets:targetIds().sort(),cost:attemptCost(owned(actor,parent.id)),limit:parent.type==='toilerAffinity'?Number(owned(actor,parent.id)?.system?.affinity?.usesPerDay??0):0,spent:parent.type==='toilerAffinity'?Number(owned(actor,parent.id)?.system?.affinity?.usesSpent??0):0,corruption:currentCorruption(actor)});
   const problem=preflight();if(problem)return ui.notifications.warn(problem);
   if(parent.type==='toilerAffinity'){const {dayEventId}=await import('./comet-calendar-service.mjs');if(dayLedger(parent.system.affinity,dayEventId()).lastResetDay!==day)return ui.notifications.warn('Campaign day changed; reopen the ability.');}
   if((v.typedHeal||v.heartSurge)&&game.combat?.id!==encounter||v.heartSurge&&game.combat?.round!==round)return ui.notifications.warn('Encounter changed. Reopen the ability.');
   if(v.mode!=='manual'){const issue=combatParticipantsIssue(actor,v.mode==='contest'?targets:[],'torso',{damage:false});if(issue)return ui.notifications.warn(issue);}
   if(parent.type==='toilerAffinity'&&uses>0&&Number(parent.system?.affinity?.usesSpent??0)>=uses)return ui.notifications.warn('No affinity uses remain.');
   const journal=await CometCampaignService.campaignJournal();
   if(unresolvedGuidedReceipts(journal.getFlag('crichtonis','cometAbilityReceipts'),actor.uuid).length)return ui.notifications.warn('An unresolved guided ability receipt exists. Use WasteMaster Tools → Guided ability reconciliation.');
   const finalProblem=preflight();if(finalProblem)return ui.notifications.warn(finalProblem);
   if(v.typedHeal&&Object.values(journal.getFlag('crichtonis','cometAbilityReceipts')??{}).some(r=>r.actor===actor.uuid&&r.typedHeal?.encounter===encounter&&r.typedHeal?.item===parent.id&&r.state!=='declined'&&r.success!==false))return ui.notifications.warn('Biosynthetic Core healing already used in this encounter.');
   const id=foundry.utils.randomID();
   const receipt={id,profile:p.id,actor:actor.uuid,item:parent.uuid,targets:targets.map(t=>t.uuid),source:p.source,decision:p.decision,mode:v.mode,consequence:v.consequence,utility:p.utility?{target:v.utilityTarget,time:v.utilityTime,decision:p.decision}:null,by:game.user.id,time:Date.now(),state:'committing',expression:v.expression||null,typedDamage:entries,typedHeal:v.typedHeal?{encounter,item:parent.id,limb:v.healLimb}:null,targetTokens:selectedTokens,affinityMeasures:measure,affinityBoard:areaPlan?{anchorId:areaPlan.anchorId,targets:areaPlan.ids,fingerprint:areaPlan.fingerprint}:null,heartTiming:v.heartSurge?v.heartTiming:null,costPlan:{main:!v.heartSurge&&!!(main||v.main||v.typedHeal),corruption:cost,affinityLimit:uses},steps:{}};
   const log=()=>serialFor('ability-receipts:'+journal.uuid,()=>journal.setFlag('crichtonis','cometAbilityReceipts',{...(journal.getFlag('crichtonis','cometAbilityReceipts')??{}),[id]:{...receipt}}));
   await log();
   try{
    const changed=preflight();if(changed){receipt.state='declined';receipt.error=changed;await log();return ui.notifications.warn(changed);}
    if(!v.heartSurge&&(main||v.main||v.typedHeal)){receipt.steps.main='prepared';await log();if(!await CometRoundService.commitMain(actor,'Ability: '+item.name)){receipt.state='declined';receipt.steps.main='declined';await log();return null;}receipt.steps.main='confirmed';await log();}
    const afterAction=preflight();if(afterAction)throw Error(afterAction+' Review any committed main action.');
    // D60: explicit attempt corrosion is paid once. No universal cost or success-only assumption.
    if(cost>0){const before=currentCorruption(actor),after=before+cost;receipt.steps.corruption={state:'prepared',before,after};await log();await actor.update({'system.resources.corruption':after});if(currentCorruption(actor)!==after)throw Error('Corruption readback differs.');receipt.steps.corruption.state='confirmed';await log();}
    if(parent.type==='toilerAffinity'&&uses>0){if(!activeWM())throw Error('Active WasteMaster changed before daily use.');const live=owned(actor,parent.id);if(!live||denied(live)||Number(live.system?.affinity?.usesPerDay)!==uses)throw Error('Affinity source changed during activation.');const before=Number(live.system?.affinity?.usesSpent??0),after=before+1;if(after>uses)throw Error('Daily uses exhausted.');receipt.steps.affinity={state:'prepared',before,after};await log();await live.update({'system.affinity.usesSpent':after});if(Number(live.system?.affinity?.usesSpent)!==after)throw Error('Affinity use readback differs.');receipt.steps.affinity.state='confirmed';await log();}
    if(!activeWM())throw Error('Active WasteMaster changed before resolving the check.');
    let roll=null,def=null,success=null;const opposed=[];
    if(v.mode!=='manual'){
     roll=actor.flipCheck(v.attribute,diff,rank,{forceFlip:v.mode==='contest',context:{type:'action',item:parent,forceFlip:v.mode==='contest'}});
     success=v35CheckOutcome(roll);
     if(v.mode==='contest'){
      for(const target of targets){
       if(!activeWM()||geometryIssue())throw Error('Area geometry or active WasteMaster changed during opposition.');
       const check=target.flipCheck(v.defense,1,drank,{forceFlip:true});
       let won=v35CheckOutcome(roll,check);
       if(roll.successes===check.successes&&roll.pass===true)won=await confirmCricDialog({title:'Tied contest — '+target.name,content:'<p>WM confirms the source-specific tie favors the initiator?</p>'});
       opposed.push({uuid:target.uuid,check,success:won});
      }
      def=opposed[0]?.check??null;success=opposed.some(r=>r.success);
      receipt.opposed=opposed.map(r=>({uuid:r.uuid,success:r.success,successes:r.check.successes,attribute:v.defense}));await log();
     }
    }
    if((success===true||success===null)&&(s.combatProfile?.requiresConcentration||s.automation?.requiresConcentration)){
     if(await confirmCricDialog({title:'Concentration',content:'<p>Confirm this successfully activated effect replaces existing concentration, if any. Cancel preserves existing concentration.</p>'})){if(!activeWM())throw Error('Active WasteMaster changed before concentration.');await actor.startConcentration?.(parent);receipt.steps.concentration='confirmed';await log();}
    }
    if((success===true||success===null)&&v.heartSurge){
     if(!activeWM()||game.combat?.id!==encounter||game.combat?.round!==round||v.heartTiming==='quick'&&game.combat?.combatant?.actor?.uuid!==actor.uuid||heartTier(owned(actor,parent.id))<2||actor.flags?.crichtonis?.v35HeartSurge?.combat===encounter)throw Error('Surge source or encounter changed.');
     receipt.steps.heartSurge='prepared';await log();await actor.setFlag('crichtonis','v35HeartSurge',{combat:encounter,round:game.combat.round,item:parent.id,timing:v.heartTiming});receipt.steps.heartSurge='confirmed';await log();
    }
    if((success===true||success===null)&&entries){
     if(!activeWM()||JSON.stringify(targetIds().sort())!==JSON.stringify(selectedTokens)||geometryIssue())throw Error('Target selection, board position or active WasteMaster changed before damage.');
     for(let i=0;i<entries.length;i++){const x=entries[i],t=targets[i];if(t.uuid!==x.uuid||!t.system?.limbs?.[x.limb]||combatParticipantsIssue(actor,[t],x.limb,{damage:true}))throw Error('Damage target changed.');
      if(x.damage===0||v.mode==='contest'&&!opposed.some(r=>r.uuid===t.uuid&&r.success))continue;
      receipt.steps['damage'+i]={state:'prepared',actor:x.uuid,limb:x.limb,before:t.system.limbs[x.limb].hp,amount:x.damage};await log();
      const actual=await t.applyDamageToLimb(x.limb,x.damage,{source:parent,damageType:damage.type,cometAttack:true,skipDamageCondition:true});
      if(!actual)throw Error('Damage was not committed.');
      receipt.steps['damage'+i].state='confirmed';receipt.steps['damage'+i].loss=actual.loss;await log();
     }
    }
    if((success===true||success===null)&&v.typedHeal){
     if(!activeWM()||game.combat?.id!==encounter||!isInstalledDraft(owned(actor,parent.id),'AU-V35-02')||!actor.system?.limbs?.[v.healLimb]||actor.system.limbs[v.healLimb].hp<=0||actor.system?.combat?.dying)throw Error('Core healing source changed.');
     const before=actor.system.limbs[v.healLimb].hp;receipt.steps.heal={state:'prepared',before,limb:v.healLimb};await log();await actor.restoreLimbHealth(v.healLimb,2);receipt.steps.heal.state='confirmed';receipt.steps.heal.after=actor.system.limbs[v.healLimb].hp;await log();
    }
    if((success===true||success===null)&&parent.type==='toilerAffinity'&&measure?.scope==='principal'&&!v.typedHeal){
     const options=affinityConditionOptions(parent).filter(o=>o.rounds===null||game.combat?.started&&game.combat.id===encounter&&game.combat.round===round);
     const eligible=targets.filter(t=>v.mode!=='contest'||opposed.some(o=>o.uuid===t.uuid&&o.success));
     if(options.length&&eligible.length){
      for(const target of eligible){
       const cond=await readForm('Source condition — '+target.name,'<form><p>Choose only one condition from this exact affinity tier, after confirming eligibility and defenses. Treatment, leaving an area and dispersal remain WM-managed.</p><label>Condition<select name="condition"><option value="">None</option>'+options.map(o=>'<option value="'+e(o.status)+'">'+e(o.status)+(o.rounds===null?' (source condition clock)':' (maximum '+o.rounds+' round boundary)')+'</option>').join('')+'</select></label><label><input type="checkbox" name="confirm"> Confirm this source-supported consequence</label></form>',['condition','confirm']);
       const option=options.find(o=>o.status===cond?.condition);
       if(!cond?.confirm||!option)continue;
       if(!activeWM()||geometryIssue()||JSON.stringify(targetIds().sort())!==JSON.stringify(selectedTokens)||option.rounds!==null&&(game.combat?.id!==encounter||game.combat?.round!==round))throw Error('Board, target, encounter or active WasteMaster changed before condition.');
       const step='condition'+eligible.indexOf(target);receipt.steps[step]={state:'prepared',target:target.uuid,status:option.status};await log();
       const effect=await applyAffinityCondition(actor,target,parent,option,id,game.combat);
       if(!effect)throw Error('Source condition was not created.');
       receipt.steps[step]={...receipt.steps[step],state:'confirmed',effect:effect.uuid};await log();
      }
     }
    }
    if((success===true||success===null)&&parent.type!=='toilerAffinity'&&targets.length===1&&!v.typedHeal&&(!p.utility||p.decision==='D173')){
     const statuses=Array.from(CONFIG.statusEffects??[]).filter(st=>st.id?.startsWith('crichtonis.'));
     const cond=await readForm('Resolve documented consequence','<form><p>Only apply an existing condition where the exact approved source effect supports it. No automatic damage, stun, forced movement or extra actions.</p><label>Condition<select name="condition"><option value="">No condition / WM narrative</option>'+statuses.map(st=>'<option value="'+e(st.id)+'">'+e(st.name??st.id)+'</option>').join('')+'</select></label><label><input name="confirm" type="checkbox"> Confirm this specific condition is allowed by the source and applies to the target</label></form>',['condition','confirm']);
     if(cond?.confirm&&statuses.some(st=>st.id===cond.condition)){if(!activeWM()||JSON.stringify(targetIds().sort())!==JSON.stringify(selectedTokens)||geometryIssue())throw Error('Target tokens, board position or WasteMaster changed before consequence.');const {CrichtonisConditionEngine}=await import('./condition-engine.mjs');await CrichtonisConditionEngine.apply(targets[0],cond.condition,{source:parent.name,noClock:true});receipt.consequenceApplied=cond.condition;}
    }
    Object.assign(receipt,{state:'resolved',success,successes:roll?.successes??null,opposedSuccesses:def?.successes??null,corruptionCost:cost,consequenceApplied:receipt.consequenceApplied??false});
    await log();
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:'<p>'+e(item.name)+': '+(success===null?'WM adjudicated':success?'Successful coin check':'Failed/resisted coin check')+(roll?' — '+roll.successes+' successes'+(def?' vs '+def.successes:''):'')+'. '+(entries||v.typedHeal?'Typed consequence recorded; other effects remain WM-resolved.':'Exact consequences remain WM-resolved.')+'</p>',flags:{crichtonis:{cometAbilityReceipt:id,coinVisualReceipt:receiptFor(roll,item.name),coinDefenseReceipts:opposed.map(r=>receiptFor(r.check,'Opposed check')).filter(Boolean)}}});
    return receipt;
   }catch(err){receipt.state='needs-reconciliation';receipt.error=String(err.message??err);await log();throw err;}
   });
  }finally{busy.delete(key);}
 }
 static async describeDialog(actor){
  const rows=Array.from(actor.items??[]).map(i=>({i,p:abilityRoute(i,actor)})).filter(r=>r.p.route!=='legacy');
  const v=await readForm('Ability registry — '+actor.name,'<form><p>Source routes, not a universal damage list. WM resolves manual profiles.</p><label>Ability<select name="item">'+rows.map(({i,p})=>'<option value="'+e(i.id)+'">'+e(i.name)+' · '+e(p.route)+' · '+e(p.decision??'')+'</option>').join('')+'</select></label></form>',['item']);
  if(!v)return;const chosen=rows.find(r=>r.i.id===v.item);if(!chosen)return;
  const p=chosen.p;
  if(await confirmCricDialog({title:chosen.i.name,content:'<p>Source: '+e(p.source)+' | '+e(p.route)+' | '+e(p.decision??'')+'</p><p>Profile: '+e(p.id)+'</p><p>'+e(p.reason??'Open the actual owned ability to activate.')+'</p>'}))return chosen.i.activate({actor});
 }
}
