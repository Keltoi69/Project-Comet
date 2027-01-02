import {sceneFeet} from './comet-range-contract.mjs';
import {serialFor,activeWM} from './comet-integrity.mjs';
import {actorKey,resolveActor} from './comet-token-instances.mjs';
import {sameActor} from './comet-token-instances.mjs';
import { showCricDialog } from '../utils/dialog-v14.mjs';
// D10/D22/D29: explicit round accounting, independent of initiative order.
import { CrichtonisMovementService } from './movement-service.mjs';
export function roundLedger(previous, encounter, round, allowance) {
  const same = previous?.encounter === encounter && previous?.round === round;
  const spent = same ? Math.max(0, Number(previous.spent)||0) : 0;
  return { encounter, round, spent, allowance, remaining:Math.max(0,allowance-spent) };
}
export function spendDistance(state, distance) {
  if (!Number.isFinite(distance) || distance < 0 || distance > state.remaining) throw Error('Movement exceeds current round allowance.');
  return {...state,spent:state.spent+distance,remaining:state.remaining-distance};
}
export class CometRoundService {
 static current(actor, combat=game.combat) {
  if (!combat?.id || !Number.isInteger(combat.round) || combat.round<1) throw Error('An active encounter round is required.');
  const movement=CrichtonisMovementService.calculate(actor);
  const override=actor.getFlag?.('crichtonis','tacticalAllowance');
  if ((movement.requiresWM || movement.tacticalRideNeedsWM) && !(Number.isFinite(override)&&override>=0)) throw Error('WM must confirm a tactical allowance.');
  const base=Number.isFinite(override)&&override>=0?override:movement.effectiveSpeed;
  const temporal=actor.getFlag?.('crichtonis','cometTemporalMovement');
  return roundLedger(actor.getFlag?.('crichtonis','roundMovement'),combat.id,combat.round,temporal?.encounter===combat.id&&temporal.active&&temporal.round===combat.round?Math.floor(base/2):base);
 }
 static key(combat=game.combat){return combat?.id&&combat.round>0?combat.id+':'+combat.round:''}
 static participant(actor,combat=game.combat){return !!combat?.combatants?.some?.(c=>sameActor(c.actor,actor))}
 static actionAvailable(actor,combat=game.combat){
  const key=this.key(combat);
  return !key||!this.participant(actor,combat)||actor.getFlag?.('crichtonis','mainAction')?.key!==key;
 }
 static async commitMain(actor,reason,{requestId=null}={}){
  if(!game.user?.isGM&&!actor?.isOwner)return false;
  if(!this.key()||!this.participant(actor))return true;
  if(!activeWM())return (await requestRound(actor,'main',{reason:String(reason)})).ok;
  const key=this.key();return serialFor('round:'+actorKey(actor),async()=>{
   assertRoundClear(actor,requestId);if(key!==this.key()||!this.participant(actor))return false;
   if(!this.actionAvailable(actor)){ui.notifications.warn('Main action already recorded this round. WasteMaster can correct the record.');return false;}
   await writeRoundFlag(actor,'mainAction',{key,reason});return true;
  });
 }
 static async commitDodge(actor,{requestId=null}={}){
  const key=this.key();if(!key)return true;
  if(!activeWM())return (await requestRound(actor,'dodge',{})).ok;
  return serialFor('round:'+actorKey(actor),async()=>{
   assertRoundClear(actor,requestId);if(key!==this.key()||actor.getFlag('crichtonis','lastDodgeRound')===key)return false;
   await writeRoundFlag(actor,'lastDodgeRound',key);return true;
  });
 }
 static async resetMain(actor){if(!activeWM())return;await serialFor('round:'+actorKey(actor),()=>{assertRoundClear(actor);return actor.unsetFlag('crichtonis','mainAction');})}
 static async spend(actor,distance,{dodge=false,requestId=null}={}) {
  if(!game.user?.isGM&&!actor.isOwner)throw Error('Movement ledger permission denied.');
  if(!activeWM()){
   const result=await requestRound(actor,'move',{distance,dodge});if(!result.ok)throw Error(result.error??'Movement was not committed.');return result.state;
  }
  const key=this.key();return serialFor('round:'+actorKey(actor),async()=>{
   assertRoundClear(actor,requestId);if(key!==this.key())throw Error('Round changed; record actual movement with the WM.');
   const state=this.current(actor);
   if(dodge && distance>Math.floor(state.allowance/2))throw Error('Dodge movement exceeds half tactical speed.');
   const updated=spendDistance(state,distance);
   await writeRoundFlag(actor,'roundMovement',updated);return updated;
  });
 }
 static async openDialog() {
  if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
  const actor=canvas.tokens.controlled[0]?.actor;
  if(!actor)return ui.notifications.warn('Select a token before recording movement.');
  if(unresolvedRoundRequests(actor).length)return reviewRoundReceipts(actor);
  let state;try{state=this.current(actor)}catch(e){return ui.notifications.warn(e.message)}
  const val=await new Promise(resolve=>showCricDialog({title:'Record tactical movement',content:`<form><p>Round ${state.round}: ${state.remaining} ft remain from ${state.allowance} ft. Record actual approved path length (including terrain costs).</p><label>Feet <input name="distance" type="number" min="0" max="${state.remaining}" value="0"></label></form>`,buttons:{ok:{label:'Record',callback:h=>resolve(Number((h[0]??h).querySelector('[name=distance]').value))},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
  if(val!==null)try{await this.spend(actor,val)}catch(e){ui.notifications.warn(e.message)}
 }
}

// Persistent per-Actor receipts are the idempotency boundary. A short bounded
// message cache only prevents duplicate hooks, never authorizes another debit.
const handled=new Map(),HANDLED_LIMIT=2048,HANDLED_TTL=120000,MAX_REQUESTS=256;
export function rememberRoundMessage(cache,id,now=Date.now()){
 for(const [k,t] of cache)if(now-t>HANDLED_TTL)cache.delete(k);
 if(cache.has(id))return false;
 cache.set(id,now);while(cache.size>HANDLED_LIMIT)cache.delete(cache.keys().next().value);
 return true;
}
class RoundReconciliationError extends Error {
 constructor(message){super(message);this.name='RoundReconciliationError';}
}
const scope='crichtonis';
const stable=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(stable):Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]))):v??null;
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const roundFlag=(a,k)=>structuredClone(a.getFlag(scope,k)??null);
export function unresolvedRoundRequests(actor,exclude=null){
 return Object.entries(actor.getFlag(scope,'cometRoundRequests')?.requests??{}).filter(([id,r])=>id!==exclude&&['prepared','needs-reconciliation'].includes(r.state));
}
function assertRoundClear(actor,exclude=null){
 if(unresolvedRoundRequests(actor,exclude).length)throw Error('Unresolved round receipt. Active WasteMaster: open Record round movement to reconcile before further expenditure.');
}
async function writeRoundFlag(actor,key,value){
 try{await actor.setFlag(scope,key,value);if(!equal(actor.getFlag(scope,key),value))throw Error('Readback differs');}
 catch(err){throw new RoundReconciliationError('Round ledger write may be incomplete: '+String(err.message??err));}
}
async function saveRoundLedger(a,value){
 // Replacement prevents a previous round's keys accumulating through nested merges.
 const op=globalThis.foundry?.data?.operators?.ForcedReplacement;
 if(op&&a.update)await a.update({'flags.crichtonis.cometRoundRequests':op.create(value)});
 else await a.setFlag(scope,'cometRoundRequests',value);
}
async function requestRound(actor,kind,args){
 const gm=game.users?.activeGM;if(!gm)throw Error('An active WasteMaster is required to authorize round expenditure.');
 const id=foundry.utils.randomID(),key=CometRoundService.key(),uuid=actorKey(actor);
 return new Promise((resolve,reject)=>{
  let hook,timer;const clean=()=>{clearTimeout(timer);Hooks.off('createChatMessage',hook)};
  hook=Hooks.on('createChatMessage',msg=>{
   const r=msg.flags?.crichtonis?.cometRoundResponse;
   if(r?.id!==id||msg.author?.id!==gm.id)return;
   clean();resolve(r);
  });
  timer=setTimeout(()=>{clean();reject(Error('Round request timed out; verify token position and ledger with WM before retrying.'))},20000);
  ChatMessage.create({whisper:[gm.id,game.user.id],content:'<p>Round expenditure request.</p>',flags:{crichtonis:{cometRoundRequest:{id,key,uuid,kind,...args}}}}).catch(err=>{clean();reject(err)});
 });
}
const position=t=>({x:Number(t.x),y:Number(t.y)});
const samePoint=(a,b)=>a&&b&&a.x===b.x&&a.y===b.y;
const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
export function tokenMoveDistance(token,changes,scene,opts={}){
 const from=position(token),to={x:Number(changes.x??token.x),y:Number(changes.y??token.y)};
 const waypoints=opts.crichtonisWaypoints??[];
 if(!validPoint(from)||!validPoint(to)||!Array.isArray(waypoints)||waypoints.length>64||!waypoints.every(validPoint))return null;
 const route=[from,...waypoints,to];
 // Never measure another scene using the current canvas grid.
 const grid=globalThis.canvas?.scene?.id===scene?.id?globalThis.canvas?.grid:null;
 const measured=grid?.measurePath?.(route);
 if(Number.isFinite(measured?.distance)&&measured.distance>=0)return measured.distance;
 if(Number(scene?.grid?.type??0)!==0)return null;
 const size=Number(scene?.grid?.size??scene?.dimensions?.size),unit=Number(scene?.grid?.distance??scene?.dimensions?.distance);
 return size>0&&unit>0?route.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-route[i].x,p.y-route[i].y)*unit/size,0):null;
}
const allowedMoves=new Map();
function tokenInEncounter(token,actor,combat=game.combat){
 if(!CometRoundService.participant(actor,combat))return false;
 const matches=Array.from(combat.combatants??[]).filter(c=>sameActor(c.actor,actor));
 return matches.some(c=>!c.tokenId||c.tokenId===token.id)&&(!combat.scene?.id||combat.scene.id===token.parent?.id);
}
export function approveTokenMove(state,distance){
 // Preflight before any token or ledger mutation. No rounding up through the limit.
 return spendDistance(state,distance);
}
async function commitTokenMove(actor,r,sender,requestId){
 const token=await fromUuid(r.tokenUuid).catch(()=>null);
 if(token?.documentName!=='Token'||!sameActor(token.actor,actor)||!tokenInEncounter(token,actor)||!sender.isGM&&(!actor.testUserPermission(sender,'OWNER')||token.canUserModify?.(sender,'update')===false))throw Error('The exact combat token or its permissions changed.');
 if(token.getFlag(scope,'cometMountedPair')?.role==='rider')throw Error('Move the linked vehicle, or dismount first.');
 if(!validPoint(r.from)||!validPoint(r.to)||!samePoint(position(token),r.from)||!Array.isArray(r.waypoints??[]))throw Error('Token position changed; repeat the movement from its actual location.');
 return serialFor('round:'+actorKey(actor),async()=>{
  assertRoundClear(actor,requestId);
  if(!activeWM()||r.key!==CometRoundService.key()||!samePoint(position(token),r.from)||!tokenInEncounter(token,actor))throw Error('Round or token position changed.');
  const distance=tokenMoveDistance(token,r.to,token.parent,{crichtonisWaypoints:r.waypoints??[]});
  if(distance===null)throw Error('Active WasteMaster must view this gridded scene or confirm its scale before moving.');
  const prior=roundFlag(actor,'roundMovement'),state=CometRoundService.current(actor),next=approveTokenMove(state,distance);
  if(distance===0&&samePoint(r.from,r.to))return state;
  const rollback=async()=>{
   try{
    if(!equal(roundFlag(actor,'roundMovement'),next)||!samePoint(position(token),r.from))throw Error('Movement or ledger no longer matches the prepared receipt.');
    if(prior===null)await actor.unsetFlag(scope,'roundMovement');else await writeRoundFlag(actor,'roundMovement',prior);
    if(!equal(roundFlag(actor,'roundMovement'),prior))throw Error('Ledger rollback readback differs.');
   }catch(error){throw new RoundReconciliationError('Movement rollback needs WM reconciliation: '+error.message);}
  };
  // Reserve actual, WM-measured distance before changing the token.
  await writeRoundFlag(actor,'roundMovement',next);
  if(!activeWM()||r.key!==CometRoundService.key()||!samePoint(position(token),r.from)){
   await rollback();throw Error('Round or token changed before the move; reservation returned.');
  }
  const approval=foundry.utils.randomID();
  allowedMoves.set(token.uuid,{approval,to:r.to});
  let result;
  try{result=await token.update({x:r.to.x,y:r.to.y},{cometRoundCommit:approval});}
  catch(err){
   if(samePoint(position(token),r.to)&&equal(roundFlag(actor,'roundMovement'),next))return next;
   // A transport failure may have applied the position on the server. Keep the
   // debit and durable receipt instead of refunding potentially spent movement.
   throw new RoundReconciliationError('Token update outcome uncertain; movement is reserved until WM review: '+err.message);
  }finally{allowedMoves.delete(token.uuid);}
  if(samePoint(position(token),r.to)&&equal(roundFlag(actor,'roundMovement'),next))return next;
  if(!result&&samePoint(position(token),r.from)){await rollback();throw Error('Token update declined; movement reservation returned.');}
  throw new RoundReconciliationError('Token position or movement ledger differs from the approved result; reconcile before retrying.');
 });
}
async function snapshotRequest(a,r){
 const token=r.kind==='tokenMove'&&typeof r.tokenUuid==='string'?await fromUuid(r.tokenUuid).catch(()=>null):null;
 return {movement:roundFlag(a,'roundMovement'),main:roundFlag(a,'mainAction'),dodge:roundFlag(a,'lastDodgeRound'),tokenUuid:token?.uuid??null,position:token?position(token):null};
}
export async function executeRoundRequest(a,r,sender){
 const reply={id:r?.id,ok:false};
 if(!activeWM()||!sender||!a||typeof r?.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(r.id)||!sender.isGM&&!a.testUserPermission(sender,'OWNER')||r.uuid!==actorKey(a)||!CometRoundService.participant(a)||r.key!==CometRoundService.key())return {...reply,error:'Actor, access or current round changed.'};
 if(!['main','dodge','move','tokenMove'].includes(r.kind)||r.kind==='tokenMove'&&(typeof r.tokenUuid!=='string'||r.tokenUuid.length>300||!validPoint(r.from)||!validPoint(r.to)||!Array.isArray(r.waypoints??[])||(r.waypoints??[]).length>64||!(r.waypoints??[]).every(validPoint)))return {...reply,error:'Invalid round request.'};
 return serialFor('round-request:'+actorKey(a),async()=>{
  const existing=a.getFlag(scope,'cometRoundRequests')??{key:r.key,requests:{}},id=sender.id+'-'+r.id;
  if(existing.key!==r.key&&unresolvedRoundRequests(a).length)return {...reply,error:'Prior round receipt requires WM reconciliation.'};
  const ledger=existing.key===r.key?existing:{key:r.key,requests:{}},prior=ledger.requests[id];
  if(prior)return prior.state==='resolved'?structuredClone(prior.reply):{...reply,error:'Prior request may have been partially recorded; use Record round movement to reconcile.'};
  try{assertRoundClear(a);if(Object.keys(ledger.requests).length>=MAX_REQUESTS)throw Error('Round receipt capacity reached; ask the WM to advance or review the round.');}
  catch(err){return {...reply,error:err.message};}
  const before=await snapshotRequest(a,r);
  const record={state:'prepared',requestId:r.id,kind:r.kind,at:Date.now(),before,requested:r.kind==='tokenMove'?{tokenUuid:r.tokenUuid,from:r.from,to:r.to}:r.kind==='move'?{distance:r.distance,dodge:r.dodge===true}:{}};
  const save=next=>saveRoundLedger(a,{key:r.key,requests:{...ledger.requests,[id]:next}});
  try{await save(record);}catch(err){return {...reply,error:'Unable to reserve round receipt; verify state before retrying: '+err.message};}
  let reconciliation=false;
  try{
   if(!activeWM()||r.key!==CometRoundService.key())throw Error('Active WM or round changed.');
   if(r.kind==='main'&&typeof r.reason==='string'&&r.reason.length<=300)reply.ok=await CometRoundService.commitMain(a,r.reason,{requestId:id});
   else if(r.kind==='dodge')reply.ok=await CometRoundService.commitDodge(a,{requestId:id});
   else if(r.kind==='move'&&Number.isFinite(r.distance)&&r.distance>=0){reply.state=await CometRoundService.spend(a,r.distance,{dodge:r.dodge===true,requestId:id});reply.ok=true;}
   else if(r.kind==='tokenMove'){reply.state=await commitTokenMove(a,r,sender,id);reply.ok=true;}
   else throw Error('Invalid round request.');
   if(!reply.ok)reply.error='Round action declined.';
  }catch(err){reply.ok=false;reply.error=String(err.message??err);reconciliation=err instanceof RoundReconciliationError;}
  const after=await snapshotRequest(a,r);
  if(!reply.ok&&!equal(before,after))reconciliation=true;
  try{await save({...record,state:reconciliation?'needs-reconciliation':'resolved',reply:{...reply},after,finishedAt:Date.now()});}
  catch(err){return {...reply,ok:false,error:'Outcome receipt could not be persisted. WM must inspect actual state before retrying.'};}
  return reply;
 });
}
export async function handleRoundRequest(msg){
 const r=msg.flags?.crichtonis?.cometRoundRequest;if(!activeWM()||!r||!rememberRoundMessage(handled,msg.id))return;
 const sender=msg.author??game.users.get(msg._source?.author);
 let reply={id:r.id,ok:false};
 try{if(r.kind==='tokenMove'&&Number.isFinite(msg.timestamp)&&Date.now()-msg.timestamp>20000)throw Error('Movement request expired before authorization.');const a=await resolveActor(r.uuid);reply=await executeRoundRequest(a,r,sender);}catch(err){reply.error=String(err.message??err);}
 await ChatMessage.create({whisper:[sender?.id??game.user.id,game.user.id],content:'<p>Round expenditure '+(reply.ok?'recorded':'declined')+'.</p>',flags:{crichtonis:{cometRoundResponse:reply}}});
}
async function reviewRoundReceipts(actor){
 const entries=unresolvedRoundRequests(actor),esc=foundry.utils.escapeHTML;
 const record=entries[0];if(!record)return;
 const [id,r]=record;
 const current=await snapshotRequest(actor,{kind:r.kind,tokenUuid:r.requested?.tokenUuid});
 const val=await new Promise(resolve=>showCricDialog({title:'Reconcile round receipt',content:'<form><p>Inspect the actual scene and round ledger before clearing this receipt. No token is moved by this dialog.</p><p>Receipt '+esc(id)+'</p><pre>'+esc(JSON.stringify({before:r.before,requested:r.requested,after:r.after,current},null,2))+'</pre><label>Correct current-round spent feet (blank = leave as recorded)<input name="spent" type="number" min="0"></label><label>WM review note<input name="note"></label><label><input type="checkbox" name="confirmed">I verified actual token position and expenditure.</label></form>',buttons:{ok:{label:'Record review',callback:h=>{const form=(h[0]??h).querySelector('form');resolve({spent:form.elements.spent.value,note:form.elements.note.value,confirmed:form.elements.confirmed.checked});}},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
 if(!val||!val.confirmed||!val.note.trim()||!activeWM())return;
 await serialFor('round-request:'+actorKey(actor),async()=>serialFor('round:'+actorKey(actor),async()=>{
  const ledger=actor.getFlag(scope,'cometRoundRequests'),latest=ledger?.requests?.[id];if(!latest||!['prepared','needs-reconciliation'].includes(latest.state))throw Error('Receipt changed; reopen review.');
  if(!equal(current,await snapshotRequest(actor,{kind:r.kind,tokenUuid:r.requested?.tokenUuid})))throw Error('Actual state changed; reopen review.');
  if(val.spent!==''){
   if(ledger.key!==CometRoundService.key())throw Error('Cannot change current allowance using an earlier round receipt.');
   const state=CometRoundService.current(actor),spent=Number(val.spent);
   if(!Number.isFinite(spent)||spent<0||spent>state.allowance)throw Error('Enter a valid actual expenditure within the allowance.');
   await writeRoundFlag(actor,'roundMovement',{...state,spent,remaining:state.allowance-spent});
  }
  await saveRoundLedger(actor,{...ledger,requests:{...ledger.requests,[id]:{...latest,state:'resolved',reply:{id:latest.requestId??latest.reply?.id,ok:false,error:'WM reconciled this receipt; new requests are allowed.'},review:{by:game.user.id,note:val.note.trim(),at:Date.now()}}}});
 }));
 ui.notifications.info('Round receipt reviewed. Confirm token position before continuing.');
}
export function registerRoundMovement(){
 Hooks.on('createChatMessage',msg=>handleRoundRequest(msg).catch(err=>console.warn('Crichtonis round request',err)));
 const pending=new Set();
 Hooks.on('preUpdateToken',(token,changes,options,userId)=>{
  if(userId!==game.user?.id||(!('x' in changes)&&!('y' in changes))||!CometRoundService.participant(token.actor)||!CometRoundService.key())return;
  const to={x:Number(changes.x??token.x),y:Number(changes.y??token.y)},from=position(token);
  const approved=allowedMoves.get(token.uuid);
  if(activeWM()&&approved?.approval===options?.cometRoundCommit&&samePoint(approved?.to,to))return;
  if(activeWM()&&options?.cometMountedFollow&&token.getFlag(scope,'cometMountedPair')?.role==='rider')return;
  if(samePoint(from,to))return;
  try{
   if(pending.has(token.uuid))throw Error('Previous movement request is awaiting confirmation.');
   if(token.getFlag(scope,'cometMountedPair')?.role==='rider')throw Error('Move the linked vehicle, or dismount before moving independently.');
   if(!validPoint(from)||!validPoint(to))throw Error('Invalid token coordinates.');
   const actor=token.actor,key=CometRoundService.key(),waypoints=options?.crichtonisWaypoints??[];
   if(!Array.isArray(waypoints)||waypoints.length>64||!waypoints.every(validPoint))throw Error('Invalid movement path.');
   if(Object.keys(changes).some(k=>!['x','y','_id','_stats'].includes(k)&&changes[k]!==token[k]))throw Error('Move the token separately from other token configuration changes.');
   pending.add(token.uuid);
   const args={tokenUuid:token.uuid,from,to,waypoints:structuredClone(waypoints)};
   // Always cancel original position write, including WM drags. The active WM
   // performs the authorized position update only after the ledger debit.
   queueMicrotask(async()=>{
    try{
     const reply=activeWM()?await executeRoundRequest(actor,{id:foundry.utils.randomID(),key,uuid:actorKey(actor),kind:'tokenMove',...args},game.user):await requestRound(actor,'tokenMove',args);
     if(!reply.ok)ui.notifications.warn(reply.error??'Movement declined.');
    }catch(err){ui.notifications.warn(err.message);}finally{pending.delete(token.uuid);}
   });
  }catch(error){ui.notifications.warn(error.message);}
  return false;
 });
}

// D165 forced displacement does not consume voluntary movement. Exact token,
// same elevation, collision/footprint and distance fail closed before writing.
export function displacementIssue({from,to,feetPerPixel,width,height,bounds,occupied=[],maximum=10}){
 if(!validPoint(from)||!validPoint(to)||!Number.isFinite(feetPerPixel)||feetPerPixel<=0||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)return 'Invalid scene scale or footprint.';
 const distance=Math.hypot(to.x-from.x,to.y-from.y)*feetPerPixel;
 if(distance<=0||distance>maximum+1e-8)return 'Displacement must be greater than zero and no more than '+maximum+' ft.';
 if(!bounds||![bounds.x,bounds.y,bounds.width,bounds.height].every(Number.isFinite)||to.x<bounds.x||to.y<bounds.y||to.x+width>bounds.x+bounds.width||to.y+height>bounds.y+bounds.height)return 'Destination is outside scene bounds.';
 if(occupied.some(o=>to.x<o.x+o.width&&to.x+width>o.x&&to.y<o.y+o.height&&to.y+height>o.y))return 'Destination footprint overlaps an occupied token.';
 return '';
}
export function forcedDisplacementPreflight(token,to,combat=game.combat){
 if(!activeWM()||!token?.actor||!tokenInEncounter(token,token.actor,combat)||canvas.scene?.id!==token.parent?.id||!token.object)return 'Active WasteMaster must view the exact encounter token.';
 if(token.getFlag(scope,'cometMountedPair'))return 'Mounted pairs require manual displacement review.';
 const scene=token.parent,grid=scene.grid,size=Number(grid.size),feet=sceneFeet(Number(grid.distance),grid.units),width=Number(token.width)*size,height=Number(token.height)*size,from=position(token);
 const occupied=Array.from(scene.tokens??[]).filter(t=>t.id!==token.id&&Number(t.elevation)===Number(token.elevation)).map(t=>({x:t.x,y:t.y,width:Number(t.width)*size,height:Number(t.height)*size}));
 const bounds=scene.dimensions?.sceneRect??{x:0,y:0,width:scene.width,height:scene.height};
 const issue=displacementIssue({from,to,feetPerPixel:feet/size,width,height,bounds,occupied});if(issue)return issue;
 try{
  // Center and all four corners must have a clear native movement path.
  for(const [dx,dy] of [[width/2,height/2],[1,1],[width-1,1],[1,height-1],[width-1,height-1]]){
   if(token.object.checkCollision({x:to.x+dx,y:to.y+dy},{origin:{x:from.x+dx,y:from.y+dy},type:'move',mode:'any'})!==false)return 'Native movement collision or unavailable path.';
  }
 }catch{return 'Native movement collision could not be verified.';}
 return '';
}
export async function commitForcedDisplacement(token,to,from,combat=game.combat){
 return serialFor('round:'+actorKey(token.actor),async()=>{
  assertRoundClear(token.actor);
  if(game.combat?.id!==combat?.id||!samePoint(position(token),from))throw Error('Target position or encounter changed; reconcile manually.');
  const issue=forcedDisplacementPreflight(token,to,combat);if(issue)throw Error(issue);
  const approval=foundry.utils.randomID();allowedMoves.set(token.uuid,{approval,to});
  try{await token.update({x:to.x,y:to.y},{cometRoundCommit:approval});if(!samePoint(position(token),to))throw Error('Forced movement readback failed.');}
  finally{allowedMoves.delete(token.uuid);}
  return true;
 });
}
