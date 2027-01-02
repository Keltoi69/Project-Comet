// Exact scene token pairing; no speed or HP is copied between Actors.
import {activeWM,serialFor} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
import {CometRoundService} from './comet-round-service.mjs';
const M='crichtonis',F='cometMountedTokenPair';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
export function pairedPosition(mount,offset){
 return {x:mount.x+(offset.x??0),y:mount.y+(offset.y??0),elevation:mount.elevation??0,rotation:mount.rotation??0};
}
async function unpair(token){
 const st=token.getFlag(M,F);if(!st)return;
 const other=await fromUuid(st.other).catch(()=>null);
 if(other?.getFlag(M,F)?.other===token.uuid)await other.unsetFlag(M,F);
 await token.unsetFlag(M,F);
}
export async function linkMountedTokens(rider,mount){
 if(!activeWM()||rider?.documentName!=='Token'||mount?.documentName!=='Token'||rider.uuid===mount.uuid||rider.parent!==mount.parent||mount.actor?.type!=='vehicle'||!rider.actor||rider.actor.type==='vehicle')throw Error('Select a rider and a separate vehicle in the same scene as the active WasteMaster.');
 if(rider.getFlag(M,F)||mount.getFlag(M,F))throw Error('Dismount existing pair first.');
 if(game.combat?.started&&(!CometRoundService.participant(mount.actor)||!CometRoundService.participant(rider.actor)))throw Error('Both Actors must be in the encounter before pairing.');
 const offset={x:rider.x-mount.x,y:rider.y-mount.y};
 if(Math.hypot(offset.x,offset.y)>Math.max(rider.width,mount.width,1)*rider.parent.grid.size)throw Error('Place the rider adjacent to the vehicle first.');
 const record={role:'rider',other:mount.uuid,offset};
 await rider.setFlag(M,F,record);
 try{await mount.setFlag(M,F,{role:'mount',other:rider.uuid,offset});}catch(error){await rider.unsetFlag(M,F);throw error;}
 // A roster is informational; the actual live scene link is token-scoped.
}
export async function openMountedPairs(){
 if(!activeWM()||!canvas.scene)return ui.notifications.warn('Open the scene as active WasteMaster.');
 const tokens=Array.from(canvas.scene.tokens),opts=(list)=>list.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join('');
 const v=await readForm('Rider and vehicle pairing','<form><p>Place the rider beside the vehicle. Move the vehicle; the rider follows without a second movement allowance. In combat both must be combatants. Record the operator position separately in the vehicle sheet. Dismount before moving independently.</p><label>Rider<select name="rider">'+opts(tokens.filter(t=>t.actor&&t.actor.type!=='vehicle'))+'</select></label><label>Vehicle<select name="mount">'+opts(tokens.filter(t=>t.actor?.type==='vehicle'))+'</select></label><label>Operation<select name="op"><option value="mount">Link separate tokens</option><option value="unmount">Dismount selected rider</option></select></label></form>',['rider','mount','op']);
 if(!v)return;const rider=canvas.scene.tokens.get(v.rider),mount=canvas.scene.tokens.get(v.mount);if(v.op==='unmount'&&rider)return unpair(rider);return linkMountedTokens(rider,mount);
}
export function registerMountedPairs(){
 Hooks.on('preUpdateToken',(token,changes,options,userId)=>{
  if(userId!==game.user.id||options?.cometMountedFollow||!['x','y','elevation','rotation'].some(k=>Object.hasOwn(changes,k)))return;
  const p=token.getFlag(M,F);if(!p)return;
  if(p.role==='rider'){ui.notifications.warn('Move the linked vehicle, or dismount before moving independently.');return false;}
  if(p.role==='mount'&&game.combat?.started&&!CometRoundService.participant(token.actor)){ui.notifications.warn('Add vehicle to the encounter before moving it.');return false;}
 });
 Hooks.on('updateToken',async(token,changes,options,userId)=>{
  if(userId!==game.user.id||!activeWM()||options?.cometMountedFollow||!['x','y','elevation','rotation'].some(k=>Object.hasOwn(changes,k)))return;
  const p=token.getFlag(M,F);if(p?.role!=='mount')return;
  await serialFor('mounted:'+token.uuid,async()=>{
   const rider=await fromUuid(p.other).catch(()=>null);
   if(rider?.getFlag(M,F)?.other!==token.uuid){await token.unsetFlag(M,F);return;}
   await rider.update(pairedPosition(token,p.offset),{cometMountedFollow:true,crichtonisIgnoreMovement:true});
  }).catch(error=>ui.notifications.warn('Rider position needs reconciliation: '+error.message));
 });
 Hooks.on('deleteToken',async(token)=>{if(!activeWM())return;const p=token.getFlag(M,F);if(!p)return;const other=await fromUuid(p.other).catch(()=>null);if(other?.getFlag(M,F)?.other===token.uuid)await other.unsetFlag(M,F);});
}
