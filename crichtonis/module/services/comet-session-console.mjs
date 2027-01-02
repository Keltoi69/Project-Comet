import {interruptedDefense,reconcileDefenseReceipt} from './comet-defense-receipt.mjs';
import {npcProfileIssue} from './comet-npc-profile.mjs';
import {openCalendar,currentDate} from './comet-calendar-service.mjs';
import {runLiveAcceptance} from './comet-live-acceptance.mjs';
import {openAdventureJournalBrowser} from './comet-adventure-service.mjs';
import {openWorksheet} from './comet-worksheet-service.mjs';
import {openGearCatalog} from './comet-catalog-service.mjs';
import {serialFor,itemDenied,stockSerial} from './comet-integrity.mjs';
import {cargoReconciliationDialog} from './controlled-asset-service.mjs';
import {workbenchDialog} from './comet-workbench.mjs';
import {createRecordDialog} from './comet-record-pages.mjs';
import {migratePrivateNotesDialog} from './comet-private-notes.mjs';
import {reconcileEquipment} from './comet-equipment-service.mjs';
import {openPartyManagement,partyInbox} from './comet-party-service.mjs';
import {openSettlementManagement} from './comet-settlement-service.mjs';
import {openEncounterStaging,openAdventurePreparation} from './comet-encounter-staging.mjs';
import {actorKey,inspectInstances,resolveActor} from './comet-token-instances.mjs';
import {manageContainers,manageVendors,inventoryInbox,inventoryRecovery} from './comet-loot-market.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
import {CometAdvancementService} from './comet-advancement-service.mjs';
import {CometProfileEngine,abilityRoute} from './comet-profile-engine.mjs';
import {openWMDashboard} from './comet-dashboard-service.mjs';
import {openEncounterPrep,openLootRecord,openSessionSummary} from './comet-wm-workspace.mjs';
import {trackerDialog,revealHandoutDialog,revokeHandoutDialog} from './comet-campaign-service.mjs';
import {CrichtonisCombatService} from './combat-service.mjs';
import {CrichtonisCorruptionService} from './corruption-service.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??''));
const activeGM=()=>{CometCampaignService.requireGM();if(game.users?.activeGM&&game.users.activeGM.id!==game.user.id)throw Error('Only the active WM may resolve requests.');};
export function sessionWarnings({scene,actors,combatants,messages}){
 const warnings=[];
 if(!scene)warnings.push('No active scene.');
 else if(!Number.isFinite(Number(scene.grid?.distance))||Number(scene.grid?.distance)<=0)warnings.push('Confirm the scene tactical scale.');
 for(const actor of actors){
  const issue=npcProfileIssue(actor);if(issue)warnings.push(actor.name+': '+issue);
  if(actor.type==='character'&&!actor.system?.creation?.finalized)warnings.push(actor.name+': creation not finalized.');
  for(const i of actor.items??[]){
   if(i.flags?.crichtonis?.lootSuggestion)continue;
   if(i.system?.consumesAmmo&&!i.flags?.crichtonis?.ammoProfile?.confirmed)warnings.push(actor.name+': '+i.name+' needs ammunition profile.');
   if((i.system?.embeddedGems??[]).some(id=>!Array.from(actor.items??[]).some(g=>g.id===id&&g.type==='gem')))warnings.push(actor.name+': '+i.name+' has missing Gem link.');
  }
 }
 const counts=new Map();
 for(const c of combatants){if(c.initiative==null)warnings.push((c.name??c.actor?.name??'Combatant')+': initiative missing.');if(c.actor?.uuid)counts.set(actorKey(c.actor),(counts.get(actorKey(c.actor))??0)+1);}
 for(const [id,n] of counts)if(n>1)warnings.push('Multiple combatants share Actor '+id+'; round ledger is Actor scoped. Use unlinked tokens or WM reconcile.');
 for(const m of messages)if(m.flags?.crichtonis?.resolvingDefense)warnings.push('Defense receipt '+m.id+' requires reconciliation; do not replay.');
 return warnings;
}
function messages(){return Array.from(game.messages??[])}
export function amplifierTotal(records,actorUuid){return records.filter(r=>r.actor===actorUuid&&r.verified===true).reduce((n,r)=>n+Number(r.amount||0),0)}
export async function recordAmplifierExposure(actor=globalThis.canvas?.tokens?.controlled?.[0]?.actor){
 activeGM();if(actor?.type!=='character'||!/psychshow/i.test(actor.system?.occupation??''))return ui.notifications.warn('Select a Psychshow character.');
 const journal=await CometCampaignService.campaignJournal(),items=Array.from(actor.items??[]).filter(i=>/amplifier/i.test([i.name,i.system?.subtype,i.system?.category].join(' '))&&!i.system?.disabled);
 if(!items.length)return ui.notifications.warn('No identified owned amplifier; verify source and acquisition first.');
 const data=await readForm('Verify amplifier-specific exposure — D130','<form><p>Record only actual, already applied Crichtonium amplifier corruption. This does not add corruption or count other exposure or cleansing. Each independently identified event is recorded once.</p><label>Amplifier<select name="item">'+items.map(i=>'<option value="'+e(i.id)+'">'+e(i.name)+'</option>').join('')+'</select></label><label>Unique event / source reference<input name="event"></label><label>Actual amplifier corruption amount<input name="amount" type="number" min="0" step="any"></label><label><input name="verified" type="checkbox"> Confirm documented amplifier-specific exposure already applied</label></form>',['item','event','amount','verified']);
 if(!data?.verified||!data.event.trim()||!Number.isFinite(Number(data.amount))||Number(data.amount)<=0)return;
 const records=journal.getFlag('crichtonis','cometAmplifierExposure')??[],item=items.find(i=>i.id===data.item);if(!item)return;
 if(records.some(r=>r.actor===actor.uuid&&r.event===data.event.trim()))return ui.notifications.warn('Already recorded.');
 if(!await confirmCricDialog({title:'Verify exposure',content:'<p>'+e(item.name)+': '+e(data.amount)+' verified amplifier corruption from '+e(data.event)+'. No HP or corruption changed.</p>'}))return;
 const latest=journal.getFlag('crichtonis','cometAmplifierExposure')??[];
 if(latest.some(r=>r.actor===actor.uuid&&r.event===data.event.trim()))return ui.notifications.warn('Already recorded.');
 const next=[...latest,{actor:actor.uuid,item:item.uuid,event:data.event.trim(),amount:Number(data.amount),verified:true,by:game.user.id,at:Date.now()}];
 await journal.setFlag('crichtonis','cometAmplifierExposure',next);
 const threshold=Math.floor(amplifierTotal(next,actor.uuid)/2);
 await actor.setFlag('crichtonis','cometVerifiedAmplifierThreshold',threshold);
 await CrichtonisCorruptionService.sync(actor,{postChat:false});
}
// Source-validated request list; select current targets yourself. Never trust player-authored payloads as execution authority.
export async function abilityInbox(){
 activeGM();
 const journal=await CometCampaignService.campaignJournal(),reviewed=journal.getFlag('crichtonis','cometReviewedAbilityRequests')??{};
 const pending=messages().filter(m=>m.flags?.crichtonis?.cometAbilityRequest?.status==='pending'&&!reviewed[m.id]);
 if(!pending.length)return ui.notifications.info('No unresolved ability requests.');
 const v=await readForm('Ability request inbox','<form><label>Request<select name="id">'+pending.map(m=>'<option value="'+e(m.id)+'">'+e(String(m.content??'').replace(/<[^>]*>/g,' ').slice(0,180))+'</option>').join('')+'</select></label><label>Review<select name="mode"><option value="open">Open source Actor for review</option><option value="resolve">Resolve using currently selected WM targets</option><option value="close">Dismiss / record manual resolution</option></select></label><label>Review notes<textarea name="note"></textarea></label></form>',['id','mode','note']);if(!v)return;
 const msg=pending.find(m=>m.id===v.id),req=msg?.flags?.crichtonis?.cometAbilityRequest;if(!req)return;
 const actor=await resolveActor(req.actorUuid),item=actor?.items?.get(req.itemId);
 const sender=game.users.get(msg.author?.id??msg.user?.id??msg._source?.author);
 if(!actor||!item||!sender||!actor.testUserPermission(sender,'OWNER'))return ui.notifications.warn('Request source or ownership no longer valid; review manually.');
 if(v.mode==='open')return actor.sheet.render({force:true});
 return serialFor('ability-inbox:'+journal.uuid,async()=>{
 if(journal.getFlag('crichtonis','cometReviewedAbilityRequests')?.[msg.id])return ui.notifications.warn('Already reviewed or claimed; inspect the receipt before retry.');
 if(v.mode==='resolve'){
  const p=abilityRoute(item,actor);if(p.route==='blocked'||p.id!==req.profile)return ui.notifications.warn('Profile changed; review actor directly.');
  if(!await confirmCricDialog({title:'Review source request',content:'<p>'+e(actor.name)+' — '+e(item.name)+'</p><p>Requested targets: '+e((await Promise.all((req.targets??[]).map(async uuid=>{const d=await fromUuid(uuid).catch(()=>null);return (d?.name??'Unavailable')+' ('+uuid+')'}))).join(', '))+'</p><p>Only your currently selected targets will be used. Confirm source and eligibility again in the actual activation.</p>'}))return;
  if(journal.getFlag('crichtonis','cometReviewedAbilityRequests')?.[msg.id])return ui.notifications.warn('Already reviewed.');
  const claim={actor:actor.uuid,item:item.id,state:'prepared',by:game.user.id,at:Date.now()};
  const save=async state=>journal.setFlag('crichtonis','cometReviewedAbilityRequests',{...(journal.getFlag('crichtonis','cometReviewedAbilityRequests')??{}),[msg.id]:{...claim,state}});
  await save('prepared');
  try{const result=await item.activate({actor});if(result==null){await save('needs-reconciliation');return ui.notifications.warn('No confirmed result; inspect original action and receipt before retrying.');}v.note=v.note||'WM resolved via owned source item.';}catch(err){await save('needs-reconciliation');return ui.notifications.warn('Activation interrupted; compare actual state before retrying.');}
 }else if(v.mode==='close'){if(!v.note.trim()||!await confirmCricDialog({title:'Close request',content:'<p>'+e(v.note)+'</p>'}))return;}
 else return;
 await journal.setFlag('crichtonis','cometReviewedAbilityRequests',{...(journal.getFlag('crichtonis','cometReviewedAbilityRequests')??{}),[msg.id]:{actor:actor.uuid,item:item.id,note:v.note,state:'closed',by:game.user.id,at:Date.now()}});
 });
}
export async function defenseInbox(){
 activeGM();const all=messages().filter(m=>m.flags?.crichtonis?.pendingDefense||interruptedDefense(m.flags?.crichtonis));
 if(!all.length)return ui.notifications.info('No pending or interrupted defense cards.');
 const v=await readForm('Unresolved defense cards','<form><p>Inspect original receipt and actual target. Interrupted cards can only be reconciled, never replayed.</p><select name="id">'+all.map(m=>'<option value="'+e(m.id)+'">'+e(m.id)+' · '+e(interruptedDefense(m.flags?.crichtonis)?'RECONCILE — '+(m.flags.crichtonis.defenseReceipt?.phase??'legacy phase unknown'):'Pending')+' · '+e(String(m.content??'').replace(/<[^>]*>/g,' ').slice(0,100))+'</option>').join('')+'</select></form>',['id']);if(!v)return;
 const m=all.find(m=>m.id===v.id),d=m?.flags?.crichtonis;if(!d)return;
 if(interruptedDefense(d)){
  if(CrichtonisCombatService.isDefenseResolutionActive(m.id))return ui.notifications.warn('Defense is still being processed. Wait before reconciling.');
  const r=d.defenseReceipt??{};
  const review=await readForm('Reconcile interrupted defense','<form><p>Last recorded phase: '+e(r.phase??'legacy unknown')+'. Review current target HP, cover, blockers, dodge, conditions and result card '+e(r.resultMessageId??'not recorded')+'. Some writes may have succeeded even when the next checkpoint failed. This action closes the card only; it does not modify HP, restore equipment or reroll.</p><label>Reconciliation notes (visible to original card recipients; no secret information)<textarea name="note"></textarea></label><label><input type="checkbox" name="confirm"> I inspected actual documents and completed any necessary manual corrections</label></form>',['note','confirm'],'Close reconciled card');
  if(!review?.confirm)return;activeGM();
  if(CrichtonisCombatService.isDefenseResolutionActive(m.id))return ui.notifications.warn('Defense is still being processed.');
  const current=m.flags?.crichtonis;
  const receipt=reconcileDefenseReceipt(current,{note:review.note,userId:game.user.id});
  return m.update({'flags.crichtonis.defenseReceipt':receipt,'flags.crichtonis.pendingDefense':false,'flags.crichtonis.resolvingDefense':false});
 }
 const target=await resolveActor(d.targetActorUuid);if(!target)return ui.notifications.warn('Original target unavailable.');
 const items=Array.from(target.items??[]).filter(i=>!itemDenied(i)&&Number(i.system?.itemHealth)>0&&Number(i.system?.block??i.system?.blockRating??0)>0);
 const form=await readForm('Defense — '+target.name,'<form><p>Original incoming damage: '+e(d.baseDamage)+'; successes '+e(d.attackRoll?.successes)+'; location '+e(d.limb)+'.</p><label>Defense<select name="defense"><option>none</option><option>dodge</option><option>block</option><option>mitigation</option></select></label><label>If dodge fails<select name="follow"><option>none</option><option>block</option><option>mitigation</option></select></label><label>Blocking item<select name="blocker"><option value="">None</option>'+items.map(i=>'<option value="'+e(i.id)+'">'+e(i.name)+'</option>').join('')+'</select></label><label><input name="cover" type="checkbox" checked> Resolve eligible shared cover</label><label><input name="confirm" type="checkbox"> Confirm original attack, target and choice with defender</label></form>',['defense','follow','blocker','cover','confirm']);
 if(!form?.confirm)return;
 return CrichtonisCombatService.resolvePendingDefenseMessage(m,form.defense,form.blocker,form.follow,form.cover);
}
export async function openRecoveryQueue(){
 activeGM();
 const j=await CometCampaignService.campaignJournal();
 const sets=[['Advancement',Object.values(j.getFlag('crichtonis','cometAdvancementTransactions')??{})],['Ability',Object.values(j.getFlag('crichtonis','cometAbilityReceipts')??{})],['Amplifier',j.getFlag('crichtonis','cometAmplifierAwards')??[]]];
 const rows=sets.flatMap(([kind,records])=>records.filter(r=>['prepared','committing','reversing','needs-reconciliation'].includes(r.state)||r.historyPending).map(r=>({kind,...r})));
 if(!rows.length)return ui.notifications.info('No incomplete private transaction receipts.');
 await readForm('WM transaction recovery — review only','<form><p>Do not blindly replay these receipts. Compare the recorded delta and live documents; restore from a backup or apply an explicit correction. This list is read-only.</p><ul>'+rows.map(r=>'<li><strong>'+e(r.kind)+' '+e(r.id)+'</strong> · '+e(r.actor)+' · '+e(r.state)+' · '+e(r.error??r.summary??r.profile??'Review source and actual effects')+'</li>').join('')+'</ul></form>',[],'Close');
}

