import {activeWM,serialFor} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
import {ARTWORK_PACKS,actorArtworkSource,artworkSourceRecord,planActorArtwork,planLinkedTokenArtwork,sameArtworkProposal} from './comet-actor-artwork-contract.mjs';
const esc=x=>foundry.utils.escapeHTML(String(x??''));
function requireWM(){if(!activeWM())throw Error('Active WasteMaster only.');}
export async function collectActorArtworkSources(){
 const map=new Map();
 for(const id of ARTWORK_PACKS){
  const pack=game.packs.get(id);if(!pack||pack.documentName!=='Actor')continue;
  for(const doc of await pack.getDocuments()){
   const row=artworkSourceRecord(doc);if(row)map.set(row.source,row);
  }
 }
 return map;
}
// Preview and apply helpers are shared with native fixtures. No writes occur in preview.
export function actorArtworkPreview(actors,scenes,sources,options={}){
 const art=[],tokens=[];
 for(const actor of actors){
  const target=sources.get(actorArtworkSource(actor));if(!target)continue;
  const plan=planActorArtwork(actor,target,options);if(plan)art.push({name:actor.name,plan});
  if(options.linkedTokens)for(const scene of scenes)for(const token of scene.tokens??[]){
   const change=planLinkedTokenArtwork(token,actor,target,options);if(change)tokens.push({name:token.name,sceneName:scene.name,sceneId:scene.id,plan:change});
  }
 }
 return {art,tokens};
}
export async function applyActorArtworkPreview(preview,sources,options={}){
 requireWM();
 return serialFor('actor-artwork:update',async()=>{
  const result={actors:0,tokens:0,skipped:0,errors:[]};
  for(const item of preview.art){
   requireWM();
   const actor=game.actors.get(item.plan.actorId),target=sources.get(item.plan.source);
   const fresh=planActorArtwork(actor,target,options);
   if(!sameArtworkProposal(fresh,item.plan)){result.skipped++;continue;}
   try{await actor.update(fresh.patch);result.actors++;}catch(err){result.errors.push(item.name+': '+err.message);}
  }
  for(const item of preview.tokens){
   requireWM();
   const actor=game.actors.get(item.plan.actorId),scene=game.scenes.get(item.sceneId),token=scene?.tokens.get(item.plan.tokenId),target=sources.get(item.plan.source);
   const fresh=planLinkedTokenArtwork(token,actor,target,options);
   if(!sameArtworkProposal(fresh,item.plan)){result.skipped++;continue;}
   try{await scene.updateEmbeddedDocuments('Token',[fresh.patch]);result.tokens++;}catch(err){result.errors.push(item.sceneName+' / '+item.name+': '+err.message);}
  }
  return result;
 });
}
export async function openActorArtwork(){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 const selected=await readForm('NPC and companion artwork','<form><p>Match imported Actors to exact installed compendium source IDs. Only blank or known generic portraits and token textures are eligible. Existing custom art, unlinked token instances and character sheets are excluded.</p><label><input type="checkbox" name="allowEarlier"> Also offer replacements for earlier generated playtest art</label><label><input type="checkbox" name="linkedTokens"> Include existing linked scene tokens with eligible textures</label></form>',['allowEarlier','linkedTokens'],'Preview');
 if(!selected)return;
 requireWM();const sources=await collectActorArtworkSources(),preview=actorArtworkPreview(Array.from(game.actors??[]),Array.from(game.scenes??[]),sources,selected);
 if(!preview.art.length&&!preview.tokens.length)return ui.notifications.info('No eligible exact-source artwork updates found. Custom art and unlinked actors were not changed.');
 const lines=[...preview.art.map(({name,plan})=>'<li>'+esc(name)+' — '+esc(Object.keys(plan.patch).map(k=>k==='img'?'portrait':'prototype token').join(', '))+'</li>'),...preview.tokens.map(({name,sceneName})=>'<li>'+esc(sceneName)+' / '+esc(name)+' — placed linked token</li>')];
 if(!await confirmCricDialog({title:'Apply reviewed artwork updates?',content:'<p>'+preview.art.length+' Actors and '+preview.tokens.length+' placed linked tokens are eligible. Only listed image fields change; stale matches will be skipped. No statistics, items, ownership or other scene fields are changed. Back up your world before bulk changes.</p><ul style="max-height:50vh;overflow:auto">'+lines.join('')+'</ul>'}))return;
 const result=await applyActorArtworkPreview(preview,sources,selected);
 if(result.errors.length)console.warn('Crichtonis | actor artwork partial errors',result.errors);
 (result.errors.length?ui.notifications.warn:ui.notifications.info).call(ui.notifications,`Artwork: ${result.actors} Actors, ${result.tokens} linked tokens updated; ${result.skipped} changed since preview; ${result.errors.length} errors.`);
 return result;
}
