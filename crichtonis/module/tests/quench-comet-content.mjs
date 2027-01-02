import {requireQuenchDependency} from './quench-guard.mjs';
import {batch,ok,eq,rows} from './quench-fixtures.mjs';
import {EXPECTED} from './quench-expected.mjs';
import {ABILITY_PROFILES} from '../data/comet-profile-catalog.mjs';
import {SECONDARY_PROFILES} from '../data/comet-secondary-profiles.mjs';
import {itemDenied} from '../services/comet-integrity.mjs';
import {abilityRoute,normalizedProfileName} from '../services/comet-profile-engine.mjs';
import {catalogRow,filterCatalog} from '../services/comet-catalog-service.mjs';
import {WORKSHEETS} from '../services/comet-worksheet-service.mjs';
import {RECORD_TYPES,recordCanShare} from '../services/comet-record-pages.mjs';
import {settlementProfile,playerSettlementContent} from '../services/comet-settlement-service.mjs';
const scope='crichtonis';
const list=(arr)=>[...arr].sort().join(',');
async function packDocs(id){const p=game.packs.get(id);ok(p,'Missing pack '+id);const docs=await p.getDocuments();ok(docs.length,'Empty pack '+id);return docs;}
async function verifyPack(spec){
 const p=game.packs.get(spec.key);ok(p,'Pack missing: '+spec.key);eq(p.documentName,spec.type,spec.key+' type');
 const idx=await p.getIndex();eq(list(rows(idx).map(d=>d._id??d.id)),list(spec.ids),spec.key+' exact index identity');
 const docs=await packDocs(spec.key);eq(list(docs.map(d=>d.id)),list(spec.ids),spec.key+' exact document identity');
 for(const d of docs){ok(d.name&&d.uuid,spec.key+' document lacks identity');ok(!d.invalid&&!d.system?.invalid,d.uuid+' invalid native model');for(const i of d.documentName==='Actor'?rows(d.items):d.documentName==='Item'?[d]:[]){ok(!i.invalid&&!i.system?.invalid,i.uuid+' invalid Item model');ok(['','pending','approved','rejected'].includes(i.system.approvalStatus),i.uuid+' invalid approval status');}for(const [k,ids] of Object.entries(spec.embedded[d.id]??{}))eq(list(rows(d[k]).map(x=>x.id)),list(ids),d.uuid+' '+k+' embedded identity');}
 // Module pack role access is a manifest contract. Local/native permissions are checked separately.
 if(Object.keys(spec.ownership).length){const pkg=spec.key.split('.')[0],m=pkg===scope?game.system:game.modules.get(pkg);const row=rows(m.packs).find(r=>r.name===spec.key.split('.')[1]);ok(row,'Missing manifest pack');for(const [role,level] of Object.entries(spec.ownership))eq(row.ownership?.[role],level,spec.key+' '+role);}
}
batch('modelActors','Every Actor type and dedicated sheet',[
 ...EXPECTED.actorTypes.map(type=>['Native save + render '+type,async f=>{const a=await f.actor(type);if(type==='character')await a.update({'system.creation.finalized':true});const n=f.name+' persisted '+type;await a.update({name:n});eq((await fromUuid(a.uuid)).name,n);eq(a.type,type);await f.render(a); }]),
 ['Vendor sheet selection renders native NPC vendor',async f=>{const a=await f.actor('npc',{flags:{core:{sheetClass:'crichtonis.CrichtonisVendorSheet'}},system:{vendor:{enabled:true}}});eq(a.sheet.constructor.name,'CrichtonisVendorSheet');await f.render(a);}],
 ['Dedicated Storage sheet renders private backing inventory',async f=>{const a=await f.actor('npc',{flags:{core:{sheetClass:'crichtonis.CrichtonisStorageSheet'},crichtonis:{cometContainerBacking:{test:true},cometStoragePolicy:{capacity:100,mode:'private',users:[],source:'fixture'}}}});eq(a.sheet.constructor.name,'CrichtonisStorageSheet');await f.render(a);}],
 ['Actor type registry exactly matches source',()=>eq(list(Object.keys(CONFIG.Actor.dataModels)),list(EXPECTED.actorTypes)),'read'],
]);
const specialized={weapon:'CrichtonisWeaponItemSheet',armor:'CrichtonisWeaponItemSheet',ammo:'CrichtonisWeaponItemSheet',gem:'CrichtonisGemItemSheet',language:'CrichtonisLanguageItemSheet',psypower:'CrichtonisAbilityItemSheet',mutation:'CrichtonisAbilityItemSheet',augmentation:'CrichtonisAbilityItemSheet',toilerAffinity:'CrichtonisAbilityItemSheet',action:'CrichtonisAbilityItemSheet',consumable:'CrichtonisSupplyItemSheet',material:'CrichtonisSupplyItemSheet',tool:'CrichtonisSupplyItemSheet',container:'CrichtonisSupplyItemSheet'};
batch('modelItems','Every Item schema, specialized sheet and embedded lifecycle',[
 ['Neutral and explicit approval values validate; partial updates preserve status, quantities and health',async f=>{const i=await f.item('gear',{system:{quantity:7,itemHealth:3,approvalStatus:'pending'}});eq(i.system.approvalStatus,'pending');await i.update({'system.quantity':6});eq(i.system.quantity,6);eq(i.system.itemHealth,3);eq(i.system.approvalStatus,'pending');for(const value of ['approved','rejected','']){await i.update({'system.approvalStatus':value});eq(i.system.approvalStatus,value);eq(i.system.quantity,6);}const legacy=await f.item('gear',{system:{approvalStatus:null}});eq(legacy.system.approvalStatus,'');}],
 ...EXPECTED.itemTypes.map(type=>['Native create, save, render and embed '+type,async f=>{const data=['augmentation','toilerAffinity'].includes(type)?{system:{tier:'1'}}:{};const i=await f.item(type,data);const n=f.name+' persisted '+type;await i.update({name:n});eq((await fromUuid(i.uuid)).name,n);eq(i.type,type);eq(i.system.approvalStatus,'');if(specialized[type])eq(i.sheet.constructor.name,specialized[type]);await f.render(i);const a=await f.actor('companion');const e=await f.embed(a,type,data);eq(a.items.get(e.id).type,type);await e.update({name:n});eq(a.items.get(e.id).name,n);await a.deleteEmbeddedDocuments('Item',[e.id]);eq(a.items.has(e.id),false);}]),
 ['Incomplete tiered drafts are inactive, editable and require explicit tier before activation',async f=>{for(const type of ['augmentation','toilerAffinity']){const i=await f.item(type);eq(i.system.active,false);eq(i.system.creationSearchable,false);await i.update({name:f.name+' draft'});eq(i.name,f.name+' draft');await i.update({'system.active':true});eq(i.system.active,false);await i.update({'system.tier':'1','system.active':true,'system.creationSearchable':true});eq(i.system.active,true);eq(i.system.tier,'1');}}],
 ['Item type registry exactly matches source',()=>eq(list(Object.keys(CONFIG.Item.dataModels)),list(EXPECTED.itemTypes)),'read'],
]);
batch('modelJournals','Every structured journal schema and page privacy',[
 ...EXPECTED.journalTypes.map(type=>['Private create, edit, persist '+type,async f=>{const j=await f.journal();const [p]=await j.createEmbeddedDocuments('JournalEntryPage',[{name:type,type,ownership:{default:-1}}]);ok(p,'Page creation rejected');eq(p.type,type);const key=type==='settlement'?'wmNotes':'notes';await p.update({['system.'+key]:'fixture note'});eq((await fromUuid(p.uuid)).system[key],'fixture note');ok(recordCanShare(p));if(type==='settlement'){const profile=settlementProfile(p);eq(profile.wmNotes,'fixture note');ok(!JSON.stringify(playerSettlementContent(profile)).includes('fixture note'));}await p.update({ownership:{default:2}});ok(Number(p.ownership.default)<=0,'Private page accepted public ownership');await j.update({ownership:{default:2}});ok(Number(j.ownership.default)<=0,'Private parent accepted public ownership');}]),
 ['All structured record pages render their dedicated edit controls',async f=>{for(const type of Object.keys(RECORD_TYPES)){const j=await f.journal();const [p]=await j.createEmbeddedDocuments('JournalEntryPage',[{name:type,type,ownership:{default:-1}}]);ok(p);await f.render(p,['[data-record-edit]']);await p.sheet.close();}}],
 ['Controlled asset alternative Item sheet can render',async f=>{const i=await f.item('mount',{flags:{core:{sheetClass:'crichtonis.CrichtonisControlledAssetItemSheet'}}});eq(i.sheet.constructor.name,'CrichtonisControlledAssetItemSheet');await f.render(i);}],
 ['Worksheet definitions lead to actual private record types and source fields',()=>{eq(WORKSHEETS.vendor.type,'vendorServiceRegister');eq(WORKSHEETS.workbench.type,'workbenchRecord');for(const w of Object.values(WORKSHEETS))ok(RECORD_TYPES[w.type]&&w.sourceReference);},'pure'],
]);
batch('basePacks','All base-system compendiums, every primary and embedded ID',EXPECTED.packages.crichtonis.map(p=>['Native index and full document read — '+p.key,()=>verifyPack(p),'read']));
for(const [id,short,title] of [['crichtonis-gear-box','gearPacks','Gear Box'],['crichtonis-lights-in-the-deep','lightsPacks','Lights in the Deep'],['crichtonis-pit-of-perdition','pitPacks','Pit of Perdition']]){
 batch(short,title+' — installation and all compendiums',[
  ['Supplement is explicitly enabled and matches supported baseline',()=>{requireQuenchDependency(game.modules.get(id)?.active,'Enable '+id+' for this batch; absent is not a pass');requireQuenchDependency(game.modules.get(id).version===game.system.version,"Unsupported supplemental version");},'read'],
  ...EXPECTED.packages[id].map(p=>['Native index and full document read — '+p.key,()=>{requireQuenchDependency(game.modules.get(id)?.active,'Enable '+id);return verifyPack(p);},'read']),
  ...(id==='crichtonis-gear-box'?[
   ['All 479 catalog references have resolvable sources; 4 categories and 3 variants',async()=>{const docs=await packDocs(id+'.catalog'),r=docs.map(catalogRow);eq(r.length,479);eq(r.filter(x=>x.role==='gem-size-category').length,4);eq(docs.filter(d=>d.getFlag(scope,'cometOptionalVariantUuid')).length,3);const all=new Set(r.flatMap(x=>x.targets));ok(r.every(x=>x.targets.length));for(const uuid of all)ok(await fromUuid(uuid),'Unresolved catalog pointer '+uuid);const found=filterCatalog(r,{query:'Dust Mask',purpose:'breathing',category:'gear',source:'T45'});ok(found.some(x=>x.name==='Dust Mask'));eq(filterCatalog(r,{query:'zzzznotexisting'}).length,0);},'read'],
  ]:[
   ['Adventure adversaries have individual starter skill profiles (0.12.14 supplement)',async()=>{
     requireQuenchDependency(game.modules.get(id)?.version===game.system.version,'Enable the matching private development adventure to test its starter skill ratings');
     const docs=await packDocs(id+'.adventure-actors'),adversaries=docs.filter(d=>d.getFlag(scope,'cometSkillProfile')?.edition==='0.12.14');
     eq(adversaries.length,id==='crichtonis-lights-in-the-deep'?8:6);
     for(const d of adversaries){ok(d.system.skills.length&&d.system.skills.every(s=>s.confirmed===true&&Number.isInteger(s.rank)&&s.rank>=0&&s.rank<=3),d.uuid);ok(d.system.skills.some(s=>s.rank>0),d.uuid);}
   },'read'],
   ['All adventure scenes remain source-marked map placeholders with resolvable staging references',async()=>{const docs=await packDocs(id+'.location-scenes');eq(docs.length,id==='crichtonis-lights-in-the-deep'?25:14);for(const d of docs){eq(d.getFlag(scope,'cometMaplessStaging'),true,d.uuid);ok(await fromUuid(d.getFlag(scope,'cometPreparationIndex')),'Missing adventure preparation index');for(const key of ['cometLocationJournals','cometActorSources','cometItemSources'])for(const uuid of d.getFlag(scope,key)??[])ok(await fromUuid(uuid),'Unresolved staging reference '+uuid);}},'read'],
   ['New source-only NPCs are not automatically usable as confirmed combat profiles',async()=>{const docs=await packDocs(id+'.adventure-actors');const added=docs.filter(d=>d.getFlag(scope,'cometNeedsWMProfile'));for(const d of added)ok(d.getFlag(scope,'cometProfileRequired'),d.uuid);if(id==='crichtonis-lights-in-the-deep'){eq(docs.length,18);const sourceProfiles=added.filter(d=>d.getFlag(scope,'cometSourceSkillsText')&&d.getFlag(scope,'cometUnverifiedSpeed')===false);eq(sourceProfiles.length,4);for(const d of sourceProfiles)ok(d.system.skills.length&&d.system.skills.every(s=>s.confirmed===false&&s.rank===0),d.uuid);}else{eq(docs.length,28);eq(added.filter(d=>d.getFlag(scope,'cometNarrativeOnly')).length,17);}},'read'],
   ['Every scene and Actor has an installed private dossier and localized source navigation',async()=>{const scenes=await packDocs(id+'.location-scenes'),actors=await packDocs(id+'.adventure-actors'),docs=await packDocs(id+'.encounter-reference');eq(docs.filter(d=>d.getFlag(scope,'cometDossierKind')==='location').length,scenes.length);eq(docs.filter(d=>d.getFlag(scope,'cometDossierKind')==='cast').length,actors.length);eq(docs.filter(d=>d.getFlag(scope,'cometDossierKind')==='runbook').length,1);for(const s of scenes){const d=await fromUuid(s.getFlag(scope,'cometLocationDossier'));eq(d.getFlag(scope,'cometSceneReference'),s.uuid);for(const key of ['cometLocalActorSources','cometLocalItemSources','cometLocalHandoutSources']){const refs=s.getFlag(scope,key);ok(Array.isArray(refs));for(const u of refs)ok(await fromUuid(u),u);}}for(const a of actors){const d=await fromUuid(a.getFlag(scope,'cometCastDossier'));eq(d.getFlag(scope,'cometActorReference'),a.uuid);}eq(actors.filter(a=>a.getFlag(scope,'cometProfileRequired')).length,id==='crichtonis-lights-in-the-deep'?12:28);},'read'],
   ['Handouts have explicit publication marker and source pages',async()=>{const docs=await packDocs(id+'.player-handouts');eq(docs.length,id==='crichtonis-lights-in-the-deep'?7:17);for(const d of docs){ok(d.pages.size,d.uuid+' missing pages');ok(d.getFlag(scope,'cometPlayerHandout'),d.uuid+' missing player marker');}},'read'],
  ])
 ]);
}
const profileCases=Object.entries(Object.groupBy?Object.groupBy(Object.values(ABILITY_PROFILES),p=>p.id.split('.').slice(0,2).join('.')):Object.values(ABILITY_PROFILES).reduce((a,p)=>((a[p.id.split('.').slice(0,2).join('.')]??=[]).push(p),a),{})).map(([pack,profiles])=>['Exact source and activation route for '+profiles.length+' profiles in '+pack,async()=>{const documents=new Map((await packDocs(pack)).map(d=>[d.id,d]));const issues=[];for(const p of profiles){try{const [, , sourceId, embeddedId]=p.id.split('.');const d=documents.get(sourceId);const i=embeddedId?d?.items.get(embeddedId):d;ok(i,'Missing profile source '+p.id);eq(normalizedProfileName(i.name),normalizedProfileName(p.name),p.id+' name');eq(i.type,p.type,p.id+' type');const route=abilityRoute(i,embeddedId?d:undefined);ok(route.route&&route.route!=='legacy',p.id+' lost registry routing');if(route.route==='blocked'){ok(itemDenied(i)||i.system?.referenceOnly||i.flags?.crichtonis?.gemGranted,p.id+' unexpected blocked source');}else{eq(route.id,p.id,p.id+' exact registry identity');eq(route.route,p.route==='gem-context'?'reference':p.route,p.id+' route');}}catch(err){issues.push({id:p.id,name:p.name,message:String(err.message??err)});}}if(issues.length){const err=Error(issues.length+' registry source discrepancy(s): '+issues.map(x=>x.id+' '+x.message).join('; '));err.records=issues;throw err;}},'read']);
// Source registry metadata itself covers every reviewed profile; optional native reads are selected separately.
batch('profiles','Base registry profiles resolve from exact native source',[...profileCases.filter(c=>c[0].includes('in crichtonis.')),
 ['All 18 individually approved secondary-effect profiles remain uniquely identifiable',()=>{eq(SECONDARY_PROFILES.length,18);eq(new Set(SECONDARY_PROFILES.map(p=>p.decision)).size,18);ok(SECONDARY_PROFILES.every(p=>p.creature&&p.trigger&&p.procedure));},'pure'],
]);

