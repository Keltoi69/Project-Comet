import './quench-build-smoke.mjs';
import './quench-content-quality-smoke.mjs';
import './quench-content-canon-smoke.mjs';
import './quench-creation-smoke.mjs';
import './quench-creation-matrix-smoke.mjs';
import './quench-mechanics-smoke.mjs';
import './quench-effects-smoke.mjs';
import './quench-scene-smoke.mjs';
import './quench-dragdrop-smoke.mjs';
import './quench-permissions-smoke.mjs';
import './quench-settings-smoke.mjs';
import './quench-assets-smoke.mjs';
import './quench-chat-smoke.mjs';
import './quench-ui-layout-smoke.mjs';
import './quench-cleanup-smoke.mjs';
import './quench-deprecations-smoke.mjs';
import './quench-migration-smoke.mjs';
import './quench-regression-smoke.mjs';

console.log('Crichtonis | Expanded Quench smoke test index loaded');
import './quench-comet-combat.mjs';
import './quench-comet-transactions.mjs';
import './quench-comet-content.mjs';
import './quench-comet-wm.mjs';
import './quench-comet-calendar.mjs';
import './quench-comet-appearance.mjs';
import './quench-comet-v3-origins.mjs';
import './quench-comet-review-hotfix.mjs';
import './quench-comet-core-reference.mjs';
import './quench-comet-map-drafts.mjs';
import './quench-comet-development29.mjs';
import './quench-comet-development30.mjs';
import './quench-comet-development31.mjs';
import './quench-comet-development32.mjs';
import './quench-comet-development34.mjs';
import './quench-comet-development35.mjs';
import './quench-comet-development36.mjs';
import './quench-comet-development37.mjs';
import './quench-comet-development38.mjs';
import './quench-comet-development39.mjs';
import './quench-comet-development40.mjs';
import './quench-comet-canon-v35.mjs';
import {armQuench,disarmQuench,quenchStatus,worldDocuments,documentDelta,QUENCH_CONFIRMATION,QuenchBlockedError,assertFreshRun} from './quench-guard.mjs';
import {quenchInventory} from './quench-fixtures.mjs';
import {ensureQuenchResultsUI} from './quench-ui-ready.mjs';
import {CricDialogV2} from '../utils/dialog-v14.mjs';
let launch=null,launchBaseline=[];
import {selectPlan,validatePlanModules} from './quench-plans.mjs';
function batches(plan='full'){return selectPlan(plan,quenchInventory.map(b=>b.id),globalThis.crichtonisRegisteredSmokeBatches??[]);}
function checkSupplements(plan){validatePlanModules(plan,id=>game.modules.get(id)?.active);}
function preflight(plan='base-only'){
 const s=quenchStatus(),blockers=[...s.runBlockers];
 let selected=[];
 try{checkSupplements(plan);selected=batches(plan);if(!selected.length)blockers.push('No batches registered for this plan.');if(selected.some(id=>!(globalThis.crichtonisRegisteredSmokeBatches??[]).includes(id)))blockers.push('Selected batches not registered. Wait for Quench initialization.');}catch(err){blockers.push(String(err.message??err));}
 if(!globalThis.quench?.runBatches||!game.modules.get('quench')?.active)blockers.push('Enable the Quench module first.');
 if(['preparing','running'].includes(launch?.state))blockers.push('A launcher run is already in progress.');
 return {...s,plan,selected,canStart:!blockers.length,startBlockers:blockers,system:game.system.version,foundry:game.release?.display??game.version,quench:game.modules.get('quench')?.version??null,activeModules:Array.from(game.modules.values()).filter(m=>m.active).map(m=>({id:m.id,version:m.version}))};
}
async function launchPlan(plan){
 const check=preflight(plan);
 if(!check.canStart)return {ok:false,preflight:check};
 try{await run(plan);return {ok:true,launch};}
 catch(err){return {ok:false,error:String(err.message??err),preflight:preflight(plan)};}
}
function completeLaunch(){
 if(launch?.state!=='running')return;
 const delta=documentDelta(launchBaseline);
 launch.residualDocuments=delta.added;launch.removedDocuments=delta.removed;
 launch.state=(delta.added.length||delta.removed.length)?'finished-with-residue':'finished';
 launch.finishedAt=new Date().toISOString();
}
function report(){
  const runs=globalThis.crichtonisSmokeRuns??{};
  const totals=Object.values(runs).reduce((a,r)=>{for(const k of Object.keys(a))a[k]+=r[k]??0;return a;},{tests:0,passes:0,failures:0,blocked:0,pending:0});
  return structuredClone({format:4,generatedAt:new Date().toISOString(),system:game.system.version,foundry:game.release?.display??game.version,world:game.world.id,quench:game.modules.get('quench')?.version??null,launch,preflight:preflight(launch?.plan??'base-only'),totals,runs,lastQuenchReport:globalThis.crichtonisLastQuenchReport??null});
}
function exportReport(){
  if(!game.user?.isGM)throw Error('WasteMaster only.');
  const name='comet-quench-'+game.system.version+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
  const url=URL.createObjectURL(new Blob([JSON.stringify(report(),null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function run(plan){
  assertFreshRun();
  if(['preparing','running'].includes(launch?.state))throw new QuenchBlockedError('A launcher run is already in progress.');
  if(!globalThis.quench?.runBatches||!game.modules.get('quench')?.active)throw new QuenchBlockedError('Enable the Quench module first.','DEPENDENCY');
  const selected=batches(plan),registered=new Set(globalThis.crichtonisRegisteredSmokeBatches??[]);
  if(!selected.length||selected.some(id=>!registered.has(id)))throw new QuenchBlockedError('Selected batches are not registered yet. Wait for Quench initialization.','DEPENDENCY');
  checkSupplements(plan);
  globalThis.crichtonisSmokeRuns={};globalThis.crichtonisCurrentSmokeCase=null;globalThis.crichtonisLastQuenchReport=null;
  launchBaseline=worldDocuments();
  launch={plan,selected,startedAt:new Date().toISOString(),state:'preparing'};
  try{
    // Documented Quench report hook is the completion boundary; no server upload is requested.
    await ensureQuenchResultsUI(globalThis.quench);
    assertFreshRun();
    launch.state='running';
    const runner=await globalThis.quench.runBatches(selected);
    if(launch.state==='running'&&runner?.once)runner.once('end',completeLaunch);
    return runner;
  }catch(err){launch.state='error';launch.error=String(err.message??err);const delta=documentDelta(launchBaseline);launch.residualDocuments=delta.added;launch.removedDocuments=delta.removed;launch.finishedAt=new Date().toISOString();throw err;}
}
Hooks.on('quenchReports',()=>{if(launch?.state==='running'){completeLaunch();if(launch.state==='finished-with-residue')ui.notifications.warn('Comet Quench detected world document changes. Export the report to inspect them.');else ui.notifications.info('Comet Quench run finished. Open the launcher to export its report.');}});
async function open(){
  if(!game.user?.isGM)return ui.notifications.warn('WasteMaster only.');
  const s=quenchStatus(),e=foundry.utils.escapeHTML;
  const enabled=!!globalThis.quench?.runBatches&&game.modules.get('quench')?.active;
  const blockers=[...s.runBlockers,...(!enabled?['Enable the Quench module and reload the world.']:[]),...(['preparing','running'].includes(launch?.state)?['A launcher run is in progress.']:[])];
  const content='<p class="notification warning"><strong>Disposable worlds only.</strong> This build requires active WM, a comet-quench world ID, empty document collections, a single active client and explicit arming. Tests can still alter world settings and time.</p>'+
    '<p>Keep the Quench results window open while tests run.</p><p>World: '+e(s.world??'unknown')+' | '+(s.armed?'Armed':'Not armed')+' | Chat messages: '+s.messages+' (ignored; not deleted)</p>'+
    (blockers.length?'<ul>'+blockers.map(b=>'<li>'+e(b)+'</li>').join('')+'</ul>':'<p>Choose a test plan.</p>')+
    (s.documents.length?'<details open><summary>Existing world documents (blocks arming)</summary><ul>'+s.documents.map(d=>'<li>'+e(d.collection+': '+(d.name??'unnamed')+' — '+(d.uuid??d.id??'unknown')+(d.fixture?' [fixture '+d.fixture+']':'')+(d.linkedActor?' [linked '+d.linkedActor+']':''))+'</li>').join('')+'</ul><p>Only exact known fixture documents are cleaned. Unrelated documents are not automatically deleted.</p></details>':'')+
    '<label>Test plan <select name="plan"><option value="base-only">Base only (supplements disabled)</option><option value="full">Full (all supplements enabled)</option><option value="gear-only">Gear Box alone</option><option value="lights-only">Lights in the Deep alone</option><option value="pit-only">Pit of Perdition alone</option><option value="appearance-only">Theme and board coin visuals only</option><option value="defeat-only">Defeated token status only</option><option value="v3-origins-only">Core v3 origins and occupation features</option><option value="review-hotfix-only">Live review hotfix regressions</option><option value="map-drafts-only">Map readiness and target checks</option><option value="canon-repair-only">Core v3.5 canon mechanics and NPC maturity</option><option value="development40-only">0.12.40 dependency and native UI acceptance</option><option value="development39-only">0.12.39 creation and live-audit fixes</option><option value="development38-only">0.12.38 creature anatomy and exposure</option><option value="development37-only">0.12.37 source actions and hazard exposure</option><option value="development36-only">0.12.36 staging receipts and local cast</option><option value="development35-only">0.12.35 artwork and cast review queue</option><option value="development34-only">0.12.34 religion and profile review</option><option value="development32-only">0.12.32 clocks, map features, reviewed combat</option><option value="development31-only">0.12.31 content and source navigation</option><option value="development30-only">0.12.30 NPC, defenses and multi-level maps</option><option value="development29-only">0.12.29 integrity and journals</option><option value="core-reference-only">Core play reference and lore</option><option value="legacy">Legacy smoke tests</option></select></label>';
  const arming=s.canArm&&!s.armed?'<label>Type '+e(QUENCH_CONFIRMATION)+'<input name="confirmation" autocomplete="off"></label>':'';
  const buttons=[{action:'export',label:'Export JSON report',callback:()=>exportReport()},{action:'close',label:'Close',default:true}];
  if(s.canArm&&!s.armed)buttons.unshift({action:'arm',label:'Arm disposable world',callback:(_event,button)=>({arm:button.form.elements.confirmation.value})});
  if(s.armed&&!['preparing','running'].includes(launch?.state))buttons.unshift({action:'disarm',label:'Disarm',callback:()=>({disarm:true})});
  if(!blockers.length)buttons.unshift({action:'run',label:'Run tests',callback:(_event,button)=>({plan:button.form.elements.plan.value})});
  const selection=await CricDialogV2.wait({window:{title:'Comet Quench — development tests'},content:content+arming,buttons,modal:true,rejectClose:false});
  if(selection?.arm!==undefined){try{armQuench(selection.arm);}catch(err){ui.notifications.warn(err.message);return;}return open();}
  if(selection?.disarm){disarmQuench();return open();}
  if(selection?.plan){const result=await launchPlan(selection.plan);if(!result.ok)ui.notifications.error(result.error??result.preflight.startBlockers.join(' '));return result;}
}
Hooks.once('ready',()=>{
  game.crichtonis.quench={arm:armQuench,disarm:disarmQuench,status:quenchStatus,preflight,launch:launchPlan,confirmation:QUENCH_CONFIRMATION,inventory:()=>structuredClone(quenchInventory),batches,report,run,open,exportReport};
});
