import {dueClock} from './comet-calendar-contract.mjs';
import {setDocumentOwnership,activeWM,serialFor} from './comet-integrity.mjs';
import {formValues} from './comet-form-service.mjs';
import { showCricDialog, confirmCricDialog } from '../utils/dialog-v14.mjs';
// WM-private journals and separate player-editable notes. Never place private notes into player-visible documents.
export class CometCampaignService {
 static requireGM(){if(!game.user?.isGM)throw Error('WasteMaster only.')}
 static owners(actor,level) {return {default:0,...Object.fromEntries(Array.from(game.users??[]).filter(u=>!u.isGM&&actor.testUserPermission(u,'OWNER')).map(u=>[u.id,level]))}}
 static async linkedJournals(actor) {
  if(!activeWM())throw Error('Active WasteMaster only.'); if(actor.type!=='character')throw Error('Select a player character.');
  return serialFor('linked-journals:'+actor.uuid,async()=>{
  const find=kind=>game.journal.find(j=>j.getFlag('crichtonis','cometActorUuid')===actor.uuid&&j.getFlag('crichtonis','cometJournalKind')===kind);
  const out={};
  for(const [kind,level] of [['advancementHistory',2],['playerNotes',3]]) {
   let j=find(kind);const ownership=this.owners(actor,level);
   if(!j)j=await JournalEntry.create({name:actor.name+' — '+(kind==='advancementHistory'?'Advancement History':'Player Notes'),ownership,flags:{crichtonis:{cometActorUuid:actor.uuid,cometJournalKind:kind}},pages:[]});
   if(!j)throw Error('Linked journal creation failed: '+kind);
   await setDocumentOwnership(j,ownership);
   out[kind]=j;
  }
  await actor.setFlag('crichtonis','cometJournals',Object.fromEntries(Object.entries(out).map(([k,j])=>[k,j.uuid])));
  return out;
  });
 }
 static async logAdvancement(actor,description) {
  this.requireGM();if(!String(description).trim())throw Error('Record an actual WM-approved advancement.');
  const {advancementHistory}=await this.linkedJournals(actor);
  await advancementHistory.createEmbeddedDocuments('JournalEntryPage',[{name:new Date().toISOString().slice(0,10)+' — Advancement',type:'text',text:{format:1,content:'<p>'+foundry.utils.escapeHTML(description)+'</p>'}}]);return advancementHistory;
 }
 static async openJournals() {
  this.requireGM();let actor=globalThis.canvas?.tokens?.controlled?.map(t=>t.actor).find(a=>a?.type==='character');
  if(!actor){
   const chars=Array.from(game.actors??[]).filter(a=>a.type==='character').sort((a,b)=>a.name.localeCompare(b.name));if(!chars.length)return ui.notifications.info('Create a character before opening their linked journals.');
   const e=foundry.utils.escapeHTML;
   const choice=await readCometForm('Character history and notes','<form><label>Character<select name="actor">'+chars.map(a=>'<option value="'+e(a.id)+'">'+e(a.name)+'</option>').join('')+'</select></label></form>',['actor']);
   if(!choice)return;actor=chars.find(a=>a.id===choice.actor);if(!actor)return ui.notifications.warn('Selected character is no longer available.');
  }
  const out=await this.linkedJournals(actor);out.advancementHistory.sheet.render({force:true});out.playerNotes.sheet.render({force:true});
 }
 static async campaignJournal() {
  this.requireGM();let j=game.journal.find(j=>j.getFlag('crichtonis','cometJournalKind')==='wmCampaign');
  if(!j)j=await JournalEntry.create({name:'Crichtonis — WasteMaster Campaign',ownership:{default:0},flags:{crichtonis:{cometJournalKind:'wmCampaign'}},pages:[{name:'Encounter preparation (draft)',type:'text',text:{format:1,content:'<p>Want:</p><p>Obstacle:</p><p>Pressure:</p><p>Witness:</p><p>Escape:</p><p>Consequence:</p><p>Role, morale and loot:</p>'}},{name:'Campaign clocks and Heat',type:'text',text:{format:1,content:'<p>Record confirmed discrete segments, event, consequence and history; Heat 0–5. No automatic advancement.</p>'}},{name:'Session wrap-up',type:'text',text:{format:1,content:'<p>Unresolved clocks:</p><p>Rewards:</p><p>Consequences:</p><p>Next hook:</p>'}}]});
  return j;
 }
 static async openCampaign(){const j=await this.campaignJournal();j.sheet.render({force:true});}
}