for(const [id,suffix] of [['crichtonis-gear-box','gear'],['crichtonis-lights-in-the-deep','lights'],['crichtonis-pit-of-perdition','pit']])batch('profiles-'+suffix,'Optional registry profiles — '+id,profileCases.filter(c=>c[0].includes('in '+id+'.')));
batch('baseOnly','Independent base installation (supplements disabled)',[
 ['Base works without any of the three optional modules',()=>{for(const id of Object.keys(EXPECTED.packages).filter(s=>s!==scope))ok(!game.modules.get(id)?.active,'Disable '+id+' for this configuration test');for(const p of EXPECTED.packages.crichtonis)ok(game.packs.has(p.key));ok(game.crichtonis.ui.openGearCatalog);},'read'],
]);

// 0.12.12: exercise the shipped data loader and actual wizard/skip entrypoints.
async function awaitCreationUI(fn, message, ms=12000) {
 const until=Date.now()+ms;
 while(Date.now()<until){const value=fn();if(value)return value;await new Promise(r=>setTimeout(r,50));}
 throw Error(message);
}
batch('creationUI','Native guided and manual character creation',[
 ['Installed origin records and occupation variants are available to the UI',async()=>{
  const {ensureCrichtonisData}=await import('../utils/data-loader.mjs');const {origins,index}=await ensureCrichtonisData();
  for(const [k,n] of Object.entries({species:13,societies:5,backgrounds:32,occupations:27}))eq(origins[k].length,n,k);
  for(const v of ['The Lost','The Degenerates','The Middleway'])eq(origins.occupations.filter(o=>o.variant===v).length,9,v);
  ok(index.speciesByName.Humans.system.grants,'Structured grants absent');
 },'read'],
 ['Wizard identity, bottom-right navigation and all origin menus',async f=>{
  const a=await f.actor('character',{system:{creation:{step:'identity'}},flags:{crichtonis:{creationWorkflow:'wizard'}}});
  const {openCrichtonisCreationWizard}=await import('../sheets/creation-wizard.mjs');
  const app=openCrichtonisCreationWizard(a);f.apps.push(app);await app._crichtonisRenderPromise;
  let el=await awaitCreationUI(()=>app.element?.querySelector('[data-step-panel="identity"].is-active')&&app.element,'Wizard identity did not render');
  ok(!/Dynamic Power|Corruption/i.test(el.querySelector('[data-step-panel="identity"]').textContent),'Identity displays derived tracks');
  const footer=el.querySelector('.cric-wizard__footer-nav');ok(footer?.querySelector('.cric-wizard-next'),'Next not in footer');
  footer.querySelector('.cric-wizard-next').click();
  el=await awaitCreationUI(()=>app.element?.querySelector('[data-step-panel="origins"].is-active')&&app.element,'Origins did not render');
  for(const [key,n] of Object.entries({species:13,society:5,background:32,occupation:27}))eq(Array.from(el.querySelector('[name="system.'+key+'"]').options).filter(o=>o.value).length,n,key);
  const society=el.querySelector('[name="system.society"]');society.value='The Lost';society.dispatchEvent(new Event('change',{bubbles:true}));
  await awaitCreationUI(()=>Array.from(app.element?.querySelector('[name="system.occupation"]')?.options??[]).filter(o=>o.value).length===9,'Society occupations failed to filter');
 }],
 ['Actual actor applies installed origin packages without undefined group access',async f=>{
  const a=await f.actor('character');const {origins}=game.crichtonis.data;
  const selection={species:origins.species[0].name,society:origins.societies.find(o=>o.name==='The Lost').name,background:origins.backgrounds[0].name,occupation:origins.occupations.find(o=>o.variant==='The Lost').name};
  await a.applyCreationSelections({...selection,notify:false});
  for(const [k,v] of Object.entries(selection))eq(a.system[k],v,k);
  const applied=a.getFlag('crichtonis','creationAppliedSelections');for(const [k,v] of Object.entries(selection))eq(applied[k],v,k);
 }],
 ['Skip Wizard renders an editable unfinalized manual sheet',async f=>{
  const a=await f.actor('character');const sheet=a.sheet;f.apps.push(sheet);await sheet.render({force:true});
  const button=await awaitCreationUI(()=>document.querySelector('.cric-creation-workflow-dialog')?.closest('.application')?.querySelector('[data-action="manual"]'),'Workflow prompt did not render');
  button.click();
  const el=await awaitCreationUI(()=>a.getFlag('crichtonis','creationWorkflow')==='manual'&&sheet.rendered&&sheet.element?.querySelector('[data-tab="creation"]:not([hidden])')&&sheet.element,'Manual sheet did not render');
  eq(a.system.creation.finalized,false);eq(a.system.creation.step,'manual');ok(el.querySelector('input[name="name"]:not([disabled])'),'Manual identity not editable');
 }],
]);

