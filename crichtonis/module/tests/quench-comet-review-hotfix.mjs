import {batch,ok,eq,throws,near,uid} from './quench-fixtures.mjs';
import {normalizeActorLanguages,actorLanguageMirrorNames} from '../data/comet-actor-languages.mjs';
import {actorKnowsLanguage,actorLanguageNames} from '../services/comet-language-contract.mjs';
import {escapeMarkup,safeMediaPath,appearanceBackgroundStyle,selectedBlockerIds} from '../utils/comet-safe-markup.mjs';
import {furthestWizardStep,wizardStepReachable} from '../data/comet-wizard-progress.mjs';
import {actorDefaultImage} from '../ui/default-art.mjs';
import {shouldRefreshAppearance} from '../ui/appearance-manager.mjs';
import {approveTokenMove,roundLedger,rememberRoundMessage,executeRoundRequest,unresolvedRoundRequests} from '../services/comet-round-service.mjs';
import {actorKey} from '../services/comet-token-instances.mjs';
import {requireQuenchDependency} from './quench-guard.mjs';
batch('reviewHotfix','0.12.26 live review regressions',[
 ['Language mirrors retain explicit modes and discard corrupt placeholders',()=>{
  const rows=normalizeActorLanguages(['Trade Talk',{name:'Mystongue',grantMode:'readWrite',notes:'Fixed literacy'},'[object Object]',{name:'Mystongue',spoken:false,read:true}]);
  eq(rows.length,2);const m=rows.find(x=>x.name==='Mystongue');eq(m.spoken,false);eq(m.read,true);eq(m.write,true);eq(m.notes,'Fixed literacy');
  eq(rows.find(x=>x.name==='Trade Talk').write,null);eq(actorLanguageMirrorNames(rows).join(','),'Mystongue,Trade Talk');
 },'pure'],
 ['Owned language entries override the mirror and preserve modality',()=>{
  const a={system:{languages:[{name:'Trade Talk',grantMode:'full'},{name:'Mystongue',grantMode:'readWrite'}]},items:[{name:'Trade Talk',type:'language',system:{spoken:true,read:false,write:false}}]};
  eq(actorKnowsLanguage(a,'Trade Talk','write'),false);ok(actorKnowsLanguage(a,'Mystongue','write'));eq(actorKnowsLanguage(a,'Mystongue','spoken'),false);eq(actorLanguageNames(a).sort().join(','),'Mystongue,Trade Talk');
 },'pure'],
 ['HTML attributes and CSS URLs do not accept injection; all selected blockers retained',()=>{
  eq(escapeMarkup('<img "a" onerror=\'b\'>'),'&lt;img &quot;a&quot; onerror=&#39;b&#39;&gt;');
  for(const path of ['javascript:alert(1)','data:text/html,foo','//example.org/x','a\\b','https://a:b@example.org/'])eq(safeMediaPath(path),'');
  const style=appearanceBackgroundStyle("art/a');color:red;('x.png");ok(style.includes('%27%29%3b'));ok(!style.includes(';color:'));
  eq(selectedBlockerIds({selectedOptions:[{value:'cover'},{value:'shield'},{value:''}]}).join(','),'cover,shield');
 },'pure'],
 ['Visited wizard steps survive backwards navigation',()=>{
  eq(furthestWizardStep('identity','review'),'review');ok(wizardStepReachable('review','identity','review'));eq(wizardStepReachable('review','identity','origins'),false);eq(furthestWizardStep('stats','origins'),'stats');
 },'pure'],
 ['Appearance effect writes are restricted to designated WM or originating owner',()=>{
  const a={system:{},isOwner:true},wm={id:'wm',isGM:true},other={id:'other',isGM:true},player={id:'player'};
  ok(shouldRefreshAppearance(a,'player',wm,wm));eq(shouldRefreshAppearance(a,'other',other,wm),false);
  eq(shouldRefreshAppearance(a,'player',player,wm),false);ok(shouldRefreshAppearance(a,'player',player,null));eq(shouldRefreshAppearance({system:{},isOwner:false},'player',player,null),false);
  ok(actorDefaultImage('npc').endsWith('/npcs/npc.svg'));ok(actorDefaultImage('companion').endsWith('/creatures/creature.svg'));
 },'pure'],
 ['Movement over allowance does not modify the ledger; hook cache is bounded',()=>{
  const state=roundLedger(null,'enc',1,20);throws(()=>approveTokenMove(state,21),/exceeds/);eq(state.spent,0);near(approveTokenMove(state,5).remaining,15);
  const cache=new Map();for(let i=0;i<2200;i++)ok(rememberRoundMessage(cache,String(i),i));ok(cache.size<=2048);eq(rememberRoundMessage(cache,'2199',2200),false);ok(rememberRoundMessage(cache,'2199',200000));eq(cache.size,1);
 },'pure'],
 ['Native language update preserves objects and known names on the character',async f=>{
  const a=await f.actor('character',{system:{languages:[{name:'Mystongue',grantMode:'readWrite',spoken:false,read:true,write:true}]}});
  await a.update({'system.languages':['Trade Talk',{name:'Mystongue',grantMode:'readWrite',spoken:false,read:true,write:true}]});
  const names=actorLanguageNames(a);ok(names.includes('Trade Talk'));ok(names.includes('Mystongue'));ok(!names.includes('[object Object]'));ok(actorKnowsLanguage(a,'Mystongue','write'));eq(actorKnowsLanguage(a,'Mystongue','spoken'),false);
 }],
 ['Native NPC has regular tabs and specific actor art',async f=>{
  const a=await f.actor('npc');const el=await f.render(a,['.sheet-tabs[data-group="primary"]']);ok(!el.querySelector('.cric-sheet-shell--creation'));ok(a.img.endsWith('/npcs/npc.svg'));
 }],
 ['Wizard opens Review and returns from Identity, with portrait fallback',async f=>{
  const a=await f.actor('character',{flags:{crichtonis:{creationWorkflow:'wizard'}},system:{creation:{step:'review',furthestStep:'review',finalized:false}}});
  const {openCrichtonisCreationWizard}=await import('../sheets/creation-wizard.mjs');
  const app=openCrichtonisCreationWizard(a);f.apps.push(app);await app._crichtonisRenderPromise;
  const wait=async pred=>{const end=Date.now()+8000;while(Date.now()<end){if(pred())return;await new Promise(r=>setTimeout(r,50));}throw Error('Wizard did not reach expected state');};
  await wait(()=>app.element?.querySelector('[data-step-nav="identity"]'));
  for(const img of app.element.querySelectorAll('.cric-wizard__portrait img,img'))ok(img.getAttribute('src'),'Empty portrait source');
  app.element.querySelector('[data-step-nav="identity"]').click();
  await wait(()=>app.element?.querySelector('[data-step-panel="identity"].is-active'));
  ok(!app.element.querySelector('[data-step-nav="review"]').disabled,'Previously visited Review locked');
  app.element.querySelector('[data-step-nav="review"]').click();
  await wait(()=>app.element?.querySelector('[data-step-panel="review"].is-active'));
 }],
 ['Manual creation renders each owned feature once with an item-sheet control',async f=>{
  const a=await f.actor('character',{flags:{crichtonis:{creationWorkflow:'manual'}},system:{creation:{step:'manual',finalized:false}}});
  const item=await f.embed(a,'occupation',{name:'Quench occupation'});
  const el=await f.render(a,['.item-edit[data-item-id="'+item.id+'"]']);
  eq(el.querySelectorAll('button.item-edit[data-item-id="'+item.id+'"]').length,1);
 }],
 ['Five local condition and kit icons fetch successfully',async()=>{
  for(const icon of ['droplet','smoke','ice-aura','daze','diamond']){const res=await fetch('systems/crichtonis/assets/icons/status/'+icon+'.svg');ok(res.ok,'Missing '+icon);ok((await res.text()).includes('<svg'));}
 },'read'],
 ['Native token movement reserves distance before position changes and refuses over-budget moves',async f=>{
  requireQuenchDependency(game.users?.activeGM?.id===game.user.id&&!game.combat,'Active WasteMaster and no existing combat required');
  const a=await f.actor('npc',{flags:{crichtonis:{cometKeepLinked:true}}});
  const sc=await f.scene({grid:{type:0,size:100,distance:5,units:'ft'}});
  const [t]=await sc.createEmbeddedDocuments('Token',[{actorId:a.id,actorLink:true,name:a.name,x:200,y:200}]);ok(t);
  const c=await f.create(Combat,{active:true,scene:sc.id,round:0,turn:null});
  await c.createEmbeddedDocuments('Combatant',[{actorId:a.id,tokenId:t.id,sceneId:sc.id,initiative:1}]);c.setupTurns();await c.startCombat();
  requireQuenchDependency(game.combat?.id===c.id,'Fixture combat must be active');
  await a.setFlag('crichtonis','tacticalAllowance',20);
  const args={key:c.id+':'+c.round,uuid:actorKey(a),kind:'tokenMove',tokenUuid:t.uuid,from:{x:200,y:200},waypoints:[]};
  let r=await executeRoundRequest(a,{...args,id:uid(),to:{x:800,y:200}},game.user);eq(r.ok,false);eq(t.x,200);eq(unresolvedRoundRequests(a).length,0);
  const approved={...args,id:uid(),to:{x:300,y:200}};r=await executeRoundRequest(a,approved,game.user);ok(r.ok,r.error);eq(t.x,300);near(a.getFlag('crichtonis','roundMovement').spent,5);
  ok((await executeRoundRequest(a,approved,game.user)).ok);near(a.getFlag('crichtonis','roundMovement').spent,5);
 }],
 ['Native rejected round request is terminal; retry with a new ID succeeds without duplicate debit',async f=>{
  requireQuenchDependency(game.users?.activeGM?.id===game.user.id,'Designated active WasteMaster required');
  const a=await f.actor('npc');await f.combat([a]);await a.setFlag('crichtonis','tacticalAllowance',20);
  const base={key:game.combat.id+':'+game.combat.round,uuid:actorKey(a),kind:'move'},bad={...base,id:uid(),distance:21};
  const fail=await executeRoundRequest(a,bad,game.user);eq(fail.ok,false);eq(unresolvedRoundRequests(a).length,0);
  const good={...base,id:uid(),distance:5},reply=await executeRoundRequest(a,good,game.user);ok(reply.ok,reply.error);near(reply.state.spent,5);
  const again=await executeRoundRequest(a,good,game.user);ok(again.ok);near(a.getFlag('crichtonis','roundMovement').spent,5);
 }]
]);