// D187 and D188: campaign bookkeeping only; no implied narrative or economic effects.
export function changeTracker(previous,{kind,key,max,value,reason,undo=false}){
 if(!['clock','heat'].includes(kind)||!key.trim()||!reason.trim())throw Error('Provide a name and explicit reason.');
 if(kind==='heat')max=5;
 if(!Number.isInteger(max)||max<1||!Number.isInteger(value)||value<0||value>max)throw Error('Invalid confirmed segments or Heat value.');
 const id=kind+':'+key, old=previous[id], history=[...(old?.history??[])];
 if(undo){if(!history.length)throw Error('No prior change to undo.');const last=history[history.length-1];value=last.before;max=last.beforeMax;}
 history.push({before:old?.value??0,beforeMax:old?.max??max,after:value,afterMax:max,reason,undo});
 return {...previous,[id]:{...old,kind,key,max,value,history}};
}
export async function trackerDialog(){
 CometCampaignService.requireGM();const j=await CometCampaignService.campaignJournal(),state=j.getFlag('crichtonis','cometTrackers')??{};
 const e=foundry.utils.escapeHTML, html='<form><p>Explicit WM bookkeeping only; no automatic clock, price or faction effect.</p><ul>'+Object.values(state).map(t=>'<li>'+e(t.displayName??t.key)+': '+t.value+'/'+t.max+(dueClock(t,game.time.worldTime)?' (due for review)':'')+'</li>').join('')+'</ul><label>Type<select name="kind"><option value="clock">Campaign clock</option><option value="heat">Settlement Heat</option></select></label><label>Name<input name="key"></label><label>Segments (Heat fixed at 5)<input name="max" type="number" value="4" min="1"></label><label>Confirmed new value<input name="value" type="number" value="0" min="0"></label><label>Event / consequence / reason<textarea name="reason"></textarea></label><label>Due in elapsed hours (optional; blank preserves existing reminder)<input name="dueHours" type="number" min="1" step="1"></label><label><input type="checkbox" name="clearDue"> Clear due reminder</label><label><input type="checkbox" name="undo"> Restore previous recorded value</label></form>';
 const values=await readCometForm('Campaign clock / settlement Heat',html,['kind','key','max','value','reason','undo','dueHours','clearDue']);if(!values)return;
 values.max=Number(values.max);values.value=Number(values.value);
 const next=changeTracker(state,values),t=next[values.kind+':'+values.key];
 if(values.clearDue)t.dueWorld=null;else if(values.dueHours!==''){const hours=Number(values.dueHours);if(!Number.isSafeInteger(hours)||hours<1||hours>366*25)throw Error('Invalid reminder hours.');t.dueWorld=game.time.worldTime+hours*3600;}
if(!await confirmCricDialog({title:'Confirm bookkeeping',content:'<p>'+e(t.displayName??t.key)+': '+t.value+'/'+t.max+'</p><p>'+e(values.reason)+'</p>'}))return;
 if(!activeWM())throw Error('Active WasteMaster required.');
 await serialFor('campaign-trackers',async()=>{
 const current=j.getFlag('crichtonis','cometTrackers')??{};if(JSON.stringify(current)!==JSON.stringify(state))throw Error('Trackers changed; reopen and review.');
 t.history.at(-1).worldTime=game.time.worldTime;
 await j.setFlag('crichtonis','cometTrackers',next);});
 // Keep the record readable in the private journal as well as persistent flags.
 await j.createEmbeddedDocuments('JournalEntryPage',[{name:t.key+' — '+t.value+'/'+t.max,type:'text',text:{format:1,content:'<p>'+e(values.reason)+'</p>'}}]);
}
async function readCometForm(title,content,fields){
 return new Promise(resolve=>showCricDialog({title,content,buttons:{ok:{label:'Preview',callback:h=>{const form=(h[0]??h).querySelector('form');resolve(formValues(form,fields)) }},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
}
export async function advancementDialog(){
 CometCampaignService.requireGM();const actor=canvas.tokens.controlled[0]?.actor;if(actor?.type!=='character')return ui.notifications.warn('Select a player character.');
 const v=await readCometForm('Record approved advancement','<form><p>Apply only the approved advancement manually, then record what changed. This log grants no stat, item or rank.</p><label>Actual change and source<textarea name="description"></textarea></label></form>',['description']);if(!v||!v.description.trim())return;
 if(await confirmCricDialog({title:'Confirm advancement history entry',content:'<p>'+foundry.utils.escapeHTML(v.description)+'</p>'}))await CometCampaignService.logAdvancement(actor,v.description);
}
export async function revealHandoutDialog(sourceUuid=""){
 CometCampaignService.requireGM();const e=foundry.utils.escapeHTML;
 const campaign=await CometCampaignService.campaignJournal(),parties=Object.values(campaign.getFlag('crichtonis','cometParties')??{}).filter(p=>p.state==='ready');
 const v=await readCometForm('Reveal selected handout','<form><p>Choose an actual party roster or individual player. Only approved player pages will be copied.</p><label>Journal UUID<input name="uuid" value="'+e(sourceUuid)+'"></label><label>Recipient<select name="recipient">'+parties.map(p=>'<option value="party:'+e(p.id)+'">'+e(p.name)+' (party)</option>').join('')+Array.from(game.users).filter(u=>!u.isGM).map(u=>'<option value="'+e(u.id)+'">'+e(u.name)+'</option>').join('')+'</select></label></form>',['uuid','recipient']);if(!v)return;
 const src=await fromUuid(v.uuid).catch(()=>null);if(src?.documentName!=='JournalEntry'||!src.getFlag('crichtonis','cometPlayerHandout'))return ui.notifications.warn('Only source-marked player handouts are eligible.');
 const party=parties.find(p=>'party:'+p.id===v.recipient),roster=party?.members.map(id=>game.actors.get(id)).filter(Boolean)??[];
 const users=Array.from(game.users).filter(u=>!u.isGM&&(party?roster.some(a=>a.testUserPermission(u,'OWNER')):u.id===v.recipient));
 if(!users.length)return ui.notifications.warn('No selected players.');
 const pages=Array.from(src.pages).filter(p=>['text','image'].includes(p.type));
 const choose=await readCometForm('Choose exact player-facing page','<form><p>Preview the single page before confirming. Only this page will be copied.</p><select name="page">'+pages.map(p=>'<option value="'+e(p.id)+'">'+e(p.name)+'</option>').join('')+'</select></form>',['page']);
 const page=pages.find(p=>p.id===choose?.page);if(!page)return;
 const key=src.uuid+':'+page.id+':'+users.map(u=>u.id).sort().join(',');
 const prior=game.journal.find(j=>j.getFlag('crichtonis','cometRevealKey')===key);if(prior&&!prior.getFlag('crichtonis','cometRevealRevoked'))return ui.notifications.info('This exact handout page has already been revealed to those recipients.');
 if(!await confirmCricDialog({title:'Confirm reveal',content:'<h3>'+e(page.name)+'</h3><p>'+users.map(u=>e(u.name)).join(', ')+'</p>'+(page.text?.content??'')}))return;
 if(prior){await setDocumentOwnership(prior,{default:0,...Object.fromEntries(users.map(u=>[u.id,2]))});await prior.unsetFlag('crichtonis','cometRevealRevoked');return ui.notifications.info('Access to the original revealed copy restored.');}
 const copy=await JournalEntry.create({name:src.name+' — '+page.name,ownership:{default:0,...Object.fromEntries(users.map(u=>[u.id,2]))},pages:[page.type==='image'?{name:page.name,type:'image',src:page.src,image:{caption:page.image?.caption??''}}:{name:page.name,type:'text',text:{format:1,content:page.text?.content??''}}],flags:{crichtonis:{cometRevealedSource:src.uuid,cometRevealKey:key,cometRevealParty:party?.id??'',cometRevealRecipients:users.map(u=>u.id)}}});
 const j=await CometCampaignService.campaignJournal();await j.createEmbeddedDocuments('JournalEntryPage',[{name:'Handout reveal — '+src.name,type:'text',text:{format:1,content:'<p>'+e(src.uuid)+' → '+e(copy.uuid)+'; '+users.map(u=>e(u.name)).join(', ')+'</p>'}}]);
}

export async function revokeHandoutDialog(){
 CometCampaignService.requireGM();const rows=Array.from(game.journal).filter(j=>j.getFlag('crichtonis','cometRevealKey'));
 const v=await readCometForm('Revoke handout access','<form><p>Remove current player document access. Previously viewed information cannot be unlearned.</p><label>Handout<select name="id">'+rows.map(j=>'<option value="'+j.id+'">'+foundry.utils.escapeHTML(j.name)+'</option>').join('')+'</select></label><label><input name="confirm" type="checkbox"> Revoke all current recipients</label></form>',['id','confirm']);
 if(v?.confirm){const j=rows.find(x=>x.id===v.id);if(j){await setDocumentOwnership(j,{default:0});await j.setFlag('crichtonis','cometRevealRevoked',{by:game.user.id,at:Date.now()});}}
}
