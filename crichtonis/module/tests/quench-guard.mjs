// Private development build: observational diagnostics, no arming/world-name/
// empty-world or single-client execution gate. Dependency errors remain distinct.
export const collections=['actors','items','journal','combats','scenes','tables','macros','playlists','cards','folders'];
export const QUENCH_CONFIRMATION=''; // legacy console compatibility only
export class QuenchBlockedError extends Error {
 constructor(message,code='DEPENDENCY'){super(message);this.name='QuenchBlockedError';this.code=code;}
}
export function requireQuenchDependency(condition,message){if(!condition)throw new QuenchBlockedError(message,'DEPENDENCY');}
export function worldDocuments(){
 const g=globalThis.game;
 return collections.flatMap(collection=>Array.from(g?.[collection]?.values?.()??[],d=>({
  collection,id:d.id??null,uuid:d.uuid??null,name:d.name??null,
  fixture:d.getFlag?.('crichtonis','cometQuenchFixture')??null,
  linkedActor:d.getFlag?.('crichtonis','cometActorUuid')??d.getFlag?.('crichtonis','ownerActorUuid')??null
 })));
}
const key=d=>d.collection+':'+(d.id??d.uuid);
export function documentDelta(before,after=worldDocuments()){
 const a=new Set(before.map(key)),b=new Set(after.map(key));
 return {added:after.filter(d=>!a.has(key(d))),removed:before.filter(d=>!b.has(key(d)))};
}
export function quenchStatus(){
 const g=globalThis.game,world=g?.world?.id??null,user=g?.user?.id??null;
 const otherClients=Array.from(g?.users??[]).filter(u=>u.active&&u.id!==user).map(u=>({id:u.id,name:u.name??u.id}));
 const occupied=collections.filter(k=>g?.[k]?.size).map(k=>({collection:k,count:g[k].size}));
 const blockers=g?.ready?[]:['Foundry is not ready; wait for world initialization.'];
 return {world,user,armed:null,requiresArming:false,otherClients,occupied,documents:g?.user?.isGM?worldDocuments():[],messages:g?.messages?.size??0,blockers,canArm:true,canRun:!blockers.length,armBlockers:[],runBlockers:blockers};
}
// Older macros may still call these; they do not authorize or prevent execution.
export function armQuench(){return {armed:null,requiresArming:false};}
export function disarmQuench(){return {armed:null,requiresArming:false};}
export function assertQuenchArmed(){}
export function assertFreshRun(){}
export function assertCaseSafe(){}
export function assertCaseClean(before){
 const delta=documentDelta(before);
 if(delta.added.length||delta.removed.length){
  const error=Error('World document change across case: '+delta.added.length+' added, '+delta.removed.length+' removed. Inspect report; unrelated concurrent changes may also appear.');
  error.records=[...delta.added.map(d=>({...d,change:'added'})),...delta.removed.map(d=>({...d,change:'removed'}))];
  throw error;
 }
}