export async function openSessionConsole(){
 activeGM();const scene=globalThis.canvas?.scene,combat=game.combat;
 const actors=Array.from(new Map((globalThis.canvas?.tokens?.placeables??[]).filter(t=>t.actor).map(t=>[actorKey(t.actor),t.actor])).values());
 const msgs=messages(),checks=sessionWarnings({scene,actors,combatants:Array.from(combat?.combatants??[]),messages:msgs});
 const options={calendar:openCalendar,liveAcceptance:runLiveAcceptance,adventureLibrary:openAdventureJournalBrowser,worksheets:openWorksheet,catalog:openGearCatalog,cargo:cargoReconciliationDialog,psychicRecovery:psychicRestorationReview,workbench:()=>workbenchDialog(),records:()=>createRecordDialog(),privateNotes:migratePrivateNotesDialog,revokeHandout:revokeHandoutDialog,gearRecovery:equipmentRecovery,party:openPartyManagement,partyRequests:partyInbox,settlements:openSettlementManagement,staging:openEncounterStaging,maps:openAdventurePreparation,instances:inspectInstances,containers:manageContainers,market:manageVendors,inventory:inventoryInbox,inventoryRecovery, recovery:openRecoveryQueue,combat:openWMDashboard,defense:defenseInbox,abilities:abilityInbox,advancement:()=>CometAdvancementService.dialog(),amplifier:()=>recordAmplifierExposure(),prep:openEncounterPrep,loot:openLootRecord,clocks:trackerDialog,handout:revealHandoutDialog,wrap:openSessionSummary,journal:()=>CometCampaignService.openCampaign()};
 const titles={calendar:"Merchant calendar / rest",liveAcceptance:"Native smoke test (disposable world ONLY)",adventureLibrary:"Adventure reference library / handouts",worksheets:"Vendor / workbench planning worksheets",catalog:"Gear Box reference catalog (optional)",cargo:'Reconcile legacy linked-asset cargo',psychicRecovery:'Psychic Vampirism restoration records',workbench:'Crafting and workbench projects',records:'Create structured campaign journal',privateNotes:'Migrate private Actor notes (backup required)',revokeHandout:'Revoke handout access',gearRecovery:'Equipment transaction recovery',party:'Party management',partyRequests:'Party stock requests',settlements:'Settlement management',staging:'Encounter staging and reinforcement waves',maps:'Adventure map preparation',instances:'Independent NPC instances',containers:'Manage actual loot and containers',market:'Vendor stock and trading',inventory:'Loot and trade request inbox',inventoryRecovery:'Inventory transaction recovery',recovery:'Incomplete transaction receipts (review only)',combat:'Combat dashboard',defense:'Pending defenses',abilities:'Ability requests',advancement:'Character advancement',amplifier:'Verify amplifier exposure (D130)',prep:'Encounter preparation',loot:'Loot ledger',clocks:'Faction clocks / Heat',handout:'Reveal handout',wrap:'Session wrap-up',journal:'Private campaign journal'};
 const v=await readForm('WasteMaster session console','<form><p>'+e(scene?.name??'No scene')+' · '+e(game.crichtonis?.calendar?.current?.()?.label??'')+' · round '+e(combat?.round??'—')+' · '+actors.length+' scene actors · '+msgs.filter(m=>m.flags?.crichtonis?.pendingDefense||interruptedDefense(m.flags?.crichtonis)).length+' unresolved defenses.</p><details open><summary>Readiness check ('+checks.length+')</summary><ul>'+checks.map(i=>'<li>'+e(i)+'</li>').join('')+'</ul></details><label>Session workflow<select name="tool">'+Object.keys(options).map(k=>'<option value="'+k+'">'+e(titles[k])+'</option>').join('')+'</select></label></form>',['tool'],'Open workflow');
 if(v&&options[v.tool])return options[v.tool]();
}
export async function openPlayerJournals(actor){
 if(!actor?.isOwner&&!game.user?.isGM)return;
 if(game.user?.isGM)await CometCampaignService.linkedJournals(actor);
 const links=actor.getFlag('crichtonis','cometJournals')??{};
 for(const [kind,uuid] of Object.entries(links)){
  const j=await fromUuid(uuid).catch(()=>null);
  if(j?.documentName==='JournalEntry'&&j.getFlag('crichtonis','cometActorUuid')===actor.uuid&&j.getFlag('crichtonis','cometJournalKind')===kind&&j.testUserPermission(game.user,'OBSERVER'))j.sheet.render({force:true});
 }
 if(!Object.keys(links).length)ui.notifications.warn('Ask the WM to initialize linked character journals.');
}

