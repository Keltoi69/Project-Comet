// Exact source identity; no name-based reuse or automatic NPC approval.
import {npcProfileIssue} from './comet-npc-profile.mjs';
const sourceOf=a=>a?.flags?.crichtonis?.cometAdventureSource??a?._stats?.compendiumSource??a?._stats?.duplicateSource??'';
export function sourceActorMatches(uuid,actors){
 const legacy=uuid.replace('.Actor.','.');
 return Array.from(actors??[]).filter(a=>a?.type==='npc'&&!a.pack&&(sourceOf(a)===uuid||sourceOf(a)===legacy));
}
export function localCastRows(refs,documents,worldActors){
 const docs=new Map(Array.from(documents??[]).filter(Boolean).map(d=>[d.uuid,d]));
 return [...new Set(refs)].map(uuid=>{
  const source=docs.get(uuid),matches=sourceActorMatches(uuid,worldActors);
  if(!source||source.documentName!=='Actor'||source.type!=='npc')return {uuid,name:uuid,status:'unavailable',source:null,matches,issue:'Source Actor unavailable; enable the matching module.'};
  if(matches.length>1)return {uuid,name:source.name,status:'duplicate',source,matches,issue:'Multiple imported copies; select the intended world NPC manually.'};
  const actor=matches[0],issue=npcProfileIssue(actor??source);
  return {uuid,name:source.name,status:actor?(issue?'review':'ready'):'missing',source,matches,actor,issue};
 });
}
