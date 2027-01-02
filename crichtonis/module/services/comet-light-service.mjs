// Inventory-owned token lighting. Profiles are explicit WM-confirmed values; sample presets are not canon.
import {activeWM,canOwn,serialFor,stockSerial,itemDenied} from './comet-integrity.mjs';
import {CricDialogV2} from '../utils/dialog-v14.mjs';
const M='crichtonis', F='cometLight', P='cometLightProfile', B='cometLightBurn';
export const LIGHT_PRESETS=Object.freeze({
 candle:{label:'Candle',bright:5,dim:10,angle:360,color:'#ffd29a',duration:1800,mode:'self',units:1},
 lantern:{label:'Flame lantern',bright:15,dim:30,angle:360,color:'#ffd29a',duration:3600,mode:'fuel',units:1},
 glow:{label:'Glow lantern',bright:20,dim:40,angle:360,color:'#c0edff',duration:7200,mode:'fuel',units:1},
 torch:{label:'Torch',bright:15,dim:30,angle:360,color:'#ffbc78',duration:1800,mode:'self',units:1},
 beam:{label:'Focused hand lamp',bright:30,dim:60,angle:60,color:'#fff2cc',duration:3600,mode:'fuel',units:1}
});
export function validLightProfile(p){
 return p?.confirmed===true&&[p.bright,p.dim,p.angle,p.duration,p.units].every(Number.isFinite)&&p.bright>=0&&p.dim>=p.bright&&p.dim>0&&p.dim<=1000&&p.angle>0&&p.angle<=360&&p.duration>0&&p.duration<=31536000&&Number.isSafeInteger(p.units)&&p.units>0&&['self','fuel','charge'].includes(p.mode)&&/^#[a-f0-9]{6}$/i.test(p.color)&& (p.mode!=='fuel'||typeof p.fuelId==='string'&&p.fuelId.length>0);
}
export function remainingLight(state,worldTime){return Math.max(0, Math.min(state.remaining, state.end-Math.max(state.started,state.lastWorldTime??state.started,worldTime)))}
export function lightCandidates(actor){return Array.from(actor?.items??[]).filter(i=>!itemDenied(i)&&(i.getFlag?.(M,P)||i.getFlag?.(M,'cometLightCandidate')||/\b(lantern|candle|torch|hand lamp|flashlight)\b/i.test(i.name)));}
function sceneUnitFactor(scene){const u=String(scene?.grid?.units??'');return /^(ft|foot|feet)$/i.test(u)?1:/^(m|meters?|metres?)$/i.test(u)?0.3048:null}
const esc=s=>foundry.utils.escapeHTML(String(s??''));
function tokenLight(token){const l=token.light?.toObject?.()??token._source?.light??token.light;return structuredClone(l??{})}
function lightEqual(a,b){return ['bright','dim','angle','color','alpha'].every(k=>String(a?.[k]??'')===String(b?.[k]??''));}
function available(i){return Number(i?.system?.quantity??0)}
function authorized(actor,user,doc){return !!doc&&!!actor&&canOwn(actor,user)&&!!user&&!!(user.isGM||doc.canUserModify?.(user,'update')||doc.testUserPermission?.(user,'OWNER'))}
async function configure(token,item){
 if(!activeWM())return ui.notifications.warn('The active WasteMaster confirms new light profiles.');
 const chosen=item.getFlag(M,'cometApprovedLightPreset')??(/glow/i.test(item.name)?'glow':/candle/i.test(item.name)?'candle':/torch/i.test(item.name)?'torch':/lamp/i.test(item.name)?'beam':'lantern');
 const p={...(LIGHT_PRESETS[chosen]??LIGHT_PRESETS.lantern),...(item.getFlag(M,P)??{})};
 const fuel=Array.from(token.actor.items??[]).filter(x=>x.id!==item.id&&!itemDenied(x)&&['gear','material','consumable','ammo'].includes(x.type));
 const v=await CricDialogV2.input({window:{title:'Confirm light profile: '+item.name},content:'<p>Approved light presets are starting values. Confirm actual source, compatible fuel and any item-specific changes.</p>'+['bright','dim','angle','duration','units'].map(k=>'<label>'+({bright:'Bright radius (ft)',dim:'Dim radius (ft)',angle:'Angle (degrees)',duration:'Seconds per fuel/charge use',units:'Fuel units per use'}[k])+'<input type="number" name="'+k+'" value="'+p[k]+'"></label>').join('')+'<label>Color<input type="color" name="color" value="'+p.color+'"></label><label>Consumption<select name="mode">'+['self','fuel','charge'].map(x=>'<option '+(x===p.mode?'selected':'')+' value="'+x+'">'+({self:'Consume own quantity',fuel:'Consume linked fuel Item',charge:'Internal charges'}[x])+'</option>').join('')+'</select></label><label>Fuel Item<select name="fuelId"><option value="">Select actual compatible source</option>'+fuel.map(x=>'<option '+(p.fuelId===x.id?'selected':'')+' value="'+esc(x.id)+'">'+esc(x.name)+' ('+available(x)+')</option>').join('')+'</select></label><label>Internal charges available<input type="number" min="0" name="charges" value="'+Number(item.getFlag(M,'cometLightCharges')??0)+'"></label><label><input name="confirmed" type="checkbox"> Confirm the profile and fuel compatibility</label>',ok:{label:'Save confirmed profile'},rejectClose:false});
 if(!v)return;
 const next={...Object.fromEntries(['bright','dim','angle','duration','units'].map(k=>[k,Number(v[k])])),color:v.color,mode:v.mode,fuelId:v.fuelId,confirmed:v.confirmed===true,confirmedBy:game.user.id};
 if(!validLightProfile(next)||next.mode==='fuel'&&!fuel.some(x=>x.id===next.fuelId)||!Number.isSafeInteger(Number(v.charges))||Number(v.charges)<0)return ui.notifications.warn('Invalid profile or unconfirmed fuel.');
 if(item.getFlag(M,B)?.tokenUuid)return ui.notifications.warn('Extinguish this light before editing its profile.');
 await item.update({['flags.'+M+'.'+P]:next,['flags.'+M+'.cometLightCharges']:Number(v.charges)});
}
async function extinguish(doc,state){
 const actor=doc.actor,item=actor?.items.get(state.itemId);
 const remaining=remainingLight(state,game.time.worldTime);
 // If another native tool changed lighting, do not overwrite it.
 const patch={['flags.'+M+'.'+F]:new foundry.data.operators.ForcedDeletion()};
 if(lightEqual(tokenLight(doc),state.applied))patch.light=state.previous;
 await doc.update(patch);
 if(item&&item.getFlag(M,B)?.tokenUuid===doc.uuid)await item.setFlag(M,B,{remaining,tokenUuid:null});
}
async function commit(doc,itemId,user){
 if(!activeWM()||!authorized(doc?.actor,user,doc))throw Error('WasteMaster authority or token ownership missing.');
 return stockSerial(()=>serialFor('comet-light:'+doc.uuid,async()=>{
  const actor=doc.actor,state=doc.getFlag(M,F);
  if(state){if(itemId!==null)throw Error('A light is already active.');await extinguish(doc,state);return 'Light extinguished.'}
  if(itemId===null)throw Error('No system-owned light is active.');
  const item=actor.items.get(itemId),p=item?.getFlag(M,P);
  if(!item||itemDenied(item)||!validLightProfile(p))throw Error('No confirmed usable light profile.');
  const reserve=item.getFlag(M,B)??{};
  if(reserve.tokenUuid&&reserve.tokenUuid!==doc.uuid)throw Error('This light is already in use on a different token.');
  const factor=sceneUnitFactor(doc.parent);if(factor===null)throw Error('Confirm scene distance units (feet/metres) before adding lighting.');
  const previous=tokenLight(doc);if(Number(previous.bright)>0||Number(previous.dim)>0)throw Error('Token has other active lighting; extinguish or reconcile it first.');
  const current=Number(game.time.worldTime);if(!Number.isFinite(current))throw Error('World time unavailable.');
  const fuel=p.mode==='fuel'?actor.items.get(p.fuelId):item;
  let remaining=Number(reserve.remaining)||0,debited=null;
  if(remaining<=0){
   if(!fuel||itemDenied(fuel))throw Error('Compatible fuel source is missing.');
   if(p.mode==='charge'){
    const old=Number(item.getFlag(M,'cometLightCharges')??0);if(old<p.units)throw Error('No internal charges remain.');
    debited={doc:item,key:'flags.'+M+'.cometLightCharges',old};await item.update({[debited.key]:old-p.units});
   }else{
    const old=available(fuel);if(!Number.isSafeInteger(old)||old<p.units)throw Error('Not enough light fuel/uses remain.');
    debited={doc:fuel,key:'system.quantity',old};await fuel.update({[debited.key]:old-p.units});
   }
   remaining=p.duration;
  }
  const applied={...previous,bright:p.bright*factor,dim:p.dim*factor,angle:p.angle,color:p.color,alpha:.35};
  const next={itemId:item.id,started:current,lastWorldTime:current,end:current+remaining,remaining,previous,applied};
  try{
   await item.setFlag(M,B,{remaining,tokenUuid:doc.uuid});
   await doc.update({light:applied,['flags.'+M+'.'+F]:next});
  }catch(err){
   // Compensate only if token update did not persist. WM-visible failure otherwise.
   if(!doc.getFlag(M,F)){await item.setFlag(M,B,reserve).catch(()=>{});if(debited)await debited.doc.update({[debited.key]:debited.old}).catch(()=>{});}
   throw err;
  }
  return 'Light lit for '+remaining+' seconds of world time.';
 }));
}
export async function openTokenLight(doc){
 if(!authorized(doc?.actor,game.user,doc))return;
 if(doc.getFlag(M,F)){
  if(activeWM())return commit(doc,null,game.user).then(m=>ui.notifications.info(m));
  return ChatMessage.create({whisper:game.users.filter(u=>u.isGM).map(u=>u.id),content:'<p>Request to extinguish inventory light.</p>',flags:{[M]:{cometLightRequest:{token:doc.uuid,item:null}}}});
 }
 const items=lightCandidates(doc.actor);
 if(!items.length)return ui.notifications.warn('No inventory light source found.');
 const v=await CricDialogV2.input({window:{title:'Inventory light'},content:'<label>Light source<select name="item">'+items.map(i=>'<option value="'+esc(i.id)+'">'+esc(i.name)+' — '+(validLightProfile(i.getFlag(M,P))?'ready':'needs WM profile')+'</option>').join('')+'</select></label>'+(activeWM()?'<label><input type="checkbox" name="configure"> Configure or edit profile</label>':''),ok:{label:'Continue'},rejectClose:false});
 if(!v)return;const i=doc.actor.items.get(v.item);if(!i)return;
 if(activeWM()&&(v.configure||!validLightProfile(i.getFlag(M,P))))return configure(doc,i);
 if(!validLightProfile(i.getFlag(M,P)))return ui.notifications.warn('The WasteMaster must configure this light before use.');
 if(activeWM())return commit(doc,i.id,game.user).then(m=>ui.notifications.info(m));
 const wm=game.users.activeGM;if(!wm)return ui.notifications.warn('Active WasteMaster required for fuel and token transactions.');
 return ChatMessage.create({whisper:[wm.id],content:'<p>Request to activate confirmed inventory light.</p>',flags:{[M]:{cometLightRequest:{token:doc.uuid,item:i.id}}}});
}
export function registerLightHooks(){
 Hooks.on('createChatMessage',async m=>{
  if(!activeWM())return;const req=m.getFlag?.(M,'cometLightRequest');if(!req||m.getFlag(M,'cometLightProcessed'))return;
  // Verify the original sender and exact token on server-backed document; no user-provided fuel data.
  try{
   await m.setFlag(M,'cometLightProcessed',true);
   const sender=m.author,doc=await fromUuid(req.token);
   if(doc?.documentName!=='Token'||!authorized(doc.actor,sender,doc))throw Error('Unauthorized token light request.');
   // Explicit on versus off: replay or races must not toggle in reverse.
   if((req.item===null)!==!!doc.getFlag(M,F))return;
   const result=await commit(doc,req.item,sender);await ChatMessage.create({whisper:[sender.id,game.user.id],content:'<p>'+esc(result)+'</p>'});
  }catch(err){console.warn('Crichtonis | light request',err);ui.notifications.warn(err.message)}
 });
 const expire=async()=>{if(!activeWM())return;for(const scene of game.scenes??[])for(const doc of scene.tokens??[]){
  if(!doc.getFlag(M,F))continue;
  await stockSerial(()=>serialFor('comet-light:'+doc.uuid,async()=>{
   const state=doc.getFlag(M,F);if(!state)return;
   const time=Number(game.time.worldTime);if(!Number.isFinite(time))return;
   if(remainingLight(state,time)===0||!doc.actor?.items.get(state.itemId))await extinguish(doc,state);
   else if(time>(state.lastWorldTime??state.started))await doc.update({['flags.'+M+'.'+F+'.lastWorldTime']:time});
  })).catch(err=>console.warn('Crichtonis | light expiry',err));
 }};
 Hooks.on('deleteToken',async doc=>{if(!activeWM())return;const st=doc.getFlag(M,F);const item=doc.actor?.items.get(st?.itemId);if(st&&item&&item.getFlag(M,B)?.tokenUuid===doc.uuid)await item.setFlag(M,B,{remaining:remainingLight(st,game.time.worldTime),tokenUuid:null}).catch(()=>{});});
 Hooks.on('updateWorldTime',()=>void expire());Hooks.on('ready',()=>void expire());
}