async function equipmentRecovery(){
 activeGM();
 const rows=Array.from(new Map([...Array.from(game.actors),...Array.from(game.scenes??[]).flatMap(s=>Array.from(s.tokens??[]).map(t=>t.actor).filter(Boolean))].map(a=>[actorKey(a),a])).values()).flatMap(a=>[...Object.values(a.getFlag('crichtonis','cometEquipmentReceipts')??{}),...Object.values(a.getFlag('crichtonis','cometDayReceipts')??{})].filter(r=>['prepared','needs-reconciliation'].includes(r.state)).map(r=>({a,r})));
 if(!rows.length)return ui.notifications.info('No incomplete equipment receipts.');
 const v=await readForm('Equipment recovery','<form><p>Inspect actual stock and action ledger; manually correct before marking reconciled. No automatic replay.</p><select name="row">'+rows.map(({a,r},i)=>'<option value="'+i+'">'+e(a.name)+' · '+e(r.kind)+' · '+e(r.id)+' · '+e(JSON.stringify(r.before))+'</option>').join('')+'</select><label>Actual inspected correction<textarea name="note"></textarea></label></form>',['row','note']);
 if(v?.note.trim()){const row=rows[Number(v.row)];if(row?.r.kind==='daily upkeep'){
  await stockSerial(async()=>{const all=row.a.getFlag('crichtonis','cometDayReceipts')??{},r=all[row.r.id];if(!r||!['prepared','needs-reconciliation'].includes(r.state))return;await row.a.setFlag('crichtonis','cometDayReceipts',{...all,[r.id]:{...r,state:'wm-reconciled',note:v.note,by:game.user.id}})});
 }else if(row)await reconcileEquipment(row.a,row.r.id,v.note)}
}

