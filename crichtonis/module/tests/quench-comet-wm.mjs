import {batch,ok,eq,throws,rejects,rows,uid} from './quench-fixtures.mjs';
import {assertQuenchArmed,requireQuenchDependency} from './quench-guard.mjs';
import {canOwn,itemDenied,ownerPatch,setDocumentOwnership} from '../services/comet-integrity.mjs';
import {partyMember,partySnapshot,publishParty,refreshPartyStore} from '../services/comet-party-service.mjs';
import {settlementProfile,validVendor,playerSettlementContent} from '../services/comet-settlement-service.mjs';
import {CometCampaignService,changeTracker,revealHandoutDialog,revokeHandoutDialog} from '../services/comet-campaign-service.mjs';
import {openWorksheet} from '../services/comet-worksheet-service.mjs';
import {newWorkbenchProject,workbenchDialog} from '../services/comet-workbench.mjs';
import {createContainer,publishSource,canLootContainer,setDefeatedState,defeatedToken,markDefeated} from '../services/comet-loot-market.mjs';
import {executeTransfer} from '../services/comet-inventory-transactions.mjs';
import {CometEquipmentService} from '../services/comet-equipment-service.mjs';
import {CrichtonisApprovalService} from '../services/approval-service.mjs';
import {CrichtonisGemSocketManager as Gems} from '../services/gem-socket-manager.mjs';
import {crewRows,crewWeight,validateCrew,componentRows,damageChange} from '../services/comet-vehicle-records.mjs';
import {placementPoints,wallSegments} from '../services/comet-encounter-staging.mjs';
import {sessionWarnings} from '../services/comet-session-console.mjs';
import {buildCrichtonisStatusEffects} from '../ui/token-tooltip.mjs';
const scope='crichtonis',reason='Quench confirmed fixture';
const players=()=>rows(game.users).filter(u=>!u.isGM);
function pair(){const p=players();requireQuenchDependency(p.length>=2,'Create two inactive player users in disposable world (agenttest and outsider).');return p.slice(0,2);}
// Drive only an exact newly opened native DialogV2 with the expected window title,
// exact named fields, and actual button action. No replacing global game, UI, or dialog methods.
export async function driveDialogs(action,steps){
 assertQuenchArmed();const before=new Set(document.querySelectorAll('.application'));let result,error,finished=false;
 const pending=Promise.resolve().then(action).then(v=>{result=v;finished=true;},e=>{error=e;finished=true;});
 const handled=new Set();
 try{
  for(const step of steps){
   const until=Date.now()+10000;let root,button;
   while(Date.now()<until){
    if(finished)throw error??Error('Workflow ended before dialog: '+step.title);
    const matches=Array.from(document.querySelectorAll('.application')).filter(el=>!before.has(el)&&!handled.has(el)&&el.isConnected&&Array.from(el.querySelectorAll('.window-title')).some(x=>x.textContent.trim()===step.title));
    if(matches.length===1){root=matches[0];button=Array.from(root.querySelectorAll('button[data-action]')).find(b=>b.dataset.action===step.action);if(button)break;}
    await new Promise(r=>setTimeout(r,50));
   }
   ok(root&&button,'Missing exact dialog / button: '+step.title+' / '+step.action);
   handled.add(root);
   for(const [key,value] of Object.entries(step.fields??{})){
    const field=root.querySelector('form')?.elements.namedItem(key);ok(field,'Missing dialog field '+key);
    if(field.type==='checkbox')field.checked=!!value;else field.value=String(value);
    field.dispatchEvent(new Event('change',{bubbles:true}));
   }
   button.click();
  }
  const until=Date.now()+20000;while(!finished&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
  ok(finished,'Unexpected extra dialog or stalled workflow');if(error)throw error;return result;
 }finally{
  // Only explicitly matched workflow dialogs may be closed on failure. Unexpected windows are left for inspection.
  for(const root of handled)if(root.isConnected)root.querySelector('button[data-action="close"]')?.click();
 }
}
async function waitParty(view,predicate){const end=Date.now()+10000;while(Date.now()<end){if(predicate(view.getFlag(scope,'cometPartyView')))return;await new Promise(r=>setTimeout(r,50));}throw Error('Automatic Party publication did not converge: '+view.uuid);}
batch('permissions','Native document ownership, approval and private party publication',[
 ['Owner and unrelated player evaluate against actual native document ownership',async f=>{const [owner,other]=pair();const a=await f.actor('character',{ownership:{[owner.id]:3}});eq(canOwn(a,owner),true);eq(canOwn(a,other),false);await setDocumentOwnership(a,{default:0,[other.id]:3});await CometCampaignService.linkedJournals(a);for(const kind of ['advancementHistory','playerNotes']){const j=await fromUuid(a.getFlag(scope,'cometJournals')[kind]);ok(!Object.hasOwn(j.ownership,owner.id));eq(j.ownership[other.id],kind==='playerNotes'?3:2);}ok(!Object.hasOwn(a.ownership,owner.id));eq(canOwn(a,owner),false);eq(canOwn(a,other),true);}],
 ['Persistent approval request and adjudication state; rejected source denied',async f=>{const a=await f.actor();const r=await CrichtonisApprovalService.post(a,{type:'quench',threshold:2,label:'Fixture approval'},{createChat:false});const next=await CrichtonisApprovalService.post(a,{type:'quench',threshold:2,label:'Duplicate'},{createChat:false});eq(next.id,r.id);await CrichtonisApprovalService.update(a,r.id,'rejected');eq(a.getFlag(scope,'persistentApprovalRequests').find(x=>x.id===r.id).status,'rejected');ok(itemDenied({system:{approvalStatus:'rejected'}}));}],
 ['Party view publishes actual stock only and removes old member permission on refresh',async f=>{
   const [owner,other]=pair(),j=await f.campaign(),a=await f.actor('character',{ownership:{[owner.id]:3}}),b=await f.actor('npc',{flags:{crichtonis:{cometPartyBacking:{partyId:f.id},cometStoragePolicy:{capacity:100,mode:'private',users:[],source:reason}}}});
   const p={id:f.id,name:f.name+' party',members:[a.id],actorId:b.id,playerNotes:'Public note',wmNotes:'SECRET FIXTURE',state:'ready'};
   await j.setFlag(scope,'cometParties',{[p.id]:p});const v=f.track(await publishParty(j,p));
   const item=await f.embed(b,'gear',{system:{quantity:2,weight:1}});
   await waitParty(v,s=>s.entries.some(x=>x.id===item.id&&x.qty===2));await refreshPartyStore(b);const s=v.getFlag(scope,'cometPartyView');
   eq(partyMember(p,a,owner),true);eq(partyMember(p,a,other),false);ok(!JSON.stringify(s).includes('SECRET FIXTURE'));eq(v.testUserPermission(owner,'OBSERVER'),true);eq(v.testUserPermission(other,'OBSERVER'),false);
   const current=j.getFlag(scope,'cometParties')[p.id];await j.setFlag(scope,'cometParties',{[p.id]:{...current,members:[]}});
   await publishParty(j,p);eq(v.testUserPermission(owner,'OBSERVER'),false);
 }],
 ['Concurrent direct stock edits converge on actual stock and never restore stale roster',async f=>{
   const [owner]=pair(),j=await f.campaign(),a=await f.actor('character',{ownership:{[owner.id]:3}}),b=await f.actor('npc',{flags:{crichtonis:{cometPartyBacking:{partyId:f.id},cometStoragePolicy:{capacity:100,mode:'private',users:[],source:reason}}}});
   const p={id:f.id,name:f.name,members:[a.id],actorId:b.id,state:'ready'};await j.setFlag(scope,'cometParties',{[p.id]:p});const v=f.track(await publishParty(j,p));
   const x=await f.embed(b,'gear',{system:{quantity:2,weight:1}}),y=await f.embed(b,'gear',{system:{quantity:3,weight:1}});
   await Promise.all([x.update({'system.quantity':5}),y.update({'system.quantity':6})]);
   await waitParty(v,s=>s.entries.some(r=>r.id===x.id&&r.qty===5)&&s.entries.some(r=>r.id===y.id&&r.qty===6));
   await j.setFlag(scope,'cometParties',{[p.id]:{...j.getFlag(scope,'cometParties')[p.id],members:[]}});
   await Promise.all([publishParty(j,p),refreshPartyStore(b),publishParty(j,p)]);eq(v.testUserPermission(owner,'OBSERVER'),false);eq(v.getFlag(scope,'cometPartyView').members.length,0);
   eq(rows(game.journal).filter(d=>d.getFlag(scope,'cometPartyView')?.id===p.id).length,1);
 }],
 ['Missing or archived party records cannot publish new stock or expose member access',async f=>{
   const [owner]=pair(),j=await f.campaign(),a=await f.actor('character',{ownership:{[owner.id]:3}}),b=await f.actor('npc',{flags:{crichtonis:{cometPartyBacking:{partyId:f.id},cometStoragePolicy:{capacity:100,mode:'private',users:[],source:reason}}}});
   await rejects(()=>refreshPartyStore(b),/valid party/);const p={id:f.id,name:f.name,members:[a.id],actorId:b.id,state:'ready'};await j.setFlag(scope,'cometParties',{[p.id]:p});const v=f.track(await publishParty(j,p));ok(v.testUserPermission(owner,'OBSERVER'));
   await b.update({'flags.crichtonis.cometStoragePolicy':{capacity:100,mode:'private',users:[],source:reason,archived:true}},{cometStorageExplicit:true});
   await rejects(()=>refreshPartyStore(b),/archived/);eq(v.testUserPermission(owner,'OBSERVER'),false);
 }],

]);
batch('wmRecords','Settlement, crew, campaign bookkeeping and preparation',[
 ['Private page and parent reject forced replacement that grants public access',async f=>{const j=await f.journal();const [p]=await j.createEmbeddedDocuments('JournalEntryPage',[{name:'Private',type:'settlement',ownership:{default:-1}}]);await j.update(ownerPatch(j,{default:2}));eq(j.ownership.default,0);await p.update(ownerPatch(p,{default:2}));eq(p.ownership.default,-1);}],
 ['Settlement vendor must be a real NPC and not a private backing store',async f=>{const j=await f.journal();const [page]=await j.createEmbeddedDocuments('JournalEntryPage',[{name:'Settlement',type:'settlement',ownership:{default:-1},system:{playerNotes:'Public',wmNotes:'SECRET'}}]);const a=await f.actor('npc'),b=await f.actor('vehicle');eq(validVendor(a,page),true);eq(validVendor(b,page),false);eq(playerSettlementContent(settlementProfile(page)).overview,'Public');ok(!JSON.stringify(playerSettlementContent(settlementProfile(page))).includes('SECRET'));}],
 ['Campaign clocks and Heat bounded, audited and undoable',()=>{let s=changeTracker({},{kind:'heat',key:'Test',max:50,value:3,reason});eq(s['heat:Test'].max,5);eq(s['heat:Test'].value,3);s=changeTracker(s,{kind:'heat',key:'Test',max:5,value:0,reason,undo:true});eq(s['heat:Test'].value,0);eq(s['heat:Test'].history.length,2);throws(()=>changeTracker(s,{kind:'heat',key:'Test',max:5,value:6,reason}),/Invalid/);},'pure'],
 ['Vehicle passenger roles, position, unknown load and component damage/repair',async f=>{const a=await f.actor('vehicle');const crew=[{id:'1',name:'Pilot',role:'Operator',position:'Front',actorUuid:'',weight:100},{id:'2',name:'Passenger',role:'Passenger',position:'Rear',actorUuid:'',weight:null}];validateCrew(crew);await a.update({'system.physical.passengers':crew});eq(crewRows(a).length,2);eq(crewWeight(crewRows(a)).weight,100);eq(crewWeight(crewRows(a)).known,false);ok(componentRows(a).length>=7);eq(damageChange({hp:5,max:10},'damage',9,'impact',reason).after,0);eq(damageChange({hp:5,max:10},'repair',9,'impact',reason).after,10);throws(()=>validateCrew([...crew,crew[0]]),/unique/);}],
 ['Encounter staging generates distinct points and closes polygon without placing tokens',()=>{const p=placementPoints({x:100,y:100,dx:50,dy:0,count:3});eq(p.length,3);eq(new Set(p.map(x=>x.x+':'+x.y)).size,3);eq(wallSegments([{x:0,y:0},{x:10,y:0},{x:10,y:10}],true).length,3);},'pure'],
 ['Session warnings report missing scene without creating an exploration dashboard',()=>{ok(sessionWarnings({scene:null,actors:[],combatants:[],messages:[]}).some(x=>String(x).includes('No active scene')));},'pure'],
]);
batch('socket','Actual Gem socket lifecycle and contextual ability gating',[
 ['Real host socket, no duplicate Gem, second host blocked, unsocket removes generated records',async f=>{
   const a=await f.actor('companion'),h=await f.embed(a,'tool',{name:'Socket fixture',system:{gemSlots:1,equipped:true}}),second=await f.embed(a,'tool',{system:{gemSlots:1,equipped:true}}),g=await f.embed(a,'gem',{system:{gemType:'Sulfur',gemSize:'tiny',compatibleSlots:['tool']}});
   const check=Gems.canSocket(h,g);ok(check.ok,check.reason);
   await Gems.socket(a,h.id,g.id);eq(h.system.embeddedGems.filter(x=>x===g.id).length,1);await Gems.socket(a,h.id,g.id);eq(h.system.embeddedGems.filter(x=>x===g.id).length,1);
   await Gems.socket(a,second.id,g.id);ok(!second.system.embeddedGems.includes(g.id));await Gems.unsocket(a,h.id,g.id);ok(!h.system.embeddedGems.includes(g.id));
   ok(!a.items.some(i=>i.getFlag(scope,'gemGranted')&&i.getFlag(scope,'hostItemId')===h.id));ok(!a.effects.some(e=>e.getFlag(scope,'gemHostItemId')===h.id));ok(a.items.get(g.id));
 }],
 ['D179 rail-only Synapsearm denies Gem socket',()=>eq(Gems.canSocket({name:'rail',type:'synapsearm',system:{gemSlots:1}},{type:'gem',system:{}}).ok,false),'pure'],
]);
batch('dialogs','Native V14 dialog interaction (WM, actual persistent records)',[
 ['Game pause artwork uses distinct static frame and counterclockwise rotor',async()=>{await ui.pause.render({force:true});const root=ui.pause.element;ok(root.querySelector('.comet-pause-frame'),'Static pause frame missing');const rotor=root.querySelector('.comet-pause-rotor');ok(rotor,'Pause rotor missing');ok(root.querySelector('figcaption'),'Native pause caption missing');ok(getComputedStyle(rotor).animationName==='comet-pause-counterclockwise'||matchMedia('(prefers-reduced-motion: reduce)').matches,'Pause rotor animation missing');},'read'],
 ['Native Settings retains scroll body; WasteMaster tools have independent tab',async f=>{const app=game.settings.sheet;const wasOpen=app.rendered;try{await app.render({force:true});app.changeTab('system','categories');const root=app.element;ok(root?.isConnected,'Native settings app not rendered');const main=root.querySelector('[data-application-part="main"] .scrollable');ok(main,'Native settings main scroll region missing');ok(main.classList.contains('comet-settings-scroll'),'Crichtonis settings scroll repair not attached');ok(!game.settings.menus.get('crichtonis.cometQuenchLauncher'),'Old WM launcher remains in Settings');ok(!root.querySelector('[data-cric-gm-settings-panel]'),'Old WM panel remains in Settings');const sidebar=ui.cometWM;ok(sidebar?.rendered,'WM sidebar not rendered');ok(sidebar.element.querySelector('[data-tool="comet-quench"]'),'Quench launcher missing from WM sidebar');ok(ui.sidebar.element.querySelector('[data-tab="cometWM"]'),'WM sidebar icon missing');const style=getComputedStyle(main);ok(['auto','scroll','overlay'].includes(style.overflowY),'Native Settings scroll is disabled: '+style.overflowY);if(main.scrollHeight>main.clientHeight){main.scrollTop=main.scrollHeight;ok(main.scrollTop>0,'Native Settings failed to scroll');main.scrollTop=0;}}finally{if(!wasOpen)await app.close();}}], 
 ['Graphical Quench diagnostics dialog renders and closes without requiring authorization',async f=>{const before=game.crichtonis.quench.status().armed;await driveDialogs(()=>game.crichtonis.quench.open(),[{title:'Comet Quench — development tests',action:'close'}]);eq(game.crichtonis.quench.status().armed,before);}],

 ['Equipment maintenance records confirmed HP and receipt via real dialog',async f=>{const a=await f.actor(),i=await f.embed(a,'gear',{system:{itemHealth:4}});await driveDialogs(()=>CometEquipmentService.maintenance(a,i),[{title:'Equipment maintenance: '+i.name,action:'ok',fields:{note:reason,hp:5,max:6}}]);eq(i.system.itemHealth,5);eq(i.getFlag(scope,'maxItemHealth'),6);eq(i.getFlag(scope,'maintenanceLog').at(-1).note,reason);ok(Object.values(a.getFlag(scope,'cometEquipmentReceipts')).some(r=>r.kind==='maintenance'&&r.state==='committed'));}],
 ['Workbench completion below confirmed threshold is rejected; confirmed material debit persists',async f=>{const j=await f.campaign(),a=await f.actor(),source=await f.item('tool'),material=await f.embed(a,'material',{system:{quantity:3}});const p=await newWorkbenchProject(a,source,{target:2,plan:reason},uid());const first={title:'Crafting / workbench projects',action:'ok',fields:{id:p.id}},detail=(op,amount,item='')=>({title:p.sourceName+' — project',action:'ok',fields:{op,amount,item,reason,confirm:true}});await rejects(()=>driveDialogs(()=>workbenchDialog(a),[first,detail('complete','0')]),/successes/);await rejects(()=>driveDialogs(()=>workbenchDialog(a),[first,detail('consume','1')]),/owned material/);await rejects(()=>driveDialogs(()=>workbenchDialog(a),[first,detail('consume','4',material.id)]),/quantity/);eq(material.system.quantity,3);await driveDialogs(()=>workbenchDialog(a),[first,detail('consume','1',material.id)]);eq(material.system.quantity,2);const h=j.getFlag(scope,'cometWorkbenchProjects')[p.id].history;eq(h.length,1);eq(h[0].state,'committed');eq(h[0].item,material.uuid);await driveDialogs(()=>workbenchDialog(a),[first,detail('progress','2')]);await driveDialogs(()=>workbenchDialog(a),[first,detail('complete','0')]);eq(j.getFlag(scope,'cometWorkbenchProjects')[p.id].state,'complete');}],
 ['Private worksheet creation through native dialog, source link persists and no item grant',async f=>{const s=await f.item('tool'),name=f.name+' worksheet';try{await driveDialogs(()=>openWorksheet(s.uuid),[{title:'Vendor and workbench worksheets',action:'ok',fields:{kind:'workbench',title:name,uuid:s.uuid}}]);}finally{const j=game.journal.find(x=>x.name===name&&x.getFlag(scope,'cometWorksheet'));if(j){f.track(j);for(const p of j.pages)if(p.sheet?.rendered)f.apps.push(p.sheet);}}const j=f.docs.find(x=>x.name===name);ok(j);eq(j.ownership.default,0);eq(j.pages.contents[0].system.sourceUuid,s.uuid);eq(j.pages.contents[0].type,'workbenchRecord');}],
 ['Handout reveal copies only selected page and revoke removes recipient access',async f=>{const [owner,other]=pair();await f.campaign();const src=await f.journal({flags:{crichtonis:{cometPlayerHandout:true}},pages:[{name:'Public',type:'text',text:{content:'Public fixture',format:1}},{name:'Private',type:'text',text:{content:'SECRET FIXTURE',format:1}}]});const page=src.pages.find(p=>p.name==='Public');let copy;try{await driveDialogs(()=>revealHandoutDialog(src.uuid),[{title:'Reveal selected handout',action:'ok',fields:{uuid:src.uuid,recipient:owner.id}},{title:'Choose exact player-facing page',action:'ok',fields:{page:page.id}},{title:'Confirm reveal',action:'yes'}]);}finally{copy=game.journal.find(j=>j.getFlag(scope,'cometRevealedSource')===src.uuid);if(copy)f.track(copy);}ok(copy);eq(copy.pages.size,1);ok(!JSON.stringify(copy.toObject()).includes('SECRET FIXTURE'));eq(copy.testUserPermission(owner,'OBSERVER'),true);eq(copy.testUserPermission(other,'OBSERVER'),false);await driveDialogs(()=>revokeHandoutDialog(),[{title:'Revoke handout access',action:'ok',fields:{id:copy.id,confirm:true}}]);eq(copy.testUserPermission(owner,'OBSERVER'),false);}],
]);

batch('containerCanvas','Native container marker and loot publication',[
 ['Create map marker, private backing stock, release actual quantity and transfer approved loot',async f=>{
   const s=await f.scene();await s.view();const end=Date.now()+20000;while(Date.now()<end&&!(canvas.ready&&canvas.scene?.id===s.id))await new Promise(r=>setTimeout(r,100));ok(canvas.ready&&canvas.scene?.id===s.id,'Fixture canvas did not become ready');
   await f.campaign();const a=await f.actor(),[owner]=pair(),name=f.name+' crate';let r;
   try{r=await createContainer({name,x:200,y:200});}finally{
     for(const store of game.actors)if(store.name==='Container — '+name&&store.getFlag(scope,'cometContainerBacking')?.scene===s.uuid){await store.setFlag(scope,'cometQuenchFixture',f.id);f.track(store);}
     for(const j of game.journal)if(j.name==='Loot — '+name&&j.getFlag(scope,'cometContainerJournal')?.scene===s.uuid)f.track(j);
   }
   ok(r?.note&&r?.actor&&r?.journal);eq(r.actor.ownership.default,0);eq(r.note.getFlag(scope,'cometLoot').open,false);const i=await f.embed(r.actor,'gear',{system:{quantity:2,weight:1}});
   await driveDialogs(()=>publishSource(r.note),[{title:'Release approved loot',action:'publish',fields:{pick0:true,qty0:1}}]);eq(r.note.getFlag(scope,'cometLoot').entries[0].qty,1);eq(canLootContainer(r.note,owner),true);
   const receipt=await executeTransfer({source:r.actor,destination:a,itemId:i.id,qty:1,requestId:uid(),reason,acceptOverload:true});eq(receipt.state,'committed');eq(r.actor.items.get(i.id).system.quantity,1);eq(a.items.get(receipt.destinationItem).system.quantity,1);
 }],
]);

batch('placeableTools','Native scene control registration and visibility',[
 ['Container actions registered under Tiles and Map Notes, not WasteMaster settings',async()=>{
  const {populateContainerSceneControls}=await import('../services/comet-loot-market.mjs');
  const make=()=>({tiles:{name:'tiles',tools:{}},notes:{name:'notes',tools:{}},tokens:{name:'tokens',tools:{}}});
  const wm=make(),player=make();populateContainerSceneControls(wm,true);populateContainerSceneControls(player,false);
  for(const k of ['tiles','notes'])for(const n of ['comet-designate-container','comet-drop-container','comet-manage-container']){
    ok(wm[k].tools[n]?.button);eq(typeof wm[k].tools[n].onChange,'function');eq(player[k].tools[n],undefined);
  }
  ok(player.tokens.tools.cometLootPlayer);
 },'pure'],
 ['WasteMaster scene and token requirements provide actionable feedback',async()=>{
  // UI-specific preconditions are checked in the Foundry runtime.
  const {wmToolRequirement}=await import('../services/gm-tools-service.mjs');
  ok(wmToolRequirement('comet-round-movement',{scene:{},selected:[],combat:null}));eq(wmToolRequirement('comet-party-manager',{scene:null,selected:[],combat:null}),null);
 },'read']
]);

// Regression for the V14 native status-effect constructor on unlinked tokens.
batch('defeatStatus','Defeated token designation and native status IDs',[
 ['All status registry keys have separate valid stable ActiveEffect document IDs',()=>{
  const a=buildCrichtonisStatusEffects(),b=buildCrichtonisStatusEffects();
  ok(a.length>2);eq(new Set(a.map(x=>x._id)).size,a.length);
  for(const x of a){ok(/^[A-Za-z0-9]{16}$/.test(x._id),x.id+' has an invalid document ID');eq(x.statuses[0],x.id);eq(a[x.id],x);eq(a[x._id],x);eq(b[x.id]._id,x._id);}
  eq(a.dead.id,'dead');eq(a.unconscious.id,'unconscious');
 },'pure'],
 ['Failed native status creation cannot write a defeated or loot flag',async()=>{
  const writes=[];const token={actor:{type:'npc',async toggleStatusEffect(){throw Error('Fixture native effect failure');}},actorLink:false,async setFlag(...args){writes.push(args)}};
  await rejects(()=>setDefeatedState(token,'dead'),/Fixture native effect failure/);eq(writes.length,0);
 },'pure'],
 ['Native V14 creates valid ActiveEffect instances from every configured status',async f=>{
  const a=await f.actor('npc');
  for(const cfg of Array.from(CONFIG.statusEffects)){
   const e=await CONFIG.ActiveEffect.documentClass.fromStatusEffect(cfg.id,{parent:a});
   ok(e,'No native effect for '+cfg.id);ok(/^[A-Za-z0-9]{16}$/.test(e.id),'Invalid native ID for '+cfg.id);ok(e.statuses.has(cfg.id),'Missing logical status '+cfg.id);
  }
 }],
 ['Mark Dead, Unconscious and Active on an independent token without changing its prototype or gear',async f=>{
  const a=await f.actor('npc'),i=await f.embed(a,'gear',{system:{quantity:3}}),s=await f.scene();
  const shared=await f.actor('npc',{flags:{crichtonis:{cometKeepLinked:true}}});
  const [x,y,z]=await s.createEmbeddedDocuments('Token',[
   {name:'Defeat fixture A',actorId:a.id,actorLink:false,x:100,y:100},
   {name:'Defeat fixture B',actorId:a.id,actorLink:false,x:300,y:100},
   {name:'Linked fixture',actorId:shared.id,actorLink:true,x:500,y:100}]);
  eq(x.actorLink,false);eq(y.actorLink,false);eq(z.actorLink,true);ok(x.actor.isToken&&y.actor.isToken);ok(/^[A-Za-z0-9]{16}$/.test(x.delta.id));ok(/^[A-Za-z0-9]{16}$/.test(y.delta.id));ok(x.delta.id!==y.delta.id);
  const count=()=>x.actor.effects.filter(e=>e.statuses.has('dead')||e.statuses.has('unconscious')).length;
  eq(defeatedToken(x),false);await rejects(()=>setDefeatedState(z,'dead'),/independent/);
  await setDefeatedState(x,'dead');eq(x.getFlag(scope,'cometDefeated').state,'dead');
  ok(x.actor.statuses.has('dead'));ok(!x.actor.statuses.has('unconscious'));eq(count(),1);eq(defeatedToken(x),true);
  await setDefeatedState(x,'dead');eq(count(),1);
  await setDefeatedState(x,'unconscious');ok(x.actor.statuses.has('unconscious'));ok(!x.actor.statuses.has('dead'));eq(count(),1);
  eq(x.getFlag(scope,'cometDefeated').state,'unconscious');eq(defeatedToken(x),true);
  await x.setFlag(scope,'cometLoot',{open:true,entries:[],revision:uid()});
  await setDefeatedState(x,'active');eq(count(),0);eq(defeatedToken(x),false);eq(x.getFlag(scope,'cometLoot').open,false);
  eq(x.getFlag(scope,'cometDefeated').state,'active');eq(defeatedToken(y),false);ok(!y.actor.statuses.has('dead'));ok(!a.statuses.has('dead'));
  eq(x.actor.items.get(i.id).system.quantity,3);eq(y.actor.items.get(i.id).system.quantity,3);eq(a.items.get(i.id).system.quantity,3);
 }],
 ['Actual WM designation dialog marks synthetic token and can decline loot publication',async f=>{
  const a=await f.actor('npc'),s=await f.scene(),[x]=await s.createEmbeddedDocuments('Token',[{name:'WM defeat dialog fixture',actorId:a.id,actorLink:false,x:100,y:100}]);
  await driveDialogs(()=>markDefeated(x),[{title:'Defeated token designation',action:'ok',fields:{state:'dead'}},{title:'Release actual gear?',action:'no'}]);
  eq(x.getFlag(scope,'cometDefeated').state,'dead');ok(x.actor.statuses.has('dead'));eq(defeatedToken(x),true);ok(!x.getFlag(scope,'cometLoot')?.open);
 }],
]);
