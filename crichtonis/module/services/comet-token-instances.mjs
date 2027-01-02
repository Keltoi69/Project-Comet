// Foundry V14 ActorDelta: independently persisted scene-token actor state.
// New NPCs are unlinked. PC and controlled assets retain intentional linkage.
export const actorKey=a=>a?.isToken&&a?.token?.uuid?a.token.uuid:a?.uuid??a?.id??'';
export const sameActor=(a,b)=>!!actorKey(a)&&actorKey(a)===actorKey(b);
export function actorFromDocument(d){return d?.documentName==='Token'?d.actor:d?.documentName==='Actor'?d:null}
export async function resolveActor(uuid){if(!uuid)return null;return actorFromDocument(await fromUuid(uuid).catch(()=>null))}
const transient=['mainAction','roundMovement','cometRoundRequests','lastDodgeRound','coverState','cometMawHeld','cometMawRestrained','multilimbRound','creatureUses','psychicExhaustion','psychicLastEnd','cometTemporalMovement','cometDisruptedFunction','cometBeaconTags','tacticalAllowance','cometLootPublished','cometTradePublished'];
export function snapshotDelta(actor){
 const src=actor.toObject(),flags=structuredClone(src.flags??{});flags.crichtonis??={};
 for(const k of transient)delete flags.crichtonis[k];
 return {name:src.name,img:src.img,type:src.type,system:structuredClone(src.system??{}),items:structuredClone(src.items??[]),effects:structuredClone(src.effects??[]),flags,ownership:structuredClone(src.ownership??{default:0})};
}
export function instanceSource(actor,instanceId){
 if(!(actor?.type==='npc'||actor?.type==='vehicle'&&actor.getFlag?.('crichtonis','cometMountedPair')?.role==='vehicle')||actor.getFlag?.('crichtonis','cometKeepLinked')===true||!!actor.getFlag?.('crichtonis','cometContainerBacking')||!!actor.getFlag?.('crichtonis','cometPartyBacking'))return null;
 return {actorLink:false,delta:{_id:instanceId,...snapshotDelta(actor)},'flags.crichtonis.cometInstance':{id:instanceId,prototypeUuid:actor.uuid,created:Date.now()},'flags.crichtonis.cometLoot':null,'flags.crichtonis.cometVendorBoard':null};
}
export function registerTokenInstances(){
 Hooks.on('preCreateToken',(token,data,options,userId)=>{
  if(userId!==game.user?.id)return;
  const base=game.actors.get(data.actorId??token.actorId);if(base?.getFlag?.('crichtonis','cometContainerBacking')||base?.getFlag?.('crichtonis','cometPartyBacking')){ui.notifications.warn('Private storage cannot be placed as a scene Actor.');return false;}
  const patch=instanceSource(base,foundry.utils.randomID());if(!patch)return;
  try { token.updateSource(patch); } catch (error) { console.error("Crichtonis | Independent token snapshot failed",error);ui.notifications.error("NPC token could not be made independent; placement cancelled.");return false; }
 });
}
// Explicit WM repair only, never convert an existing shared wounded/looted token automatically.
export async function inspectInstances(){
 if(!game.user?.isGM)return;
 const {readForm}=await import('./comet-equipment-service.mjs');
 const esc=s=>foundry.utils.escapeHTML(String(s??''));
 const rows=Array.from(canvas?.scene?.tokens??[]).filter(t=>t.actor?.type==='npc');
 const v=await readForm('Independent NPC instances','<form><p>Every new NPC drop receives its own unlinked ActorDelta snapshot. Existing linked tokens are left intact; replace from the original template only after reconciling injuries and inventory. A WM can explicitly retain a shared recurring actor by setting its cometKeepLinked flag via the control below.</p><ul>'+rows.map(t=>'<li>'+esc(t.name)+' — '+(t.actorLink?'linked/shared':'unlinked/independent')+' · '+esc(t.uuid)+'</li>').join('')+'</ul><label>Selected base NPC<select name="base"><option value="">None</option>'+Array.from(game.actors).filter(a=>a.type==='npc'&&!a.getFlag('crichtonis','cometContainerBacking')&&!a.getFlag('crichtonis','cometPartyBacking')).map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select></label><label>Future drops<select name="mode"><option value="unlinked">Independent (default)</option><option value="linked">Intentionally shared recurring Actor</option></select></label></form>',['base','mode']);
 if(v?.base){const a=game.actors.get(v.base);if(a?.type==='npc')await a.setFlag('crichtonis','cometKeepLinked',v.mode==='linked');await a.update({'prototypeToken.actorLink':v.mode==='linked'});}
}
