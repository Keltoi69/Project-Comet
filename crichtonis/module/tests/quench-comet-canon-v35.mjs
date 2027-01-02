import {batch,eq,ok} from './quench-fixtures.mjs';
import {mk2Rail,railUsage,gemSocketCapacity,gemCorruption,correctedPsyMax,correctedMutationFamily,correctedMutationMax,v35CheckModifiers,v35CheckOutcome} from '../services/comet-v35-contract.mjs';
import {CrichtonisGemSocketManager as Gems} from '../services/gem-socket-manager.mjs';
import {abilityRoute} from '../services/comet-profile-engine.mjs';
const gem=(s={})=>({type:'gem',system:{gemSize:'tiny',corruption:0,...s}});
const rail=(mk='MK2',slots=2,components=[],gems=[])=>({type:'synapsearm',name:mk,system:{gemSlots:0,synapsearm:{mkVersion:mk,railSlots:slots,installedRailComponents:components},embeddedGems:gems}});
const aug=(family,tier,installed=true)=>({name:family+' '+tier,type:'augmentation',system:{installed,progression:{familyKey:'v35.augmentation.'+family,currentTier:tier}}});
batch('canonV35','Core v3.5 source reconciliation — initial build',[
 ['MK2 permits exactly one Gem using a shared rail slot; MK1 remains rail-only',()=>{
  const h=rail();ok(mk2Rail(h));eq(gemSocketCapacity(h),1);ok(Gems.canSocket(h,gem()).ok);eq(Gems.canSocket(rail('MK1'),gem()).ok,false);
  eq(Gems.canSocket(rail('MK2',2,[{} ,{}]),gem()).ok,false);eq(Gems.canSocket(rail('MK2',2,[],['g']),gem()).ok,false);
  eq(railUsage(rail('MK2',2,[{}],['g'])).used,2);eq(Gems.canSocket(h,gem({encapsulated:true})).ok,false);
  eq(Gems.canSocket(h,{...gem(),flags:{crichtonis:{toilerShard:true}}}).ok,false);
 },'pure'],
 ['Tiny exposed and encapsulated corruption differ, legacy zero is not a currency exemption',()=>{
  eq(gemCorruption(gem()),0.5);eq(gemCorruption(gem({encapsulated:true})),0);eq(gemCorruption(gem({gemSize:'small',corruption:1})),1);
 },'pure'],
 ['All six legacy Psy families and Precognition have correct three-tier progression without changing unrelated powers',()=>{
  for(const familyKey of ['static-communion','memory-graft','radiation-sense','bioelectric-command','dreamwalking','probability-flicker'])for(const t of [1,2])eq(correctedPsyMax({type:'psypower',system:{progression:{familyKey}}},t,t),3);
  const m={name:'Precognition',type:'mutation',system:{progression:{familyKey:'psychic_foresight_chain'}}};eq(correctedMutationFamily(m),'psychic_telepathic_chain');eq(correctedMutationMax(m,1,1),3);
  eq(correctedPsyMax({type:'psypower',system:{progression:{familyKey:'unrelated'}}},1,1),1);
 },'pure'],
 ['Canonical checks respect one outcome and opposed successes',()=>{
  eq(v35CheckOutcome({pass:true,successes:2}),true);eq(v35CheckOutcome({pass:false,successes:2}),false);eq(v35CheckOutcome({pass:true,successes:2},{successes:2}),false);eq(v35CheckOutcome({pass:true,successes:3},{successes:2}),true);
 },'pure'],
 ['Exact installed augmentation context only, tiers do not stack; disabled or uninstalled items do not contribute',()=>{
  eq(v35CheckModifiers([aug('eyes',1),aug('eyes',2)],'mind',['v35-dim-sight']).coins,1);
  eq(v35CheckModifiers([aug('eyes',2)],'precision',['v35-ranged-attack']).autoSuccesses,1);
  eq(v35CheckModifiers([aug('eyes',2,false)],'precision',['v35-ranged-attack']).autoSuccesses,0);
  eq(v35CheckModifiers([aug('filter',1),aug('filter',2)],'resistance',['v35-radiation-disease']).coins,2);
  eq(v35CheckModifiers([aug('jack',2)],'mind',['v35-unshielded-machine']).coins,2);
  eq(v35CheckModifiers([aug('arm',1)],'power',[]).coins,0);
  eq(v35CheckModifiers([{name:'Slimed',type:'mutation',system:{}}],'tact',['v35-slip-restraint']).coins,1);
  const ear={name:'Bionic Ear',type:'augmentation',system:{installed:true,progression:{familyKey:'augmentations.bionic_ear',currentTier:1}}};eq(v35CheckModifiers([ear],'mind',['v35-sound']).coins,1);eq(v35CheckModifiers([ear],'precision',['v35-sound']).coins,0);
  const joints={name:'Reactive Joints',type:'augmentation',system:{installed:true,progression:{familyKey:'augmentations.reactive_joints',currentTier:1}}};eq(v35CheckModifiers([joints],'precision',['dodge']).coins,1);
 },'pure'],
 ['All source augmentation chains, mutation T1 and six Psy families have typed records and exact next-tier metadata',async()=>{
  const docs=await game.packs.get('crichtonis.crichtonis-augmentations').getDocuments();const tiers=docs.filter(d=>String(d.system.progression?.familyKey).startsWith('v35.augmentation.')&&d.name!=='Synapsearm Combat Frame');
  eq(tiers.length,18);for(const family of new Set(tiers.map(d=>d.system.progression.familyKey))){const chain=tiers.filter(d=>d.system.progression.familyKey===family);eq(chain.length,3);eq(chain.map(d=>d.system.progression.currentTier).sort().join(','),'1,2,3');}
  const m=await game.packs.get('crichtonis.crichtonis-mutations').getDocuments();ok(m.find(x=>x.name==='Gaping Maw (Tier 1)'&&x.system.progression.currentTier===1));const p=await game.packs.get('crichtonis.crichtonis-psy-powers').getDocuments();for(const familyKey of ['static-communion','memory-graft','radiation-sense','bioelectric-command','dreamwalking','probability-flicker']){const chain=p.filter(x=>x.system.progression.familyKey===familyKey);eq(chain.length,3);ok(chain.every(x=>x.system.progression.maxTier===3));}
 },'read'],
 ['MK2 typed records, Tiny Gem values and four active feat routes survive native pack model preparation',async()=>{
  const equipment=await game.packs.get('crichtonis.crichtonis-core-equipment').getDocuments();const mk2=equipment.filter(mk2Rail);ok(mk2.length>0);ok(mk2.every(x=>x.system.gemSlots===1));const gems=await game.packs.get('crichtonis.crichtonis-gems').getDocuments();eq(gems.filter(g=>g.system.gemSize==='tiny'&&g.system.corruption===0.5).length,20);
  const feats=await game.packs.get('crichtonis.crichtonis-feats').getDocuments();for(const n of ['Aegis of the Ancients','Mystical Warder','Hypnotic Gaze','Master Tactician'])eq(abilityRoute(feats.find(f=>f.name===n)).route,'guided');
 },'read'],
]);

