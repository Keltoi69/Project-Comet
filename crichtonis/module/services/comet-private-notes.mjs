import {activeWM,setDocumentOwnership,mergeOwnership,validOwnership,serialFor} from './comet-integrity.mjs';
import {actorKey} from './comet-token-instances.mjs';
import {readForm} from './comet-form-service.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??''));
export const privateNoteJournal=j=>j.getFlag?.('crichtonis','cometJournalKind')==='wmActorAnnex';
export async function openPrivateNotes(actor,{open=true}={}){
 if(!activeWM()||!actor)throw Error('Active WasteMaster only.');
 return serialFor('annex:'+actorKey(actor),async()=>{
  const key=actorKey(actor);
  let j=game.journal.find(j=>privateNoteJournal(j)&&j.getFlag('crichtonis','cometActorUuid')===key);
  if(!j)j=await JournalEntry.create({name:actor.name+' — Private WM notes',ownership:{default:0},flags:{crichtonis:{cometJournalKind:'wmActorAnnex',cometActorUuid:key}},pages:[]});
  if(!j)throw Error('Private annex creation failed.');
  await setDocumentOwnership(j,{default:0});
  // Explicit migrate, retain a verified copy before clearing the owner-readable fields.
  const legacy={wastemasterNotes:String(actor.system?.wastemasterNotes??''),tactics:String(actor.system?.tactics??'')};
  if(Object.values(legacy).some(v=>v.trim())){
   const label='Legacy private notes — '+actor.name,content='<h3>WasteMaster notes</h3><p>'+e(legacy.wastemasterNotes)+'</p><h3>Tactics</h3><p>'+e(legacy.tactics)+'</p>';
   let page=Array.from(j.pages).find(p=>p.name===label&&p.text?.content===content);
   if(!page)[page]=await j.createEmbeddedDocuments('JournalEntryPage',[{name:label,type:'text',text:{format:1,content},ownership:{default:-1}}]);
   if(!page)throw Error('Private note transfer failed; original left intact.');
   await actor.update({'system.wastemasterNotes':'','system.tactics':''},{cometAnnexMigration:true});
  }
  if(open)j.sheet.render(true);return j;
 });
}
export async function migratePrivateNotesDialog(){
 if(!activeWM())return;
 const actors=[...new Map([...Array.from(game.actors),...Array.from(game.scenes??[]).flatMap(s=>Array.from(s.tokens??[]).map(t=>t.actor).filter(Boolean))].map(a=>[actorKey(a),a])).values()].filter(a=>a.system?.wastemasterNotes||a.system?.tactics);
 const v=await readForm('Private Actor notes migration','<form><p>Move existing WM notes and tactics to separate restricted journals, before granting player ownership. Original notes are cleared only after saving the new annex. Back up the world first.</p><ul>'+actors.map(a=>'<li>'+e(a.name)+'</li>').join('')+'</ul><label><input name="confirm" type="checkbox"> Backed up and authorize migration</label></form>',['confirm']);
 if(!v?.confirm)return;
 for(const a of actors)await openPrivateNotes(a,{open:false});
 ui.notifications.info('Private notes migrated for '+actors.length+' actors.');
}
export function registerPrivateNotes(){
 Hooks.on('preUpdateActor',(a,change,opts,userId)=>{
  if(userId!==game.user.id||!(a.system?.wastemasterNotes||a.system?.tactics)||!change.ownership&&!Object.keys(change).some(k=>k.startsWith('ownership.')))return;
  const next=mergeOwnership(a.ownership,change);
  if(!next||Object.entries(next).some(([k,v])=>Number(v)>0&&(k==='default'||!game.users.get(k)?.isGM))){ui.notifications.warn('Migrate legacy private notes before exposing this Actor to players.');return false;}
 });

 const privateOwnership=own=>validOwnership(own)&&Object.entries(own).every(([k,v])=>Number(v)<=0||(k!=='default'&&game.users.get(k)?.isGM));
 Hooks.on('preUpdateJournalEntry',(doc,change,opts,userId)=>{
  if(userId!==game.user.id||!privateNoteJournal(doc))return;
  const own=mergeOwnership(doc.ownership,change);
  if(!game.user.isGM||!privateOwnership(own))return false;
 });
 Hooks.on('preUpdateJournalEntryPage',(page,change,opts,userId)=>{
  if(userId!==game.user.id||!privateNoteJournal(page.parent))return;
  const own=mergeOwnership(page.ownership,change);
  if(!game.user.isGM||!privateOwnership(own))return false;
 });
 Hooks.on('preCreateJournalEntryPage',(page,data,opts,userId)=>{
  if(userId===game.user.id&&privateNoteJournal(page.parent)&&(!game.user.isGM||!privateOwnership(page.ownership)))return false;
 });
}
