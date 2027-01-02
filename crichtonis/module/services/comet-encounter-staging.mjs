import {sourceActorMatches} from './comet-adventure-cast.mjs';
import {localActorSources} from './comet-adventure-content.mjs';
import {npcProfileIssue,requiresProfileReview,explicitProfileReview,prepareProfileEdit,profileReviewRoster,PROFILE_ATTRIBUTES,PROFILE_LOCATIONS} from './comet-npc-profile.mjs';
import {actorKey} from './comet-token-instances.mjs';
import {configureMap} from './comet-map-transaction.mjs';
import {activeWM,serialFor} from './comet-integrity.mjs';
import {stagingFingerprint,stagingGroupEvidence,stagingHazardEvidence,groupCombatIssue} from './comet-staging-receipts.mjs';
// WM-only scene staging; no threat budget, invented maps, automatic rewards or hazard damage.
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
import {requireWM,whole} from './comet-inventory-transactions.mjs';
import {drawingPolygon,parseVertices,validatePolygon} from './comet-geometry.mjs';
import {instanceSource} from './comet-token-instances.mjs';
import {createContainer,manageContainers,markDefeated} from './comet-loot-market.mjs';
import {validateMapDraft,sceneMapFingerprint,stagingMapReady,draftWalls,stagedFootprintIssue} from './comet-map-draft.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??''));
const c=x=>Array.from(x??[]);
const sel=(k,rows)=>'<select name="'+k+'">'+rows.map(([id,n])=>'<option value="'+e(id)+'">'+e(n)+'</option>').join('')+'</select>';
const num=(k,v)=>'<label>'+e(k)+'<input name="'+k+'" type="number" step="any" value="'+e(v)+'"></label>';
const key='cometEncounterPlans';
const flag=(d,k)=>d?.getFlag?.('crichtonis',k)??d?.flags?.crichtonis?.[k];
const id=()=>foundry.utils.randomID();
const sc=()=>globalThis.canvas?.scene;
let tail=Promise.resolve();
const serial=fn=>{const n=tail.catch(()=>{}).then(fn);tail=n;return n};
const finite=(...ns)=>ns.every(Number.isFinite);
const planVersions=new WeakMap();
function requireScene(scene){requireWM();if(!scene||sc()?.uuid!==scene.uuid)throw Error('Active scene changed; reopen encounter staging.');}
async function save(j,p){return serialFor('encounter-plans',async()=>{
 requireWM();if(sc()?.uuid!==p.scene)throw Error('Active scene changed; reopen staging.');
 const all=j.getFlag('crichtonis',key)??{},before=all[p.id]??null;
 if(stagingFingerprint(before)!==(planVersions.get(p)??stagingFingerprint(null)))throw Error('Encounter plan changed; reopen before writing.');
 await j.setFlag('crichtonis',key,{...all,[p.id]:p});
 const after=j.getFlag('crichtonis',key)?.[p.id];if(stagingFingerprint(after)!==stagingFingerprint(p))throw Error('Encounter plan write did not persist as expected.');
 planVersions.set(p,stagingFingerprint(after));
 });}