import {affinityIdentity,dayLedger,exactDamageProfile,validateDamageEntries,SPECIAL_MANIFESTATIONS,ELEMENTS,isInstalledDraft} from '../services/comet-v35-effects.mjs';
const affinity=(element,manifestation='standard',tier=1)=>({type:'toilerAffinity',system:{affinity:{element,manifestation,parentRecord:true,currentTier:tier}}});
const draft=(code,installed=true)=>({type:'augmentation',name:code,system:{installed},flags:{crichtonis:{v35UpgradeDraft:code}}});
batch('canonRepair','v3.5 functional canon repair — affinity and augmentation playtest',[
 ['Twenty elemental origins and seven alternate manifestations map unambiguously',()=>{
  eq(ELEMENTS.length,20);eq(Object.keys(SPECIAL_MANIFESTATIONS).length,7);
  for(const el of ELEMENTS)ok(affinityIdentity(affinity(el)).endsWith('.standard'));
  for(const [m,el] of Object.entries(SPECIAL_MANIFESTATIONS)){eq(affinityIdentity(affinity(el,m)),'v35.toiler.'+el+'.'+m);eq(affinityIdentity(affinity('argon',m)),'');}
  eq(affinityIdentity(affinity('Phosphorus')),affinityIdentity(affinity('Phosphorous')));
  eq(affinityIdentity({system:{affinity:{element:'Silicon',baseName:'Electrokinesis - Offensive'}}}),'v35.toiler.silicon.electrokinesis');
 },'pure'],
 ['Daily ledger migration retains existing uses; only forward calendar date resets, never rest or backward time',()=>{
  let a=dayLedger({usesSpent:2},'AS-day:10');eq(a.usesSpent,2);eq(a.lastResetDay,'AS-day:10');
  eq(dayLedger(a,'AS-day:10').usesSpent,2);eq(dayLedger(a,'AS-day:9').usesSpent,2);
  a=dayLedger(a,'AS-day:11');eq(a.usesSpent,0);eq(dayLedger({...a,usesSpent:1},'AS-day:11').usesSpent,1);
 },'pure'],
 ['Exact damage caps distinguish manifestation, tier, and non-damage utility',()=>{
  for(const t of [1,2,3]){eq(exactDamageProfile(affinity('silicon','electrokinesis',t)).max,t);eq(exactDamageProfile(affinity('tellurium','cryomancy',t)).max,t);}
  eq(exactDamageProfile(affinity('silicon','standard',3)),null);
  eq(exactDamageProfile(affinity('helium','aero-manipulation',1)),null);
  eq(exactDamageProfile(affinity('helium','aero-manipulation',3)).max,2);
  eq(exactDamageProfile({type:'psypower',name:'Pyrokinesis (Tier 2)',system:{tier:2}}).max,2);
  eq(exactDamageProfile({type:'psypower',name:'Custom flame',system:{tier:2}}),null);
 },'pure'],
 ['Typed damage rejects excess HP, duplicate targets, extra targets and noninteger values',()=>{
  const p=exactDamageProfile(affinity('silicon','electrokinesis',3)),r={uuid:'Actor.target',limb:'torso',damage:3};
  ok(validateDamageEntries(p,[r]));eq(validateDamageEntries(p,[r,r]),false);
  for(const damage of [-1,4,1.5,NaN])eq(validateDamageEntries(p,[{...r,damage}]),false);
  eq(validateDamageEntries(p,[1,2,3,4].map(n=>({...r,uuid:String(n)}))),false);
  ok(validateDamageEntries(p,[1,2,3].map(n=>({...r,uuid:String(n)}))));
 },'pure'],
 ['Draft passive bonuses are installed, contextual and deduplicated; hull penalty applies only to agility',()=>{
  eq(v35CheckModifiers([draft('AU-V35-01')],'precision',['v35-agility']).coins,-1);
  eq(v35CheckModifiers([draft('AU-V35-01')],'precision',[]).coins,0);
  eq(v35CheckModifiers([draft('AU-V35-05'),draft('AU-V35-05')],'precision',['v35-climb-balance']).coins,1);
  eq(v35CheckModifiers([draft('AU-V35-05',false)],'precision',['v35-agility']).coins,0);
 },'pure'],
 ['A body shard and archived expression do not expose independently spendable abilities',()=>{
  eq(abilityRoute({type:'gem',flags:{crichtonis:{toilerShard:true}}}).route,'reference');
  eq(abilityRoute({type:'toilerAffinity',system:{referenceOnly:true}}).route,'reference');
  eq(abilityRoute(draft('AU-V35-02',false)).route,'blocked');
 },'pure'],
 ['Native pack includes 108 distinct affinity parent tiers, 27 starting choices and no ordinary sockets',async()=>{
  const docs=await game.packs.get('crichtonis.crichtonis-toiler-affinities').getDocuments();
  const parents=docs.filter(d=>d.system.affinity?.parentRecord);eq(parents.length,108);eq(docs.length,310);
  eq(parents.filter(d=>d.system.creationSearchable).length,27);
  for(const d of parents){eq(d.system.gemSlots,0);eq(affinityIdentity(d),d.system.affinity.familyKey);ok(d.system.affinity.sourceEffect);eq(d.system.affinity.usesPerDay,d.system.affinity.currentTier===0?0:4-d.system.affinity.currentTier);eq(parents.filter(x=>x.system.affinity.familyKey===d.system.affinity.familyKey).length,4);}
  eq(docs.filter(d=>d.system.referenceOnly).length,202);
 },'read'],
 ['Native augmentation pack has seven approved upgrade records with reciprocal successor IDs',async()=>{
  const docs=await game.packs.get('crichtonis.crichtonis-augmentations').getDocuments();
  const drafts=docs.filter(d=>d.flags?.crichtonis?.v35UpgradeDraft);eq(drafts.length,7);
  for(const d of drafts){ok(!d.system.creationSearchable);ok(d.system.progression.predecessorIds.length);for(const id of d.system.progression.predecessorIds)ok(docs.find(x=>x.id===id)?.system.progression.successorIds.includes(d.id));}
 },'read']
]);