async function psychicRestorationReview(){
 activeGM();const j=await CometCampaignService.campaignJournal(),all=j.getFlag('crichtonis','cometPsychicReceipts')??{},rows=Object.values(all).filter(r=>r.state==='manual-restoration-pending');
 if(!rows.length)return ui.notifications.info('No pending source-documented psychic restoration.');
 const v=await readForm('Psychic Vampirism — manual restoration review','<form><p>Record only actual approved restoration to a documented eligible feature or impairment. No ordinary HP, universal Power, or invented resource.</p><select name="id">'+rows.map(r=>'<option value="'+e(r.id)+'">'+e(r.actor)+' · '+e(r.restoration)+' · up to '+r.amount+'</option>').join('')+'</select><label>Actual outcome and source<textarea name="note"></textarea></label><label>Actual restored amount<input name="amount" type="number" min="0" step="any"></label></form>',['id','note','amount']);
 if(!v?.note.trim()||v.amount==='')return;const r=j.getFlag('crichtonis','cometPsychicReceipts')?.[v.id],n=Number(v.amount);
 if(!r||r.state!=='manual-restoration-pending'||!Number.isFinite(n)||n<0||n>r.amount)throw Error('Eligible amount or receipt changed.');
 await j.setFlag('crichtonis','cometPsychicReceipts',{...j.getFlag('crichtonis','cometPsychicReceipts'),[r.id]:{...r,state:'resolved',restored:n,note:v.note,reviewer:game.user.id}});
}