function getPlan(j,id,scene){const source=j.getFlag('crichtonis',key)?.[id];if(!source||source.scene!==scene.uuid)throw Error('Encounter plan no longer belongs to this scene.');const p=structuredClone(source);planVersions.set(p,stagingFingerprint(source));return p;}
function assertPlanFresh(j,p,scene){requireScene(scene);if(stagingFingerprint(j.getFlag('crichtonis',key)?.[p.id]??null)!==planVersions.get(p))throw Error('Encounter plan changed; reopen staging.');}
async function expectedPrototype(g){
 if(g.prototypeActorId)return g.prototypeActorId;
 const doc=await fromUuid(g.source).catch(()=>null);
 if(doc?.documentName==='Actor'&&!doc.pack)return doc.id;
 const rows=sourceActorMatches(g.source,game.actors);
 return rows.length===1?rows[0].id:null;
}
async function pickPlan(j,scene){
 const plans=Object.values(j.getFlag('crichtonis',key)??{}).filter(p=>p.scene===scene.uuid);
 const v=await readForm('Encounter staging area','<form><p>'+e(scene.name)+' — prepare initial groups and explicitly released reinforcements, associated hazards and loot. Source statistics remain intact; no automatic encounter balance.</p><label>Plan'+sel('plan',[['new','Create new encounter plan'],...plans.map(p=>[p.id,p.name+' — '+(p.combatId?'tracked':'draft')])])+'</label></form>',['plan']);
 if(!v)return null;if(v.plan!=='new')return getPlan(j,v.plan,scene);
 const w=await readForm('New encounter plan','<form><label>Name<input name="name"></label><label>Source / location reference<input name="source" value="'+e(scene.flags?.crichtonis?.cometSourceAnchor??'')+'"></label><label>Purpose, pressure, morale and WM notes<textarea name="notes"></textarea></label></form>',['name','source','notes']);if(!w?.name.trim()||!w.source.trim())return null;
 const p={id:id(),scene:scene.uuid,name:w.name,source:w.source,notes:w.notes,groups:[],hazards:[],loot:[],players:[],created:Date.now(),by:game.user.id};
 await save(j,p);return p;
}
export function placementPoints({x,y,dx,dy,count}){
 if(!finite(x,y,dx,dy)||!whole(count)||count<1||count>100||count>1&&dx===0&&dy===0)throw Error('Use 1–100 tokens with explicit nonzero spacing for a group.');
 return Array.from({length:count},(_,i)=>({x:x+i*dx,y:y+i*dy}));
}
function checkBounds(scene,p){
 const rect=scene.dimensions?.sceneRect;
 if(rect&&finite(rect.x,rect.y,rect.width,rect.height)&&(p.x<rect.x||p.y<rect.y||p.x>rect.x+rect.width||p.y>rect.y+rect.height))throw Error('A proposed token center lies outside scene bounds. Confirm map and positions.');
}
async function listedSources(scene){
 const refs=localActorSources(scene.flags?.crichtonis),docs=(await Promise.all(refs.map(u=>fromUuid(u).catch(()=>null)))).filter(d=>d?.documentName==='Actor');
 return [...new Map([...c(game.actors).filter(a=>a.type==='npc'&&!flag(a,'cometContainerBacking')&&!flag(a,'cometPartyBacking')),...docs.filter(a=>a.type==='npc')].map(a=>[a.uuid,a])).values()];
}
async function addGroup(j,p,scene){
 const actors=await listedSources(scene),pos=canvas.tokens?.controlled?.[0]?.center??{x:scene.dimensions?.sceneX??100,y:scene.dimensions?.sceneY??100};
 const grid=Number(scene.grid?.size??100);
 const v=await readForm('Prepare encounter group','<form><p>Source-linked or existing world NPC; select explicit wave and placement. Incomplete source profiles remain unavailable until their profile is WM-confirmed. No automatic scaling.</p><label>Group name<input name="name"></label><label>Actor template'+sel('actor',actors.map(a=>[a.uuid,a.name+(npcProfileIssue(a)?' — numerical profile review required':'')]))+'</label>'+num('count',1)+num('wave',0)+num('x',pos.x)+num('y',pos.y)+num('dx',grid)+num('dy',0)+num('elevation',0)+'<label>Level ID (optional explicit current-level ID)<input name="level" value="'+e(canvas.level?.id??scene.initialLevel??'')+'"></label><label>Release trigger (WM adjudicates)<input name="trigger"></label><label>Associated loot recommendations<textarea name="loot"></textarea></label><label><input name="hidden" type="checkbox"> Keep tokens hidden when placed (reveal separately)</label></form>',['name','actor','count','wave','x','y','dx','dy','elevation','level','trigger','loot','hidden']);
 if(!v||!v.name.trim())return;assertPlanFresh(j,p,scene);
 const a=actors.find(a=>a.uuid===v.actor);if(!a)throw Error('Select a source NPC.');
 if([v.count,v.wave,v.x,v.y,v.dx,v.dy,v.elevation].some(n=>n===''))throw Error('All geometry and counts must be confirmed.');
 const g={id:id(),name:v.name,source:a.uuid,count:Number(v.count),wave:Number(v.wave),x:Number(v.x),y:Number(v.y),dx:Number(v.dx),dy:Number(v.dy),elevation:Number(v.elevation),level:v.level.trim(),trigger:v.trigger,loot:v.loot,hidden:v.hidden,state:'draft',tokenIds:[]};
 if(!whole(g.wave)||!Number.isFinite(g.elevation))throw Error('Wave is a nonnegative whole value, elevation finite.');
 placementPoints(g).forEach(pt=>checkBounds(scene,pt));p.groups.push(g);await save(j,p);
}
async function importActor(uuid){
 const doc=await fromUuid(uuid).catch(()=>null);if(doc?.documentName!=='Actor'||doc.type!=='npc')throw Error('NPC source unavailable.');
 if(!doc.pack){if(npcProfileIssue(doc))throw Error('Narrative-only NPC requires WM-confirmed individual statistics before placement.');return doc;}
 const matches=sourceActorMatches(uuid,game.actors);if(matches.length>1)throw Error('Multiple world Actors correspond to this source; choose exact Actor.');const existing=matches[0];
 if(existing){if(npcProfileIssue(existing))throw Error('Imported NPC needs WM-confirmed stats.');return existing;}
 if(npcProfileIssue(doc))throw Error('Import source via adventure preparation, confirm numerical profile manually, then select that world Actor.');
 return serialFor('adventure-import:'+uuid,async()=>{requireWM();const matches=sourceActorMatches(uuid,game.actors);if(matches.length>1)throw Error('Duplicate imported NPCs.');if(matches.length===1){if(npcProfileIssue(matches[0]))throw Error('Imported NPC needs WM review.');return matches[0];}const raw=doc.toObject();delete raw._id;delete raw.folder;delete raw._stats;raw.ownership={default:0};raw.flags={...raw.flags,crichtonis:{...raw.flags?.crichtonis,cometAdventureSource:uuid}};const a=await Actor.create(raw,{keepId:false});if(!a||sourceActorMatches(uuid,game.actors).length!==1)throw Error('Actor import readback differs.');return a;});
}
export function stagedTokenData(actor,g,point,planId,index,scene){
 const proto=actor.prototypeToken?.toObject?.()??{},patch=instanceSource(actor,id());
 if(!patch)throw Error('Encounter group requires an independently instantiated NPC, not a persistent shared actor.');
 const data={...proto,actorId:actor.id,x:Math.round(point.x-(Number(proto.width??1)*Number(scene.grid.size))/2),y:Math.round(point.y-(Number(proto.height??1)*Number(scene.grid.size))/2),name:g.name+' '+(index+1),hidden:g.hidden,elevation:g.elevation,actorLink:false,delta:patch.delta,flags:{...(proto.flags??{}),crichtonis:{...proto.flags?.crichtonis,cometInstance:patch['flags.crichtonis.cometInstance'],cometStage:{planId,groupId:g.id,index}}}};
 delete data._id;delete data._stats;if(g.level)data.level=g.level;return data;
}
async function stageGroup(j,planId,gid,scene){
 return serial(async()=>{
  requireScene(scene);const p=getPlan(j,planId,scene),g=p.groups.find(x=>x.id===gid);
  if(!g||g.state!=='draft'||c(scene.tokens).some(t=>flag(t,'cometStage')?.planId===planId&&flag(t,'cometStage')?.groupId===gid))throw Error('Group already placed, prepared or partly placed. Review existing scene tokens; do not replay.');
  if((flag(scene,'cometNeedsWMScale')||flag(scene,'cometMaplessStaging'))&&!stagingMapReady(scene,flag(scene,'cometStagingReadiness'),g.level||canvas.level?.id||''))throw Error('Confirm the current level, map and tactical scale in Adventure preparation before placement. Previously confirmed geometry may have changed.');
  const pts=placementPoints(g);pts.forEach(x=>checkBounds(scene,x));
  const a=await importActor(g.source);
  const tokenData=pts.map((point,i)=>stagedTokenData(a,g,point,p.id,i,scene));
  for(const token of tokenData){const issue=stagedFootprintIssue(scene.dimensions?.sceneRect,{...token,width:Number(token.width??1),height:Number(token.height??1)},Number(scene.grid?.size));if(issue)throw Error(issue);}
  const selectedLevel=g.level;if(selectedLevel&&scene.levels?.get&&!scene.levels.get(selectedLevel))throw Error('Selected Foundry level does not exist.');
  assertPlanFresh(j,p,scene);g.prototypeActorId=a.id;g.state='prepared';await save(j,p);
  try{
   requireScene(scene);const tokens=await scene.createEmbeddedDocuments('Token',tokenData,{cometStage:true});
   const actual=stagingGroupEvidence(p,g,scene.tokens,a.id);g.tokenIds=actual.ids;
   if(tokens.length!==g.count||actual.state!=='complete')throw Error('Partial or linked token creation. Compare token IDs before retry.');
   g.state='placed';await save(j,p);return g;
  }catch(err){g.state='needs-reconciliation';g.tokenIds=c(scene.tokens).filter(t=>flag(t,'cometStage')?.planId===planId&&flag(t,'cometStage')?.groupId===gid).map(t=>t.id);g.error=String(err.message??err);await save(j,p);throw err}
 });
}
async function getEncounter(j,p,scene){
 if(p.combatId){const encounter=game.combats.get(p.combatId);if(!encounter||encounter.scene?.id!==scene.id&&encounter.sceneId!==scene.id)throw Error('Linked encounter unavailable; do not start a replacement automatically.');return encounter;}
 const active=game.combat;
 if(active&&(active.scene?.id===scene.id||active.sceneId===scene.id)&&!active.started){
  if(!await confirmCricDialog({title:'Link existing tracker',content:'<p>Use the existing unstarted encounter without changing current combatants?</p>'}))throw Error('Choose or end the existing encounter first.');
  assertPlanFresh(j,p,scene);p.combatId=active.id;await save(j,p);return active;
 }
 if(active?.started&&(active.scene?.id===scene.id||active.sceneId===scene.id))throw Error('An active encounter already exists for this scene. Do not silently replace it.');
 assertPlanFresh(j,p,scene);const combat=await Combat.create({scene:scene.id,active:true,name:p.name});if(!combat)throw Error('Encounter creation failed.');p.combatId=combat.id;await save(j,p);return combat;
}
async function releaseGroup(j,planId,gid,scene){
 return serial(async()=>{
  requireScene(scene);const p=getPlan(j,planId,scene),g=p.groups.find(x=>x.id===gid);
  if(!g||!['placed','released'].includes(g.state))throw Error('Place the group before release.');
  if((flag(scene,'cometNeedsWMScale')||flag(scene,'cometMaplessStaging'))&&!stagingMapReady(scene,flag(scene,'cometStagingReadiness'),g.level||canvas.level?.id||''))throw Error('Map or tactical scale changed after placement. Reconfirm before releasing this group.');
  const evidence=stagingGroupEvidence(p,g,scene.tokens,await expectedPrototype(g));
  if(evidence.state!=='complete'||stagingFingerprint(evidence.ids)!==stagingFingerprint(g.tokenIds))throw Error(evidence.issue||'Staged token receipt differs; inspect group identity.');
  const tokens=g.tokenIds.map(t=>scene.tokens.get(t));
  if(tokens.length!==g.count||tokens.some(t=>!t||t.actorLink))throw Error('Group token identity changed; reconcile first.');
  for(const token of tokens){const profileIssue=npcProfileIssue(token.actor);if(!token.actor||profileIssue)throw Error(profileIssue||'Token Actor unavailable.');const issue=stagedFootprintIssue(scene.dimensions?.sceneRect,{x:token.x,y:token.y,width:Number(token.width??1),height:Number(token.height??1)},Number(scene.grid?.size));if(issue)throw Error(issue);}
  assertPlanFresh(j,p,scene);const combat=await getEncounter(j,p,scene);
  requireScene(scene);const newRows=tokens.filter(t=>!combat.combatants.some(c=>c.tokenId===t.id)).map(t=>({tokenId:t.id,sceneId:scene.id,actorId:t.actorId,hidden:t.hidden}));
  if(newRows.length)await combat.createEmbeddedDocuments('Combatant',newRows);
  const missing=c(combat.combatants).filter(c=>g.tokenIds.includes(c.tokenId)&&c.initiative==null).map(c=>c.id);
  requireScene(scene);if(missing.length)await combat.rollInitiative(missing);
  requireScene(scene);const issue=groupCombatIssue(g,tokens,c(combat.combatants));if(issue)throw Error(issue+' Inspect the tracker and retry release; existing combatants are retained.');
  g.state='released';g.releasedAt=Date.now();await save(j,p);return g;
 });
}
async function addPCs(j,p,scene){
 assertPlanFresh(j,p,scene);const tokens=c(canvas.tokens?.controlled).map(t=>t.document).filter(t=>t.actor?.type==='character');
 if(!tokens.length)throw Error('Select the actual player-character tokens first.');
 const combat=await getEncounter(j,p,scene);
 const rows=tokens.filter(t=>!combat.combatants.some(c=>c.tokenId===t.id)).map(t=>({tokenId:t.id,sceneId:scene.id,actorId:t.actorId,hidden:t.hidden}));
 if(rows.length)await combat.createEmbeddedDocuments('Combatant',rows);
 const ids=c(combat.combatants).filter(x=>tokens.some(t=>t.id===x.tokenId)&&x.initiative==null).map(x=>x.id);if(ids.length)await combat.rollInitiative(ids);
 p.players=[...new Set([...p.players,...tokens.map(t=>t.id)])];await save(j,p);
}
async function hazardDialog(j,p,scene){
 const selected=canvas.drawings?.controlled?.[0]?.document;
 const v=await readForm('Stage environmental hazard','<form><p>Create a native V14 Region with no automatic damage or behavior. The WM sets geometry, exposure and source-specific consequence. Private notes remain in the campaign journal.</p><label>Public region label<input name="label" value="Hazard area"></label><label>Source reference<input name="source" value="'+e(p.source)+'"></label><label><input name="drawing" type="checkbox" '+(selected?'checked':'')+'> Use selected rectangle/polygon drawing</label><label>Absolute polygon vertices x,y; x,y; …<textarea name="vertices"></textarea></label>'+num('bottom',0)+num('top',0)+'<label>Level ID (optional)<input name="level" value="'+e(canvas.level?.id??'')+'"></label><label>Private trigger, check and consequence (WM resolved)<textarea name="notes"></textarea></label><label><input name="hidden" type="checkbox" checked> Hide until revealed</label></form>',['label','source','drawing','vertices','bottom','top','level','notes','hidden']);
 if(!v?.label.trim()||!v.source.trim()||!v.notes.trim())return;assertPlanFresh(j,p,scene);
 const poly=v.drawing?drawingPolygon(selected):validatePolygon(parseVertices(v.vertices)),bottom=Number(v.bottom),top=Number(v.top);
 if(!poly||v.bottom===''||v.top===''||!finite(bottom,top)||bottom>top)throw Error('Confirm hazard polygon and elevation bounds.');
 poly.forEach(point=>checkBounds(scene,point));if(v.level.trim()&&!scene.levels?.get(v.level.trim()))throw Error('Hazard level no longer exists.');
 const hazard={id:id(),label:v.label,source:v.source,notes:v.notes,state:'prepared'};p.hazards.push(hazard);await save(j,p);
 try{
  const data={name:v.label,shapes:[{type:'polygon',hole:false,points:poly.flatMap(x=>[x.x,x.y])}],behaviors:[],elevation:{bottom,top},hidden:v.hidden,flags:{crichtonis:{cometHazard:{planId:p.id,id:hazard.id}}}};
  if(v.level.trim())data.levels=[v.level.trim()];
  requireScene(scene);const [region]=await scene.createEmbeddedDocuments('Region',[data]);if(!region||stagingHazardEvidence(p,hazard,scene.regions).state!=='complete')throw Error('Region creation did not return exact document evidence.');
  hazard.regionId=region.id;hazard.state='staged';await save(j,p);
 }catch(err){hazard.state='needs-reconciliation';hazard.error=String(err.message??err);await save(j,p);throw err}
}
async function associateLoot(j,p,scene){
 const notes=c(scene.notes).filter(d=>flag(d,'cometContainer')),tokens=c(scene.tokens).filter(d=>d.actor?.type==='npc');
 const v=await readForm('Associate actual encounter loot','<form><p>Link an existing container or NPC token; recommended rewards remain separate WM notes. Never create automatic loot.</p><label>Source'+sel('source',[...notes.map(n=>[n.uuid,n.text??'Container']),...tokens.map(t=>[t.uuid,t.name])])+'</label><label>Group association'+sel('group',[['','Encounter'],...p.groups.map(g=>[g.id,g.name])])+'</label><label>Private recommendations / source<textarea name="notes"></textarea></label></form>',['source','group','notes']);if(!v?.source)return;assertPlanFresh(j,p,scene);
 const actual=await fromUuid(v.source).catch(()=>null);if(!actual||actual.parent?.uuid!==scene.uuid||!(actual.documentName==='Note'&&flag(actual,'cometContainer')||actual.documentName==='Token'&&actual.actor?.type==='npc')||v.group&&!p.groups.some(g=>g.id===v.group))throw Error('Loot document or group changed; reopen.');
 if(!p.loot.some(l=>l.source===v.source&&l.group===v.group))p.loot.push({...v,id:id()});await save(j,p);
}
export async function openEncounterStaging(){
 requireWM();const scene=sc();if(!scene)return ui.notifications.warn('Open a scene first.');
 const j=await CometCampaignService.campaignJournal(),p=await pickPlan(j,scene);if(!p)return;
 const v=await readForm('Encounter staging — '+p.name,'<form><p>'+e(p.source)+' · '+e(p.notes)+'</p><table><thead><tr><th>Group / wave</th><th>Count / state</th><th>Trigger</th><th>Actual token IDs</th></tr></thead><tbody>'+p.groups.map(g=>'<tr><td>'+e(g.name)+' / '+g.wave+'</td><td>'+g.count+' / '+e(g.state)+'</td><td>'+e(g.trigger)+'</td><td>'+e(g.tokenIds.join(', '))+'</td></tr>').join('')+'</tbody></table><p>Hazards: '+e(p.hazards.map(h=>h.label+' ('+h.state+')').join(', ')||'None')+' · Loot links: '+p.loot.length+'</p><label>Group'+sel('group',[['','Select group'],...p.groups.map(g=>[g.id,g.name])])+'</label><label>Operation'+sel('mode',[['add','Prepare group / reinforcement'],['place','Place chosen group at confirmed coordinates'],['release','Release chosen group into tracker and roll missing initiative'],['pcs','Attach selected PC tokens and roll missing initiative'],['hazard','Stage environmental Region'],['exposure','Adjudicate staged hazard exposure'],['loot','Associate existing loot source'],['container','Designate a loot container'],['map','Prepare scene map and locations'],['start','Start linked combat (explicit)'],['inspect','Review incomplete group/region receipts']])+'</label></form>',['mode','group']);
 if(!v)return;assertPlanFresh(j,p,scene);
 if(v.mode==='add')return addGroup(j,p,scene);
 if(v.mode==='place'){if(!await confirmCricDialog({title:'Place group',content:'<p>Create actual independent NPC tokens at confirmed positions. This does not start an encounter or generate rewards.</p>'}))return;return stageGroup(j,p.id,v.group,scene);}
 if(v.mode==='release'){if(!await confirmCricDialog({title:'Release group',content:'<p>Confirm reinforcement trigger or initial group release. Roll actual initiative only for missing entries. Hidden tokens remain hidden until WM reveals them.</p>'}))return;return releaseGroup(j,p.id,v.group,scene);}
 if(v.mode==='pcs')return addPCs(j,p,scene);
 if(v.mode==='hazard')return hazardDialog(j,p,scene);
 if(v.mode==='exposure'){const {recordHazardExposure}=await import('./comet-source-actions.mjs');return recordHazardExposure(j,p,scene,assertPlanFresh);}
 if(v.mode==='loot')return associateLoot(j,p,scene);
 if(v.mode==='container'){const {designateContainer}=await import('./comet-loot-market.mjs');return designateContainer();}
 if(v.mode==='map')return openAdventurePreparation();
 if(v.mode==='start'){
  const combat=game.combats.get(p.combatId);if(!combat||!combat.combatants.size||combat.started)throw Error('No unstarted linked combat with participants.');
  if(c(combat.combatants).some(c=>c.initiative==null))throw Error('Roll or explicitly set all participants’ initiative first.');
  if(await confirmCricDialog({title:'Start encounter',content:'<p>Start the existing prepared initiative tracker now?</p>'})){assertPlanFresh(j,p,scene);return combat.startCombat();}
 }
 if(v.mode==='inspect')return reconcileStaging(j,p,scene);
}
async function reconcileStaging(j,p,scene){
 const rows=[];
 for(const g of p.groups.filter(g=>['prepared','needs-reconciliation'].includes(g.state)))rows.push({kind:'group',record:g,evidence:stagingGroupEvidence(p,g,scene.tokens,await expectedPrototype(g))});
 for(const h of p.hazards.filter(h=>['prepared','needs-reconciliation'].includes(h.state)))rows.push({kind:'hazard',record:h,evidence:stagingHazardEvidence(p,h,scene.regions)});
 if(!rows.length)return ui.notifications.info('No incomplete staging receipts for this plan.');
 const eligible=rows.filter(r=>['complete','empty'].includes(r.evidence.state));
 const v=await readForm('Reconcile staging receipts','<form><p>Adopt exact existing independent tokens or a behavior-free Region. A completely empty group may return to draft, or an empty hazard receipt may be retired, after explicit confirmation. Partial, duplicate or mismatched records require manual correction. No scene documents or combatants are deleted or created.</p><ul>'+rows.map(r=>'<li>'+e(r.record.name??r.record.label)+' — '+e(r.evidence.state)+' — '+e(r.evidence.ids.join(', ')||'none')+' '+e(r.evidence.issue)+'</li>').join('')+'</ul><label>Eligible receipt'+sel('receipt',[['','Select'],...eligible.map(r=>[r.kind+':'+r.record.id,r.record.name??r.record.label])])+'</label><label>Reconciliation note<input name="note"></label><label><input type="checkbox" name="confirm"> Confirm exact document adoption or empty receipt reconciliation</label></form>',['receipt','note','confirm'],'Reconcile');
 if(!v?.confirm||!v.note.trim()||!v.receipt)return;
 const row=eligible.find(r=>r.kind+':'+r.record.id===v.receipt);if(!row)return;
 return serial(async()=>{
  assertPlanFresh(j,p,scene);const fresh=row.kind==='group'?stagingGroupEvidence(p,row.record,scene.tokens,await expectedPrototype(row.record)):stagingHazardEvidence(p,row.record,scene.regions);
  if(stagingFingerprint(fresh)!==stagingFingerprint(row.evidence))throw Error('Scene evidence changed; reopen receipt review.');
  if(row.kind==='group'){
   // Existing combatant references prohibit resetting a missing staged group.
   if(fresh.state==='empty'&&c(game.combats).some(combat=>c(combat.combatants).some(x=>(row.record.tokenIds??[]).includes(x.tokenId)&&(x.sceneId===scene.id||combat.scene?.id===scene.id))))throw Error('Recorded combatants remain; reconcile the tracker manually.');
   row.record.tokenIds=fresh.ids;row.record.state=fresh.state==='complete'?'placed':'draft';
  }else{row.record.regionId=fresh.ids[0]??null;row.record.state=fresh.state==='complete'?'staged':'cancelled';}
  row.record.reconciliation={at:Date.now(),by:game.user.id,note:v.note.trim(),evidence:fresh};row.record.error=null;
  await save(j,p);ui.notifications.info('Staging receipt reconciled; existing scene documents unchanged.');
 });
}
// Native map preparation. Drafts are optional original schematics, not published maps.
async function mapScale(scene,{draft=null}={}){
 const levels=c(scene.levels),current=canvas.level?.id??scene.initialLevel??levels[0]?.id??'';
 if(draft)validateMapDraft(draft);
 const d=draft??{},v=await readForm('Configure tactical map and scale','<form><p>Choose a Foundry V14 Level and confirm actual map and independent tactical scale. No existing tokens, walls, regions or notes are removed.</p>'+(draft?'<p><strong>Provisional schematic:</strong> '+e(d.notes)+'</p><img style="width:100%;max-height:320px;object-fit:contain" src="'+e(d.path)+'" alt="Draft tactical layout">':'')+'<label>Level<select name="level">'+levels.map(l=>'<option value="'+e(l.id)+'" '+(l.id===current?'selected':'')+'>'+e(l.name??l.id)+'</option>').join('')+'</select></label><label>Map background path (blank = unchanged)<input name="map" value="'+e(d.path??'')+'"></label>'+num('width',d.width??scene.width??0)+num('height',d.height??scene.height??0)+num('gridSize',d.gridSize??scene.grid?.size??100)+num('feet',d.distance??scene.grid?.distance??5)+'<label><input name="mapConfirmed" type="checkbox"> Confirm the selected map or intentional blank/schematic scene</label><label><input name="scaleConfirmed" type="checkbox"> Confirm independent tactical scale</label></form>',['level','map','width','height','gridSize','feet','mapConfirmed','scaleConfirmed']);
 if(!v?.mapConfirmed||!v.scaleConfirmed)return;
 if([v.width,v.height,v.gridSize,v.feet].some(x=>x==='')||![v.width,v.height,v.gridSize,v.feet].map(Number).every(n=>Number.isFinite(n)&&n>0))throw Error('Map dimensions and scale must be positive.');
 const level=scene.levels?.get(v.level);if(!level)throw Error('Choose an actual Foundry Level.');
 const expectedFingerprint=sceneMapFingerprint(scene,level.id);
 const existing=level.background?.src??level._source?.background?.src??'';
 if(v.map.trim()&&existing&&v.map.trim()!==existing&&!await confirmCricDialog({title:'Replace existing level background?',content:'<p>This will replace the existing background, but retains all embedded geometry. Verify that existing documents still align.</p>'}))return;
 const changed=[Number(v.width)!==Number(scene.width),Number(v.height)!==Number(scene.height),Number(v.gridSize)!==Number(scene.grid?.size),Number(v.feet)!==Number(scene.grid?.distance)].some(Boolean);
 if(changed&&[scene.tokens,scene.walls,scene.lights,scene.regions,scene.notes].some(x=>c(x).length)&&!await confirmCricDialog({title:'Existing scene geometry',content:'<p>Changing dimensions or scale may misalign existing tokens, walls, Regions, lights and notes. Confirm only after reviewing those documents.</p>'}))return;
 return serial(()=>configureMap(scene,{level:level.id,map:v.map.trim(),width:Number(v.width),height:Number(v.height),gridSize:Number(v.gridSize),distance:Number(v.feet)},{authorize:activeWM,userId:game.user.id,expectedFingerprint}));
}
async function reviewDraft(scene){
 const d=validateMapDraft(flag(scene,'cometMapDraft'));
 return mapScale(scene,{draft:d});
}
async function reviewDraftWalls(scene){
 const d=validateMapDraft(flag(scene,'cometMapDraft')),r=flag(scene,'cometStagingReadiness'),walls=draftWalls(d,scene,r,canvas.level?.id??'');
 // Review only; overlapped, split, door and level controls need native WM adjudication.
 return readForm('Provisional wall segments','<form><p>These '+walls.length+' absolute-coordinate segments match the confirmed draft image. They are suggestions, not native Walls. Use native wall controls to account for openings, overlapping walls, secret doors, elevation and sight; no existing geometry is changed.</p><textarea readonly rows="12">'+e(walls.map(w=>w.c.join(', ')).join('\n'))+'</textarea></form>',[],'Close');
}
export function wallSegments(poly,closed=true){if(poly.length<2)throw Error('At least two vertices required.');const end=closed?poly.length:poly.length-1;return Array.from({length:end},(_,i)=>({c:[poly[i].x,poly[i].y,poly[(i+1)%poly.length].x,poly[(i+1)%poly.length].y]}))}
async function wallDialog(scene){
 const d=canvas.drawings?.controlled?.[0]?.document,v=await readForm('Create native walls','<form><p>Draw the exact wall path over an actual map, or enter verified vertices. Normal walls block movement, vision, light and sound according to Foundry native defaults. Doors and specialized walls are edited in native wall controls.</p><label><input type="checkbox" name="drawing" '+(d?'checked':'')+'> Use selected polygon / rectangle drawing</label><label>Path vertices x,y; x,y; …<textarea name="vertices"></textarea></label><label><input type="checkbox" name="closed"> Close loop</label></form>',['drawing','vertices','closed']);if(!v)return;
 const poly=v.drawing?drawingPolygon(d):parseVertices(v.vertices);if(poly.some(p=>!finite(p.x,p.y)))throw Error('Invalid wall coordinates.');
 const segments=wallSegments(poly,v.closed||v.drawing);
 if(!await confirmCricDialog({title:'Create walls',content:'<p>Create '+segments.length+' native Walls on current map? Geometry is explicitly WM-provided.</p>'}))return;
 return scene.createEmbeddedDocuments('Wall',segments.map(w=>({...w,flags:{crichtonis:{cometMapStaging:true}}})));
}
async function lightDialog(scene){
 const v=await readForm('Create native light source','<form><p>Place a light at an explicitly confirmed map location. Radius is in scene units (feet).</p>'+num('x',100)+num('y',100)+num('elevation',0)+num('dim',0)+num('bright',0)+'<label>Color (blank = default)<input name="color"></label></form>',['x','y','elevation','dim','bright','color']);if(!v)return;
 const [x,y,elevation,dim,bright]=[v.x,v.y,v.elevation,v.dim,v.bright].map(Number);
 if([v.x,v.y,v.elevation,v.dim,v.bright].some(x=>x==='')||!finite(x,y,elevation,dim,bright)||dim<0||bright<0||bright>dim&&dim!==0||v.color&&!/^#[0-9a-f]{6}$/i.test(v.color))throw Error('Enter valid native light position, radii and optional hex color.');
 return scene.createEmbeddedDocuments('AmbientLight',[{x,y,elevation,config:{dim,bright,...(v.color?{color:v.color}:{})},flags:{crichtonis:{cometMapStaging:true}}}]);
}
async function placeJournalPin(scene){
 const refs=scene.flags?.crichtonis?.cometLocationJournals??[],docs=(await Promise.all(refs.map(u=>fromUuid(u).catch(()=>null)))).filter(d=>d?.documentName==='JournalEntry'||d?.documentName==='JournalEntryPage');
 const all=[...docs,...c(game.journal).filter(j=>!flag(j,'cometJournalKind')&&!flag(j,'cometContainerJournal'))];
 const v=await readForm('Location-linked journal pin','<form><p>Import the selected source journal privately or link the existing world journal at an explicit location. No additional player permission is granted. Use separate handout reveal for player content.</p><label>Journal'+sel('ref',all.map(d=>[d.uuid,d.name]))+'</label>'+num('x',100)+num('y',100)+num('elevation',0)+'</form>',['ref','x','y','elevation']);if(!v)return;
 const source=all.find(x=>x.uuid===v.ref);if(!source||[v.x,v.y,v.elevation].some(x=>x==='')||!finite(Number(v.x),Number(v.y),Number(v.elevation)))throw Error('Select journal and finite position.');
 const src=source.documentName==='JournalEntryPage'?source.parent:source;let world=src;
 if(src.pack){world=game.journal.find(j=>flag(j,'cometJournalSource')===src.uuid);if(!world){const raw=src.toObject();delete raw._id;delete raw.folder;delete raw._stats;raw.ownership={default:0};for(const page of raw.pages??[])page.ownership={default:-1};raw.flags={...raw.flags,crichtonis:{...raw.flags?.crichtonis,cometJournalSource:src.uuid}};world=await JournalEntry.create(raw);}}
 if(!world)throw Error('Journal import failed.');
 const pageId=source.documentName==='JournalEntryPage'&&world.pages.get(source.id)?source.id:null;
 if(c(scene.notes).some(n=>flag(n,'cometJournalPin')?.source===source.uuid&&n.x===Number(v.x)&&n.y===Number(v.y)))throw Error('Exact source already pinned here.');
 return scene.createEmbeddedDocuments('Note',[{entryId:world.id,pageId,x:Number(v.x),y:Number(v.y),elevation:Number(v.elevation),text:source.name,global:false,flags:{crichtonis:{cometJournalPin:{source:source.uuid}}}}]);
}
export async function openAdventurePreparation(){
 requireWM();const scene=sc();if(!scene)return;
 const f=scene.flags?.crichtonis??{},r=flag(scene,'cometStagingReadiness')??{},ready=stagingMapReady(scene,r,canvas.level?.id??'');
 const v=await readForm('Adventure preparation — '+scene.name,'<form><p>Source: '+e(f.cometSourceAnchor??'WM scene')+'. Map: '+e(ready?'WM-confirmed':'requires review')+' · Tactical scale: '+e(ready?'WM-confirmed':'requires review')+' · '+c(scene.walls).length+' walls · '+c(scene.lights).length+' lights · '+c(scene.regions).length+' regions · '+c(scene.tokens).length+' tokens · '+c(scene.notes).length+' pins.</p><label>Action'+sel('mode',[...(f.cometMapDraft?[['draft','Review / install provisional tactical map'],['draftWalls','Review proposed wall coordinates'],...(f.cometMapFeatures?[['features','Install reviewed draft features']]:[])]:[]),...(f.cometClockSource?[['clocks','Adventure pressure clocks']]:[]),['scale','Map/level and tactical scale'],['native','Open native Scene configuration'],['wall','Create walls from confirmed vertices or drawing'],['light','Create light at confirmed coordinates'],['pin','Place source-linked location journal'],['encounter','Encounter groups or hazard Regions'],['source','Open or import supplemental sources'],['cast','Review / import location-specific cast'],['profile','Confirm incomplete NPC numerical profile'],['cover','Designate advanced cover'],['loot','Designate lootable containers']])+'</label></form>',['mode']);
 if(!v)return;
 if(v.mode==='clocks')return (await import('./comet-adventure-clocks.mjs')).adventureClockDialog(scene);
 if(v.mode==='scale')return mapScale(scene);
 if(v.mode==='draft')return reviewDraft(scene);
 if(v.mode==='draftWalls')return reviewDraftWalls(scene);
 if(v.mode==='features')return (await import('./comet-map-features.mjs')).mapFeatureDialog(scene);
 if(v.mode==='native')return scene.sheet.render({force:true});
 if(v.mode==='wall')return wallDialog(scene);
 if(v.mode==='light')return lightDialog(scene);
 if(v.mode==='pin')return placeJournalPin(scene);
 if(v.mode==='encounter')return openEncounterStaging();
 if(v.mode==='profile'){return confirmNarrativeProfile(scene);}
 if(v.mode==='cast')return (await import('./comet-adventure-service.mjs')).openLocalAdventureCast();
 if(v.mode==='source'){const {openAdventureStaging}=await import('./comet-adventure-service.mjs');return openAdventureStaging()}
 if(v.mode==='cover')return game.crichtonis.sharedCover.openDialog();
 if(v.mode==='loot'){const {designateContainer}=await import('./comet-loot-market.mjs');return designateContainer()}
}

async function confirmNarrativeProfile(scene){
 requireWM();
 const actors=[...new Map([...c(game.actors),...c(scene.tokens).map(t=>t.actor).filter(Boolean)].filter(a=>a.type==='npc'&&requiresProfileReview(a)).map(a=>[actorKey(a),a])).values()];
 if(!actors.length)return ui.notifications.info('No imported NPC requiring numerical review.');
 const pick=await readForm('Select NPC for numerical review','<form><p>Configure the actual Actor first. Numbers are verified against the existing base data, never invented or automatically assigned. Selected token Actors can be reviewed independently.</p><label>NPC'+sel('actor',actors.map(a=>[actorKey(a),a.name+(a.isToken?' — token':' — world Actor')+(npcProfileIssue(a)?' (review needed)':' (reviewed)')]))+'</label></form>',['actor'],'Review');
 const a=actors.find(a=>actorKey(a)===pick?.actor);if(!a)return;
 return openNPCProfileReview(a);
}
export async function openNPCProfileReview(a){
 requireWM();
 if(a?.type!=='npc'||!requiresProfileReview(a)||a.pack)throw Error('Select an imported world or independent token NPC requiring review.');
 const source=a._source?.system??a.system, prior=flag(a,'cometWMProfileReview')??{}, proposal=flag(a,'cometOptionalNPCProfile');
 const before=JSON.stringify(source);
 const skillRows=Array.from(source.skills??[]).length?Array.from(source.skills):Array.from(proposal?.skills??[]);
 const blank=(k,label,current)=>'<label>'+e(label)+' (stored: '+e(current??'missing')+')<input name="'+e(k)+'" inputmode="numeric" autocomplete="off" required></label>';
 const area=(k,label,value)=>'<label>'+e(label)+'<textarea name="'+e(k)+'">'+e(value??'')+'</textarea></label>';
 const keys=[...PROFILE_ATTRIBUTES,'speed',...PROFILE_LOCATIONS.map(k=>'hp_'+k),...PROFILE_LOCATIONS.map(k=>'current_'+k),...PROFILE_LOCATIONS.map(k=>'label_'+k),...skillRows.flatMap((_,i)=>['rank_'+i,'attr_'+i]),'note','anatomy','actions','equipment','additionalSkills','confirm','edit'];
 const v=await readForm('Review '+a.name,'<form><p>Source: '+e(flag(a,'cometSourceAnchor')??source.sourcePageRef??'WM-authored profile')+'</p>'+(proposal?.noncombatOnly?'<p><strong>Source proposal is noncombat only.</strong> Retain manual/narrative adjudication unless the WasteMaster explicitly establishes a complete combat profile.</p>':'')+'<p>Enter independently reviewed base numbers. If you select Edit actual profile below, the explicitly entered numbers, current HP and skill ranks will be written and reviewed together. Otherwise values must match the existing Actor. No gear is granted. For each unsupported hit location, type a dash (-); torso must have confirmed HP. Current injuries are not reset. Nonstandard anatomy can name independent supported HP tracks (e.g. central carapace); use manual adjudication for unsupported tracks. Labels do not change the underlying thresholds.</p><h3>Attributes and movement</h3>'+PROFILE_ATTRIBUTES.map(k=>blank(k,k+(proposal?.attributes?.[k]!=null?' (prior proposed '+proposal.attributes[k]+')':''),source.attributes?.[k])).join('')+blank('speed','Base speed',source.movement?.speed)+'<h3>Eligible hit locations (maximum HP)</h3>'+PROFILE_LOCATIONS.map(k=>blank('hp_'+k,k,source.limbs?.[k]?.max)+blank('current_'+k,k+' current HP (only when editing)',source.limbs?.[k]?.hp)+'<label>Optional anatomical label<input name="label_'+e(k)+'" maxlength="60" value="'+e(prior.locationLabels?.[k]??'')+'"></label>').join('')+ '<h3>Skill review (only when editing)</h3>'+skillRows.map((row,i)=>'<label>'+e(row.name)+' (current or proposed rank: '+e(row.rank)+')<input name="rank_'+i+'" inputmode="numeric" autocomplete="off"></label><label>Attribute<select name="attr_'+i+'">'+PROFILE_ATTRIBUTES.map(k=>'<option '+(k===row.attribute?'selected':'')+'>'+e(k)+'</option>').join('')+'</select></label>').join('')+area('additionalSkills','Additional explicitly reviewed skills, one per line: Name | attribute | rank (0–3)','')+(proposal?'<p>Prior optional noncanonical gear suggestion: '+e(proposal.gearSuggestions??'')+'</p>':'')+'<label><input type="checkbox" name="edit"> Edit actual profile using these explicitly reviewed numbers and HP (changes present health; inspect injuries); confirm every skill rank.</label>'+area('note','Canon reference or explicitly WM-established profile',prior.note)+area('anatomy','Anatomy, size and token footprint; explain any omitted locations',prior.anatomy)+area('actions','Reviewed skills, actions, attack profiles, or no numerical attacks',prior.actions)+area('equipment','Reviewed equipment and any narrative/adjudicated restrictions',prior.equipment)+'<label><input type="checkbox" name="confirm"> I verified these specific values, eligible anatomy, skills, equipment and actions</label></form>',keys,'Approve actual profile');
 if(!v?.confirm)return;requireWM();
 if(!v.edit&&v.additionalSkills?.trim())throw Error('Select Edit actual profile to add new skills.');
 if(v.edit&&JSON.stringify(a._source?.system??a.system)!==before)throw Error("Actor changed while reviewing; reopen before editing.");
 const prepared=v.edit?prepareProfileEdit(a,v,{userId:game.user.id,skillRows}):{patch:{},receipt:explicitProfileReview(a,v,{userId:game.user.id})};const receipt=prepared.receipt;
 // One document update; older checkbox-only receipts cannot clear the gate.
 await a.update({...prepared.patch,'flags.crichtonis.cometProfileRequired':true,'flags.crichtonis.cometWMProfileReview':receipt,'flags.crichtonis.cometNeedsWMProfile':false});
 const issue=npcProfileIssue(a);if(issue)throw Error(issue);
 ui.notifications.info('Numerical review saved for '+a.name+'. Later base-profile changes require reconfirmation.');
}


// Safe, consolidated queue for actually imported NPCs. Does not import packs,
// approve profiles, touch other scenes, or reset existing independent tokens.
export async function openNPCProfileRoster(){
 requireWM();
 const read=()=>profileReviewRoster(game.actors,Array.from(sc()?.tokens??[]).map(t=>t.actor).filter(Boolean));
 const rows=read();if(!rows.length)return ui.notifications.info('No imported NPC numerical profiles require review. Import source actors from the adventure packs first.');
 const pending=rows.filter(r=>r.status==='pending').length,reconfirm=rows.filter(r=>r.status==='reconfirm').length,reviewed=rows.filter(r=>r.status==='reviewed').length;
 const labels={pending:'Not yet reviewed',reconfirm:'Review changed profile',reviewed:'Reviewed'};
 const content='<form><p>World NPCs and independent token NPCs on the current scene. '+pending+' pending · '+reconfirm+' reconfirm · '+reviewed+' reviewed. This queue does not grant or infer statistics.</p><label>Choose a profile'+sel('actor',[['','Choose NPC'],...rows.map(r=>[r.key,r.name+' — '+labels[r.status]+(r.actor.isToken?' (token)':'')])])+'</label><div style="max-height:45vh;overflow:auto"><table><thead><tr><th>NPC</th><th>Review</th><th>Source / issue</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+e(r.name)+(r.actor.isToken?' (token)':'')+'</td><td>'+e(labels[r.status])+(r.noncombatOnly?' · Narrative proposal':'')+'</td><td>'+e(r.source)+(r.issue?'<br>'+e(r.issue):'')+'</td></tr>').join('')+'</tbody></table></div></form>';
 const v=await readForm('Adventure NPC profile review queue',content,['actor'],'Open review');
 if(!v?.actor)return;requireWM();
 const row=read().find(r=>r.key===v.actor);
 if(!row)throw Error('Selected actor is no longer available; reopen the queue.');
 return openNPCProfileReview(row.actor);
}