import {mindShieldingBonus,heartTier,surgeBonus,heartRescueEligible} from '../services/comet-v35-effects.mjs';
batch('canonSustained','Canonical sustained Psy and Synthetic Heart effects',[
 ['Mind shielding only affects confirmed intrusion while concentrating on owned source',()=>{
  const i={id:'source',type:'psypower',system:{progression:{familyKey:'mind_shielding',currentTier:3}}},ef={flags:{crichtonis:{concentration:true,itemId:'source'}}};
  eq(mindShieldingBonus([i],[ef],'mind',['v35-mental-intrusion']),3);
  eq(mindShieldingBonus([i],[ef],'tact',['v35-mental-intrusion']),0);
  eq(mindShieldingBonus([i],[],'mind',['v35-mental-intrusion']),0);
  eq(mindShieldingBonus([i],[{...ef,disabled:true}],'resistance',['v35-mental-intrusion']),0);
  eq(mindShieldingBonus([i],[ef],'mind',[]),0);
 },'pure'],
 ['Heart surge expires on round or source change, only affects physical Power/Resistance',()=>{
  const i={id:'h',type:'augmentation',system:{installed:true,progression:{familyKey:'v35.augmentation.heart',currentTier:2}}},state={item:'h',combat:'c',round:1},combat={id:'c',started:true,round:1};
  eq(heartTier(i),2);eq(surgeBonus([i],state,combat,'power',['v35-heart-physical']),1);
  eq(surgeBonus([i],state,{...combat,round:2},'power',['v35-heart-physical']),0);
  eq(surgeBonus([i],state,combat,'mind',['v35-heart-physical']),0);eq(surgeBonus([],state,combat,'power',['v35-heart-physical']),0);
 },'pure'],
 ['Tier 3 heart stabilization is one positive-to-zero torso transition per encounter, not healing',()=>{
  const i={type:'augmentation',system:{installed:true,progression:{familyKey:'v35.augmentation.heart',currentTier:3}}},v={items:[i],combat:{id:'c',started:true},limb:'torso',prior:2,hp:0};
  ok(heartRescueEligible(v));eq(heartRescueEligible({...v,spent:'c'}),false);eq(heartRescueEligible({...v,prior:0}),false);eq(heartRescueEligible({...v,limb:'head'}),false);
 },'pure']
]);

