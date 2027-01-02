// All native and legacy smoke cases require explicit local arming in a fresh disposable world.
let armed=null;
export const collections=['actors','items','journal','combats','scenes','tables','macros','playlists','cards','folders'];
export const QUENCH_CONFIRMATION='ARM DISPOSABLE QUENCH';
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
 const armBlockers=[];
 if(!g?.ready)armBlockers.push('Foundry is not ready.');
 if(!g?.user?.isGM||g.users?.activeGM&&g.users.activeGM.id!==user)armBlockers.push('Active WasteMaster only.');
 if(!/^comet-quench(?:-|$)/i.test(world??''))armBlockers.push('Use a separate disposable world whose ID starts with comet-quench.');
 if(occupied.length)armBlockers.push('World is not empty; use a fresh disposable test world. No existing documents will be deleted.');
 if(otherClients.length)armBlockers.push('Disconnect all other active clients; inactive permission-test users are allowed.');
 if(armed&&(armed.world!==world||armed.user!==user||armBlockers.length))armed=null;
 const runBlockers=[...armBlockers,...(!armed?['Explicitly arm this disposable world first.']:[])];
 return {world,user,armed:armed?{...armed}:null,requiresArming:true,otherClients,occupied,documents:g?.user?.isGM?worldDocuments():[],messages:g?.messages?.size??0,blockers:runBlockers,canArm:!armBlockers.length,canRun:!runBlockers.length,armBlockers,runBlockers};
}
export function armQuench(confirmation){
 const s=quenchStatus();
 if(confirmation!==QUENCH_CONFIRMATION||!s.canArm)throw new QuenchBlockedError(['Enter the exact arming phrase.',...s.armBlockers].join(' '),'SAFETY');
 armed={world:s.world,user:s.user,at:Date.now()};return quenchStatus();
}
export function disarmQuench(){armed=null;return quenchStatus();}
export function assertQuenchArmed(){
 const s=quenchStatus();if(!s.canRun)throw new QuenchBlockedError(s.runBlockers.join(' '),'SAFETY');
}
export function assertFreshRun(){assertQuenchArmed();}
export function assertCaseSafe(){assertQuenchArmed();}
export function assertCaseClean(before){
 const delta=documentDelta(before);
 if(delta.added.length||delta.removed.length){
  const error=Error('World document change across case: '+delta.added.length+' added, '+delta.removed.length+' removed. Inspect report; unrelated concurrent changes may also appear.');
  error.records=[...delta.added.map(d=>({...d,change:'added'})),...delta.removed.map(d=>({...d,change:'removed'}))];
  throw error;
 }
}
