import {batch,ok,eq,throws} from './quench-fixtures.mjs';
import {OCCUPATION_CONTRACT,occupationFeatures,occupationLanguageChoices,acceptsOccupationLanguage,speciesLanguageGrants,occupationCheckAdjustments,occupationSkillRank,occupationPrecisionBonus,occupationalDownloadRank,occupationAssetCandidates} from '../data/v3-occupation-contract.mjs';
batch('v3Origins','Core v3 occupational features and languages',[
 ['Canon v3 GeneLock, expressive language, role review, and graft outcomes',async()=>{
   const {toilerExpressionAllowed,mutationAcquisitionBlocked,speciesRoleReview,graftOutcome}=await import('../data/v3-occupation-contract.mjs');
   const toiler={type:'character',system:{species:'Toilers',creation:{finalized:true}}};
   ok(toilerExpressionAllowed(toiler,'Trade Talk','Wait!'));eq(toilerExpressionAllowed(toiler,'Trade Talk','Wait here'),false);ok(toilerExpressionAllowed(toiler,'Crystallin','Wait here'));
   for(const species of ['Chasers','The Foo']){const a={type:'character',system:{species,creation:{finalized:true}}};ok(mutationAcquisitionBlocked(a));a.system.creation.finalized=false;eq(mutationAcquisitionBlocked(a),false);}
   ok(speciesRoleReview('The Foo','Junker','Mechanic'));ok(speciesRoleReview('High Born','Courtier','Statesmen'));eq(speciesRoleReview('Humans','Junker','Mechanic'),'');
   ok(graftOutcome(false).success);ok(graftOutcome(true,[1,0,1]).success);eq(graftOutcome(true,[0,1,0]).success,false);throws(()=>graftOutcome(true,[1,1]),/three/);
 },'pure'],
 ['Accessory, mechanics kit and cargo gear do not provision actors; explicit companion does',async()=>{
   const {CrichtonisControlledAssetService:S}=await import('../services/controlled-asset-service.mjs');
   eq(S.controlledKindForItem({type:'gear',name:'Mechanic Kit'}),'');
   eq(S.controlledKindForItem({type:'gear',name:'Drone repair accessory',system:{controlledAsset:{kind:'accessory'}}}),'');
   eq(S.controlledKindForItem({type:'gear',name:'Drone',system:{controlledAsset:{kind:'companion'}}}),'companion');
   eq(S.controlledKindForItem({type:'vehicle',name:'Transport'}),'vehicle');
 },'pure'],
 ['Finalized GeneLock refuses a new mutation in native item creation',async f=>{
   const a=await f.actor('character',{system:{species:'Chasers',creation:{finalized:true}}});
   const before=a.items.size;let created=[];try{created=await a.createEmbeddedDocuments('Item',[{name:'New mutation',type:'mutation'}]);}catch(_){}eq(created.length,0);eq(a.items.size,before);
 }],
 ['27 occupations and 59 unique granted feature identities',()=>{
   eq(Object.keys(OCCUPATION_CONTRACT).length,27);const rows=Object.keys(OCCUPATION_CONTRACT).flatMap(occupationFeatures);
   eq(rows.length,59);eq(new Set(rows.map(x=>x.id)).size,59);ok(rows.every(x=>x.description&&x.summary));
   eq(occupationFeatures('unassigned').length,0);
 },'pure'],
 ['Distinct ancient/modern choices and spoken-only exceptions',()=>{
   const lia=occupationLanguageChoices('The Liaison');eq(lia.length,2);eq(lia[0].quantity,1);eq(lia[1].quantity,2);
   const states=occupationLanguageChoices('Statesmen');eq(states.length,1);eq(states[0].quantity,3);eq(states[0].filter.v3LanguageEra,'modern');
   eq(occupationLanguageChoices('Gnodes')[0].grantMode,'spokenOnly');eq(occupationLanguageChoices('Symbiants')[0].grantMode,'spokenOnly');
 },'pure'],
 ['Occupation language filters cannot leak derived, racial or wrong-era language',()=>{
   const doc=(tags,spoken=true,read=true)=>({system:{choiceTags:tags,spoken,read}});
   ok(acceptsOccupationLanguage(doc(['modern']),'modern',true));eq(acceptsOccupationLanguage(doc(['ancient']),'modern',true),false);
   eq(acceptsOccupationLanguage(doc(['modern','racial']),'modern',true),false);
   eq(acceptsOccupationLanguage(doc(['modern'],true,false),'modern',true),false);
   ok(acceptsOccupationLanguage(doc(['modern','local','wm-generated'],true,false),'modern',true));
 },'pure'],
 ['Mystongue fixed literacy and unrelated language preservation',()=>{
   for(const name of ['High Born','Wiseacres','Commoners']){
     const out=speciesLanguageGrants(name,[{name:'Mystongue',grantMode:'full'},{name:'Trade Talk',grantMode:'spokenOnly'}]);
     eq(out[0].grantMode,'readWrite');eq(out[0].spoken,false);eq(out[1].grantMode,'spokenOnly');
   }
   eq(speciesLanguageGrants('Humans',[{name:'Trade Talk',grantMode:'spokenOnly'}])[0].grantMode,'spokenOnly');
 },'pure'],
 ['Context bonuses are limited, and Negotiator free dot does not exceed rank cap',()=>{
  eq(occupationCheckAdjustments('The Liaison',{tags:['resist-mutation']}).autoSuccesses,1);
  eq(occupationCheckAdjustments('The Liaison',{tags:['repair-own-lifter-suit']}).autoSuccesses,0);
  eq(occupationCheckAdjustments('Statesmen',{tags:['sway-large-group']}).autoSuccesses,1);
  eq(occupationCheckAdjustments('Negotiators',{tags:['mediate-factions']}).difficultyReduction,2);
  eq(occupationCheckAdjustments('Mechanic',{tags:['ordinary-crafting','tech-crafting']}).difficultyReduction,1);
  eq(occupationCheckAdjustments('Lifters',{tags:['repair-own-lifter-suit']}).autoSuccesses,1);
  eq(occupationSkillRank('Negotiators','Negotiation',0),1);eq(occupationSkillRank('Negotiators','Negotiation',3),3);eq(occupationSkillRank('Mechanic','Negotiation',0),0);
 },'pure'],
 ['Mounted contextual attributes and AI download never permanently alter ranks',()=>{
   const mounted={attribute:'precision',rideName:'Thunderhorse',ownedRide:true,combatRound:3};
   eq(occupationPrecisionBonus('Tamers',mounted),1);eq(occupationPrecisionBonus('Tamers',{...mounted,combatRound:4}),0);
   eq(occupationPrecisionBonus('Tamers',{...mounted,ownedRide:false}),0);
   eq(occupationPrecisionBonus('Aetheric Pilots',{...mounted,rideName:'Aether Glider',aerial:true}),1);
   eq(occupationPrecisionBonus('Aetheric Pilots',{...mounted,rideName:'Aether Glider',aerial:false}),0);
   eq(occupationalDownloadRank('Jacks',0,true),2);eq(occupationalDownloadRank('Jacks',2,true),3);eq(occupationalDownloadRank('Jacks',0,false),0);
 },'pure'],
 ['Required assets are matched by occupation grant provenance, not arbitrary possessions',()=>{
   const asset={name:'Thunderhorse',flags:{crichtonis:{creationGrantOrigin:'Tamers Occupation Kit'}},system:{controlledAsset:{kind:'vehicle'}}};
   eq(occupationAssetCandidates('Tamers',[asset,{...asset,flags:{}}]).length,1);
   eq(occupationAssetCandidates('Symbiants',[asset]).length,0);
 },'pure'],
 ['Native controlled companion link and shared corruption are reciprocal and idempotent',async f=>{
   const {CrichtonisControlledAssetService}=await import('../services/controlled-asset-service.mjs');
   const {sharedMountCorruption}=await import('../services/corruption-service.mjs');
   const rider=await f.actor('character',{system:{occupation:'Symbiants',resources:{corruption:1}}});
   const item=await f.embed(rider,'mount',{name:'Bonded beast',flags:{crichtonis:{creationGrantOrigin:'Symbiants Kit'}},system:{controlledAsset:{kind:'companion'}}});
   const [mount,concurrent]=await Promise.all([CrichtonisControlledAssetService.ensureControlledActorForItem(rider,item,{skipPrompt:true}),CrichtonisControlledAssetService.ensureControlledActorForItem(rider,item,{skipPrompt:true})]);
   eq(mount.uuid,concurrent.uuid);eq(game.actors.filter(a=>a.getFlag('crichtonis','sourceItemUuid')===item.uuid).length,1);
   ok(mount);await mount.update({'system.resources.corruption':2});
   eq(sharedMountCorruption(rider,uuid=>uuid===mount.uuid?mount:null),2);
   eq(rider.system.resources.corruption,1);
   const repeated=await CrichtonisControlledAssetService.ensureControlledActorForItem(rider,item,{skipPrompt:true});eq(repeated.uuid,mount.uuid);
 }], 
 ['Native package application creates distinct occupation language fields and correct species proficiency',async f=>{
  const actor=await f.actor('character');
  await actor.applyCreationSelections({species:'High Born',society:'The Lost',background:'Courtier',occupation:'The Liaison',notify:false});
  const c=actor.system.creation.pendingChoices.filter(x=>x.filter?.v3LanguageEra);eq(c.length,2);eq(c.reduce((n,r)=>n+r.quantity,0),3);
  const tongue=actor.items.find(x=>x.type==='language'&&x.name==='Mystongue');ok(tongue);eq(tongue.system.spoken,false);eq(tongue.system.read,true);eq(tongue.system.write,true);
  await actor.applyCreationSelections({species:'Humans',society:'The Degenerates',background:'Junker',occupation:'Statesmen',notify:false});
  const states=actor.system.creation.pendingChoices.filter(x=>x.filter?.v3LanguageEra);eq(states.length,1);eq(states[0].quantity,3);
 }],
 ['Native finalized sheet renders the granted feature tab and hover description',async f=>{
  const actor=await f.actor('character',{system:{occupation:'The Liaison',creation:{finalized:true}}});
  const root=await f.render(actor,['[data-tab="occupation-features"]']);
  const panel=root.querySelector('.tab[data-tab="occupation-features"]');ok(panel);ok(panel.textContent.includes('Good Breeding'));ok(panel.querySelector('article[title]'));
 }],
 ['Cyber Shaman sheet exposes both WM ritual actions',async f=>{
  const a=await f.actor('character',{system:{occupation:'Cyber Shaman',creation:{finalized:true}}});
  const root=await f.render(a,['.comet-cyber-graft','.comet-cyber-improvise']);
  const panel=root.querySelector('.tab[data-tab="occupation-features"]');ok(panel.querySelector('.comet-cyber-graft'));ok(panel.querySelector('.comet-cyber-improvise'));
 }],
 ['World lore journal pack retains 53 canonical entries and four family hubs',async()=>{
  const pack=game.packs.get('crichtonis.crichtonis-world-lore');ok(pack,'Missing world lore pack');
  const docs=await pack.getDocuments();eq(docs.length,57);eq(docs.filter(d=>!d.getFlag('crichtonis','coreNavigationHub')).length,53);
  const ids=new Set(docs.map(d=>d.id));
  for(const journal of docs)for(const page of journal.pages){
   const refs=String(page.text.content).matchAll(/Compendium\.crichtonis\.crichtonis-world-lore\.JournalEntry\.([a-z0-9]{16})/g);
   for(const ref of refs)ok(ids.has(ref[1]),'Unresolved journal link '+ref[1]);
  }
  const lost=docs.find(d=>d.name==='The Lost');ok(lost.pages.contents[0].text.content.includes('High Born'));
 },'read'],
 ['Native initiative icons replace dice classes only on initiative actions',async()=>{
  const {useCoinInitiativeIcons}=await import('../ui/accessibility-labels.mjs');
  const root=document.createElement('div');root.innerHTML='<button data-action="rollInitiative"><i class="fas fa-dice-d20"></i></button><button data-action="other"><i class="fas fa-dice-d6"></i></button>';
  useCoinInitiativeIcons(root);ok(root.querySelector('[data-action="rollInitiative"] i').classList.contains('fa-coins'));ok(root.querySelector('[data-action="other"] i').classList.contains('fa-dice-d6'));
 }]
]);