batch('canonNativeGrowth','Native Toiler parent, shard and progression',[
 ['Native single owned Toiler affinity grows in place without restoring daily expenditure or duplicating shard',async f=>{
  const actor=await f.actor('character',{system:{species:'Toilers'}});
  const pack=game.packs.get('crichtonis.crichtonis-toiler-affinities'),docs=await pack.getDocuments();
  const source=docs.find(d=>d.name==='Electrokinesis Affinity (Tier 1)');ok(source);
  const data=source.toObject();delete data._id;const [parent]=await actor.createEmbeddedDocuments('Item',[data]);ok(parent);
  await actor.applyToilerAffinityPackage(parent);const shard=actor.getToilerShardForAffinity(parent);ok(shard);
  await parent.update({'system.affinity.usesSpent':2,'system.affinity.lastResetDay':'AS-day:7'});
  const plan=await actor.previewCometProgression(parent.id,2);eq(plan.source.name,'Electrokinesis Affinity (Tier 2)');
  await actor.advanceToilerAffinity(parent.id,{targetTier:2,cometTransaction:true});
  const next=actor.items.get(parent.id);eq(next.system.affinity.currentTier,2);eq(next.system.affinity.usesSpent,2);eq(next.system.affinity.lastResetDay,'AS-day:7');
  eq(next.system.affinity.linkedGemItemId,shard.id);eq(actor.items.filter(i=>i.flags?.crichtonis?.toilerShard).length,1);eq(next.system.gemSlots,0);eq(next.system.embeddedGems.length,0);
  const final=await actor.previewCometProgression(parent.id,3);eq(final.source.name,'Electrokinesis Affinity (Tier 3)');
 },'native']
]);