// 0.12.14 — examples stay optional; adversary starter profiles are editable.
batch('skillsAndNotices','Custom skills, startup notices and source guide access',[
 ['First welcome and release per WM/world, independent dismissals and new editorial milestone',async()=>{
  const {canOpenWMNotices,startupNotices,NOTICE_MILESTONE}=await import('../services/comet-welcome-service.mjs');
  const gm={role:4,isGM:true};
  for(const user of [null,{role:0,isGM:false},{role:1,isGM:false},{role:2,isGM:false},{role:3,isGM:true},{role:1,isGM:true},{role:4,isGM:false}]){eq(canOpenWMNotices(user),false);eq(startupNotices({user,worldId:'campaign'}).length,0);}
  eq(canOpenWMNotices(gm),true);
  eq(startupNotices({user:{role:1,isGM:false},worldId:'campaign'}).length,0);
  eq(startupNotices({user:gm,worldId:'comet-quench-base'}).length,0);
  eq(startupNotices({user:gm,worldId:'campaign'}).join(','),'welcome,release');
  eq(startupNotices({user:gm,worldId:'campaign',welcomeDismissed:true}).join(','),'release');
  eq(startupNotices({user:gm,worldId:'campaign',welcomeDismissed:true,releaseDismissed:NOTICE_MILESTONE}).length,0);
  eq(startupNotices({user:gm,worldId:'campaign',welcomeDismissed:true,releaseDismissed:NOTICE_MILESTONE,milestone:'next'}).join(','),'release');
 },'pure'],
 ['Skill examples are optional and additive; custom names, attributes and ranks survive',async()=>{
  const {addSkillExamples,sourceSkillRows,confirmedSkillRank,validSkillRow}=await import('../data/comet-skill-examples.mjs');
  const custom=[{name:'Salvage Diving',attribute:'resistance',rank:3},{name:'Marksmanship',attribute:'mind',rank:2}];
  const next=addSkillExamples(custom);eq(next[0].name,'Salvage Diving');eq(next[0].rank,3);eq(next[1].attribute,'mind');eq(next.filter(s=>s.name==='Marksmanship').length,1);eq(next.find(s=>s.name==='Swimming').attribute,'precision');
  ok(next.slice(2).every(s=>s.rank===0),'Examples grant skill points');const draft=sourceSkillRows('Stealth, Melee');eq(draft.length,2);ok(draft.every(d=>d.confirmed===false));eq(sourceSkillRows(['Stealth, Melee']).length,2);eq(sourceSkillRows([{name:'Stealth, Melee',rank:0,confirmed:false}]).length,2);eq(sourceSkillRows([{name:'Custom, Name',rank:1,confirmed:true}]).length,1);
  eq(confirmedSkillRank({rank:3,confirmed:false}),0);eq(confirmedSkillRank({rank:3,confirmed:true}),3);ok(validSkillRow(custom[0]));ok(!validSkillRow({name:'x',attribute:'invalid',rank:3}));
 },'pure'],
 ['Every installed guide including index links resolves by the exact JournalEntry ID',async()=>{
  const {WM_GUIDE_IDS,WM_GUIDE_PACK}=await import('../data/comet-guide-index.mjs');const pack=game.packs.get(WM_GUIDE_PACK);ok(pack);
  for(const [title,id] of Object.entries(WM_GUIDE_IDS)){const d=await pack.getDocument(id);eq(d.name,title);}
  const index=await pack.getDocument(WM_GUIDE_IDS['WasteMaster feature guide index']);const t=rows(index.pages)[0].text.content;
  const links=[...t.matchAll(/@UUID\[Compendium\.crichtonis\.crichtonis-wm-foundry-tools\.JournalEntry\.([^\]]+)\]/g)].map(m=>m[1]);eq(new Set(links).size,Object.keys(WM_GUIDE_IDS).length-1);for(const id of links)ok(await pack.getDocument(id),id);
  for(const k of ['cometWelcomeDismissed','cometReleaseDismissed'])eq(game.settings.settings.get('crichtonis.'+k).scope,'user');
  const manifest=rows(game.system.packs).find(x=>x.name==='crichtonis-wm-foundry-tools');for(const role of ['PLAYER','TRUSTED','ASSISTANT'])eq(manifest.ownership[role],'NONE');eq(manifest.ownership.GAMEMASTER,'OWNER');
 },'read'],
 ['Forty base adversary source profiles have bounded, editable, role-specific skill ranks',async()=>{
  const all=await packDocs('crichtonis.crichtonis-adversaries'),docs=all.filter(d=>d.type==='npc');eq(docs.length,40);eq(all.filter(d=>d.type==='vehicle'&&d.getFlag('crichtonis','cometMountedPair')).length,3);
  for(const d of docs){const raw=d.getFlag('crichtonis','cometSourceSkillsText');const names=raw.split(',').map(n=>n.trim());ok(names.every(n=>d.system.skills.some(s=>s.name===n)),d.uuid+' omitted original skill');ok(d.system.skills.every(s=>s.confirmed===true&&Number.isInteger(s.rank)&&s.rank>=0&&s.rank<=3),d.uuid);ok(d.system.skills.some(s=>s.rank>0),d.uuid+' empty profile');eq(d.getFlag('crichtonis','cometSkillProfile').status,'development-starter');}
 },'read'],
 ['Approved mounted adversaries preserve separate vehicle and rider sources',async()=>{
  const docs=await packDocs('crichtonis.crichtonis-adversaries');
  for(const [name,soc,occ] of [['Thunderhorse Raider','The Degenerates','Tamers'],['Aether Glider Corsair','The Lost','Aetheric Pilots']]){
   const a=docs.find(d=>d.name===name);eq(a.system.society,soc);eq(a.system.occupation,occ);eq(a.system.movement.speed,60);
   const pair=a.getFlag('crichtonis','cometMountedPair'),v=docs.find(d=>d.id===pair.vehicleId);ok(v&&v.type==='vehicle');eq(v.getFlag('crichtonis','cometMountedPair').riderId,a.id);
   ok(a.items.some(i=>i.type==='language'));ok(a.items.some(i=>i.type==='armor'));
  }
  const sc=docs.find(d=>d.name==='Scorpioid Stinger');eq(sc.system.species,'Mutants');eq(sc.system.limbs.torso.max,10);eq(sc.getFlag('crichtonis','cometAnatomy').size,'ordinary');
 },'read'],
 ['Coin adapter emits only settled heads and tails and all twenty packs have both faces',async()=>{
  const {settledCoinData,registerCometDice}=await import('../ui/comet-dsn.mjs'),{COIN_STYLES}=await import('../ui/comet-coin-renderer.mjs');
  const d=settledCoinData({flips:[0,1,0]},'lost');eq(d.throws[0].dice.map(x=>x.result).join(','),'0,1,0');eq(d.throws[0].dice[1].options.appearance.system,'crichtonis-coin-lost');
  const presets=[],systems=[];class FakeSystem{constructor(id){this.id=id;}};const api={addSystem:v=>systems.push(v),addDicePreset:v=>presets.push(v)};await registerCometDice(api,COIN_STYLES,FakeSystem);await registerCometDice(api,COIN_STYLES,FakeSystem);eq(presets.length,20);eq(systems.length,20);const {validateManualFlips}=await import('../ui/comet-chat-tools.mjs');eq(validateManualFlips('4','2').n,4);eq(validateManualFlips('4','2').t,2);
  for(const p of presets)eq(p.labels.length,2);
 },'pure'],
 ['Language depiction never retains source text and dialect knowledge is explicit',async()=>{
  const {cipherText,actorKnowsLanguage,DEFAULT_LANGUAGE_REGISTRY}=await import('../services/comet-language-contract.mjs');const s=cipherText('The hidden key is here');
  ok(/^[\uE000-\uE01F ]+$/u.test(s));eq(Object.keys(DEFAULT_LANGUAGE_REGISTRY).length,12);
  eq(actorKnowsLanguage({system:{languages:['Ancient Kings']},items:[]},'Modern Kings'),false);
  eq(actorKnowsLanguage({system:{languages:['Trade Talk']},items:[{type:'language',name:'Trade Talk',system:{approvalStatus:'rejected'}}]},'Trade Talk'),false);
 },'pure'],
 ['Approved freezing cone includes eligible point on axis, rejects points beyond extent or angle',async()=>{
  const {coneContains}=await import('../services/comet-creature-service.mjs');
  eq(coneContains({x:0,y:0},{x:100,y:0},{x:100,y:0},.1),true);
  eq(coneContains({x:0,y:0},{x:100,y:0},{x:151,y:0},.1),false);
  eq(coneContains({x:0,y:0},{x:100,y:0},{x:100,y:100},.1),false);
 },'pure'],
 ['Mounted token visual offset preserves independent Actor records',async()=>{
  const {pairedPosition}=await import('../services/comet-mounted-pair.mjs');
  const p=pairedPosition({x:100,y:200,elevation:8,rotation:90},{x:5,y:-4});
  eq(p.x,105);eq(p.y,196);eq(p.elevation,8);eq(p.rotation,90);
 },'pure'],
 ['NPC legacy source skill strings migrate to editable persisted rows',async f=>{
  const a=await f.actor('npc',{system:{skills:'Stealth, Melee'}});eq(a.system.skills.length,2);ok(a.system.skills.every(s=>s.confirmed===false));
  await f.render(a,['.comet-source-skill-edit','.comet-source-skill-remove']);
  const skills=a.system.skills.map(s=>({...s}));skills[0]={name:'Sandwalker',attribute:'precision',rank:2,confirmed:true};await a.update({'system.skills':skills});eq(a.system.skills[0].name,'Sandwalker');eq(a.system.skills[0].confirmed,true);
 }],
 ['Manual welcome window is dismissible; journal guide links are present without import',async f=>{
  const {openCometNotice}=await import('../services/comet-welcome-service.mjs');
  const prior=game.settings.get('crichtonis','cometWelcomeDismissed');
  const task=openCometNotice('welcome');
  let el;
  try {el=await awaitCreationUI(()=>document.querySelector('.comet-wm-notice[data-comet-notice-kind="welcome"]'),'Welcome window did not render');ok(el.querySelector('[data-comet-guide="WasteMaster feature guide index"]'),'Guide index link absent');
       ok(el.textContent.includes('no required compendium imports'),'Required import advice absent');}
  finally{const d=(el??document.querySelector('.comet-wm-notice[data-comet-notice-kind="welcome"]'))?.closest('.application');const b=d?.querySelector('[data-action="dismiss"]');if(b)b.click();if(b)await task;}
  eq(game.settings.get('crichtonis','cometWelcomeDismissed'),prior,'Dismiss must not persist suppression');
 }],
 ['Generated adversary attacks never infer a generic proficiency without an explicit relevant choice',async()=>{
  const {applicableSkill}=await import('../services/combat-service.mjs');
  const a={system:{skills:[{name:'Melee',attribute:'power',rank:2,confirmed:true}]}};
  const item={system:{weaponClass:'natural'},flags:{crichtonis:{adversaryGeneratedItem:true}}};
  eq(applicableSkill(a,'power',item,null),0);
  eq(applicableSkill(a,'power',item,2),2);
  eq(applicableSkill(a,'power',{system:{weaponClass:'natural'}},null),2);
 },'pure'],
 ['Native HUD consumption and sheet controls are restricted to the token Actor owner or GM',async()=>{
  const {hudActionAllowed}=await import('../integrations/native-token-hud.mjs');
  eq(hudActionAllowed(null,{isGM:true}),false);eq(hudActionAllowed({isOwner:false},{isGM:false}),false);
  eq(hudActionAllowed({isOwner:true},{isGM:false}),true);eq(hudActionAllowed({isOwner:false},{isGM:true}),true);
 },'pure'],
 ['Native update window can be opened and dismissed without setting persistent suppression',async()=>{
  const {openCometNotice,NOTICE_MILESTONE}=await import('../services/comet-welcome-service.mjs');
  const prior=game.settings.get('crichtonis','cometReleaseDismissed');const pending=openCometNotice('release');let el;
  try{el=await awaitCreationUI(()=>document.querySelector('.comet-wm-notice[data-comet-notice-kind="release"]'),'Release notice did not render');ok(el.querySelector('[data-comet-guide="Development release '+NOTICE_MILESTONE+'"]'));}
  finally{const b=(el??document.querySelector('.comet-wm-notice[data-comet-notice-kind="release"]'))?.closest('.application')?.querySelector('[data-action="dismiss"]');if(b){b.click();await pending;}}
  eq(game.settings.get('crichtonis','cometReleaseDismissed'),prior);
 }],
 ['Attack dialog accepts an applicable custom skill, not just fixed examples',async f=>{
  const a=await f.actor('character',{system:{skills:[{name:'Tinkered Aim',attribute:'precision',rank:2,confirmed:true}]}});
  const i=await f.embed(a,'weapon',{name:'Test ranged weapon',system:{weaponClass:'ranged',damage:2,damageType:'piercing',combatProfile:{linkedAttribute:'precision'}}});
  const pending=a.openAttackDialog(i.id);
  let menu;try{menu=await awaitCreationUI(()=>document.querySelector('select[name="skillName"]'),'Attack custom skill selector missing');ok(Array.from(menu.options).some(o=>o.textContent.includes('Tinkered Aim')));}
  finally{const dlg=menu?.closest('.application');const b=dlg?.querySelector('[data-action="cancel"]');if(b){b.click();await pending;}}
 }]
]);