import {LIMITS,validateAffinityMeasures} from '../data/comet-v35-affinity-limits.mjs';
batch('canonCR5','Maturity, quantified affinity bounds and deferred content',[[ 'All 81 mature profiles have bounded measurements',()=>{eq(Object.keys(LIMITS).length,81);for(const p of Object.values(LIMITS)){const v={scope:'principal'};for(const k of ['reach','extent','angle','mass','volume'])if(p[k]!==null)v[k]=p[k];ok(!validateAffinityMeasures(p,v).issue);const k=['reach','extent','angle','mass','volume'].find(k=>p[k]!==null);if(k)ok(validateAffinityMeasures(p,{...v,[k]:p[k]+1}).issue);}},'pure'],['Immature and excluded upgrades cannot activate',()=>{eq(abilityRoute({type:'toilerAffinity',system:{affinity:{parentRecord:true,currentTier:0,usesPerDay:0}}}).route,'reference');eq(abilityRoute({flags:{crichtonis:{v35UpgradeDraft:'AU-V35-08'}}}).route,'blocked');},'pure']]);
batch('canonMaturityNative','NPC-only maturity transition and preserved body shard',[
 ['Immature NPC Toiler has fractional resources, no uses and grows into the same lineage',async f=>{
  const journal=await f.campaign();
  const actor=await f.actor('npc',{system:{species:'Toilers'}});
  const docs=await game.packs.get('crichtonis.crichtonis-toiler-affinities').getDocuments();
  const data=docs.find(d=>d.name==='Electrokinesis Affinity (Immature)').toObject();delete data._id;
  const [parent]=await actor.createEmbeddedDocuments('Item',[data]);await actor.applyToilerAffinityPackage(parent);
  const shard=actor.getToilerShardForAffinity(parent);ok(shard);eq(shard.system.powerLevel,.5);eq(shard.system.corruption,.5);
  eq(parent.system.affinity.currentTier,0);eq(parent.system.affinity.usesPerDay,0);eq(abilityRoute(parent,actor).route,'reference');
  const plan=await actor.previewCometProgression(parent.id,1);eq(plan.source.name,'Electrokinesis Affinity (Tier 1)');
  const {CometAdvancementService}=await import('../services/comet-advancement-service.mjs');
  await CometAdvancementService.commit(actor,{mode:'tier',itemId:parent.id,source:plan.source.uuid,reason:'NPC reaches maturity',summary:'NPC maturity',confirmed:true},()=>actor.advanceToilerAffinity(parent.id,{targetTier:1,cometTransaction:true}));
  const record=Object.values(journal.getFlag('crichtonis','cometAdvancementTransactions')??{}).find(r=>r.actor===actor.uuid);eq(record.state,'committed');
  const next=actor.items.get(parent.id);eq(next.system.affinity.currentTier,1);eq(next.system.affinity.usesPerDay,3);
  eq(actor.getToilerShardForAffinity(next).id,shard.id);eq(shard.system.powerLevel,1);eq(actor.items.filter(i=>i.flags?.crichtonis?.toilerShard).length,1);
  await CometAdvancementService.reverse(actor,record.id,'Correct maturity date');eq(actor.items.get(parent.id).system.affinity.currentTier,0);eq(actor.getToilerShardForAffinity(actor.items.get(parent.id)).id,shard.id);
 },'native']
]);

import {immatureAffinityIssue} from '../services/comet-v35-effects.mjs';
batch('canonNpcMaturity','Immature Toilers are NPC-only',[
 ['Only NPC actors may receive immature affinity parents',()=>{const i={type:'toilerAffinity',system:{affinity:{parentRecord:true,currentTier:0}}};ok(immatureAffinityIssue({type:'character'},i));ok(immatureAffinityIssue({type:'companion'},i));eq(immatureAffinityIssue({type:'npc'},i),'');eq(immatureAffinityIssue(null,i),'');eq(immatureAffinityIssue({type:'character'},{...i,system:{affinity:{parentRecord:true,currentTier:1}}}),'');},'pure'],
 ['Player character cannot receive an immature affinity by direct embedded creation',async f=>{const actor=await f.actor('character',{system:{species:'Toilers'}});const docs=await game.packs.get('crichtonis.crichtonis-toiler-affinities').getDocuments();const data=docs.find(d=>d.name==='Electrokinesis Affinity (Immature)').toObject();delete data._id;const created=await actor.createEmbeddedDocuments('Item',[data]);eq(created.length,0);eq(actor.items.filter(i=>i.type==='toilerAffinity').length,0);},'native']
]);

import {geometryCandidates} from '../services/comet-affinity-geometry.mjs';
import {affinityConditionOptions,affinityExpiry,affinityExpired,applyAffinityCondition,expireAffinityConditions} from '../services/comet-affinity-conditions.mjs';
const gp=(id,x,y,level='a',elevation=0)=>({id,x,y,level,elevation});
batch('canonGeometry','Canonical affinity board geometry and eligibility',[
 ['Burst uses actual center and radius; excludes different levels and elevation',()=>{const p={shape:'burst',reach:30,extent:10};const a=gp('a',0,0),c=gp('c',20,0);const targets=[gp('inside',29,0),gp('edge',30,0),gp('outside',30.1,0),gp('otherLevel',20,0,'b'),gp('above',20,0,'a',5)];eq(geometryCandidates(p,{reach:20,extent:10},a,c,targets).ids.join(','),'inside,edge');ok(geometryCandidates(p,{reach:19,extent:10},a,c,targets).issue);},'pure'],
 ['Cone uses full angle and line uses bounded full width; rejects behind caster',()=>{const a=gp('a',0,0),b=gp('b',5,0);const rows=[gp('front',10,0),gp('edge',8,4),gp('side',0,10),gp('behind',-1,0)];eq(geometryCandidates({shape:'cone',reach:15,angle:60},{reach:15,angle:60},a,b,rows).ids.join(','),'front,edge');eq(geometryCandidates({shape:'line',reach:15,extent:5},{reach:15,extent:5},a,b,rows).ids.join(','),'front');},'pure'],
 ['Chain verifies first reach and each consecutive jump; no duplicate or self',()=>{const a=gp('a',0,0);const p={shape:'chain',reach:30,extent:10},m={reach:30,extent:10};eq(geometryCandidates(p,m,a,null,[gp('b',30,0),gp('c',40,0)]).ids.join(','),'b,c');ok(geometryCandidates(p,m,a,null,[gp('b',30,0),gp('c',41,0)]).issue);ok(geometryCandidates(p,m,a,null,[gp('b',10,0),gp('b',10,0)]).issue);ok(geometryCandidates(p,m,a,null,[a]).issue);},'pure'],
 ['Touch and wall remain explicit WM adjudication; invalid measurements cannot create a board plan',()=>{const a=gp('a',0,0);ok(geometryCandidates({shape:'touch'},{},a,null,[]).manual);ok(geometryCandidates({shape:'wall'},{},a,null,[]).manual);ok(geometryCandidates({shape:'point',reach:15},{reach:16},a,null,[]).issue);ok(geometryCandidates({shape:'cone',reach:15,angle:60},{reach:15,angle:60},a,a,[]).issue);},'pure']
]);
batch('canonTimedConditions','Exact source condition eligibility and round expiration',[
 ['Only source-defined conditions offered; no generic poison, stun or extra damage',()=>{const item={type:'toilerAffinity',system:{affinity:{parentRecord:true,element:'Tellurium',manifestation:'cryomancy',currentTier:3}}};eq(affinityConditionOptions(item).map(x=>x.status).join(','),'crichtonis.paralyzed,crichtonis.frostbite');eq(affinityConditionOptions({...item,system:{affinity:{...item.system.affinity,currentTier:1}}}).length,0);},'pure'],
 ['Timed conditions expire at the exclusive round boundary; not in unrelated encounters or rewinds',()=>{const c={started:true,id:'c',round:3};const expiry=affinityExpiry({rounds:2},c);eq(expiry.expiresRound,5);ok(!affinityExpired(expiry,{...c,round:4}));ok(affinityExpired(expiry,{...c,round:5}));ok(!affinityExpired(expiry,{...c,id:'other',round:99}));ok(affinityExpired(expiry,c,true));eq(affinityExpiry({rounds:null},null),null);},'pure'],
 ['Native expiration removes only the source-specific timed instance, preserving an unrelated Blinded source',async f=>{
  const actor=await f.actor('npc'),target=await f.actor('npc');
  const combat=await f.combat([actor,target]);
  const docs=await game.packs.get('crichtonis.crichtonis-toiler-affinities').getDocuments();const data=docs.find(d=>d.system.affinity?.element==='Neon'&&d.system.affinity?.parentRecord&&d.system.affinity.currentTier===3).toObject();delete data._id;const [source]=await actor.createEmbeddedDocuments('Item',[data]);ok(source);
  const {CrichtonisConditionEngine}=await import('../services/condition-engine.mjs');
  const unrelated=await CrichtonisConditionEngine.apply(target,'crichtonis.blinded',{source:'Different injury',noClock:true});
  const effect=await applyAffinityCondition(actor,target,source,affinityConditionOptions(source)[0],f.id,combat);
  ok(effect);ok(unrelated);eq(target.effects.filter(e=>e.flags?.crichtonis?.statusId==='crichtonis.blinded').length,2);
  await expireAffinityConditions(combat,{ended:true});
  ok(target.effects.get(unrelated.id));ok(!target.effects.get(effect.id));
 },'native']
]);
