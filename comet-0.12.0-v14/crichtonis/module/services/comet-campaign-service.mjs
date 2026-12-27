import { showCricDialog, confirmCricDialog } from '../utils/dialog-v14.mjs';
// WM-private journals and separate player-editable notes. Never place private notes into player-visible documents.
export class CometCampaignService {
 static requireGM(){if(!game.user?.isGM)throw Error('WasteMaster only.')}
 static owners(actor,level) {return {default:0,...Object.fromEntries(Array.from(game.users??[]).filter(u=>!u.isGM&&actor.testUserPermission(u,'OWNER')).map(u=>[u.id,level]))}}
 static async linkedJournals(actor) {
  this.requireGM(); if(actor.type!=='character')throw Error('Select a player character.');
  const find=kind=>game.journal.find(j=>j.getFlag('crichtonis','cometActorUuid')===actor.uuid&&j.getFlag('crichtonis','cometJournalKind')===kind);
  const out={};
  for(const [kind,level] of [['advancementHistory',2],['playerNotes',3]]) {
   let j=find(kind);const ownership=this.owners(actor,level);
   if(!j)j=await JournalEntry.create({name:actor.name+' — '+(kind==='advancementHistory'?'Advancement History':'Player Notes'),ownership,flags:{crichtonis:{cometActorUuid:actor.uuid,cometJournalKind:kind}},pages:[]});
   else await j.update({ownership});
   out[kind]=j;
  }
  await actor.setFlag('crichtonis','cometJournals',Object.fromEntries(Object.entries(out).map(([k,j])=>[k,j.uuid])));
  return out;
 }
 static async logAdvancement(actor,description) {
  this.requireGM();if(!String(description).trim())throw Error('Record an actual WM-approved advancement.');
  const {advancementHistory}=await this.linkedJournals(actor);
  await advancementHistory.createEmbeddedDocuments('JournalEntryPage',[{name:new Date().toISOString().slice(0,10)+' — Advancement',type:'text',text:{format:1,content:'<p>'+foundry.utils.escapeHTML(description)+'</p>'}}]);return advancementHistory;
 }
 static async openJournals() {
  this.requireGM();const actor=canvas.tokens.controlled[0]?.actor;if(!actor)return ui.notifications.warn('Select a character.');
  const out=await this.linkedJournals(actor);out.advancementHistory.sheet.render(true);out.playerNotes.sheet.render(true);
 }
 static async campaignJournal() {
  this.requireGM();let j=game.journal.find(j=>j.getFlag('crichtonis','cometJournalKind')==='wmCampaign');
  if(!j)j=await JournalEntry.create({name:'Crichtonis — WasteMaster Campaign',ownership:{default:0},flags:{crichtonis:{cometJournalKind:'wmCampaign'}},pages:[{name:'Encounter preparation (draft)',type:'text',text:{format:1,content:'<p>Want:</p><p>Obstacle:</p><p>Pressure:</p><p>Witness:</p><p>Escape:</p><p>Consequence:</p><p>Role, morale and loot:</p>'}},{name:'Campaign clocks and Heat',type:'text',text:{format:1,content:'<p>Record confirmed discrete segments, event, consequence and history; Heat 0–5. No automatic advancement.</p>'}},{name:'Session wrap-up',type:'text',text:{format:1,content:'<p>Unresolved clocks:</p><p>Rewards:</p><p>Consequences:</p><p>Next hook:</p>'}}]});
  return j;
 }
 static async openCampaign(){const j=await this.campaignJournal();j.sheet.render(true);}
}

// D187 and D188: campaign bookkeeping only; no implied narrative or economic effects.
export function changeTracker(previous,{kind,key,max,value,reason,undo=false}){
 if(!['clock','heat'].includes(kind)||!key.trim()||!reason.trim())throw Error('Provide a name and explicit reason.');
 if(kind==='heat')max=5;
 if(!Number.isInteger(max)||max<1||!Number.isInteger(value)||value<0||value>max)throw Error('Invalid confirmed segments or Heat value.');
 const id=kind+':'+key, old=previous[id], history=[...(old?.history??[])];
 if(undo){if(!history.length)throw Error('No prior change to undo.');const last=history[history.length-1];value=last.before;max=last.beforeMax;}
 history.push({before:old?.value??0,beforeMax:old?.max??max,after:value,afterMax:max,reason,undo});
 return {...previous,[id]:{kind,key,max,value,history}};
}
export async function trackerDialog(){
 CometCampaignService.requireGM();const j=await CometCampaignService.campaignJournal(),state=j.getFlag('crichtonis','cometTrackers')??{};
 const e=foundry.utils.escapeHTML, html='<form><p>Explicit WM bookkeeping only; no automatic clock, price or faction effect.</p><ul>'+Object.values(state).map(t=>'<li>'+e(t.key)+': '+t.value+'/'+t.max+'</li>').join('')+'</ul><label>Type<select name="kind"><option value="clock">Campaign clock</option><option value="heat">Settlement Heat</option></select></label><label>Name<input name="key"></label><label>Segments (Heat fixed at 5)<input name="max" type="number" value="4" min="1"></label><label>Confirmed new value<input name="value" type="number" value="0" min="0"></label><label>Event / consequence / reason<textarea name="reason"></textarea></label><label><input type="checkbox" name="undo"> Restore previous recorded value</label></form>';
 const values=await readCometForm('Campaign clock / settlement Heat',html,['kind','key','max','value','reason','undo']);if(!values)return;
 values.max=Number(values.max);values.value=Number(values.value);
 const next=changeTracker(state,values),t=next[values.kind+':'+values.key];if(!await confirmCricDialog({title:'Confirm bookkeeping',content:'<p>'+e(t.key)+': '+t.value+'/'+t.max+'</p><p>'+e(values.reason)+'</p>'}))return;
 await j.setFlag('crichtonis','cometTrackers',next);
 // Keep the record readable in the private journal as well as persistent flags.
 await j.createEmbeddedDocuments('JournalEntryPage',[{name:t.key+' — '+t.value+'/'+t.max,type:'text',text:{format:1,content:'<p>'+e(values.reason)+'</p>'}}]);
}
async function readCometForm(title,content,fields){
 return new Promise(resolve=>showCricDialog({title,content,buttons:{ok:{label:'Preview',callback:h=>{const form=(h[0]??h).querySelector('form');resolve(Object.fromEntries(fields.map(k=>[k,form.elements[k].type==='checkbox'?form.elements[k].checked:form.elements[k].value]))) }},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
}
export async function advancementDialog(){
 CometCampaignService.requireGM();const actor=canvas.tokens.controlled[0]?.actor;if(actor?.type!=='character')return ui.notifications.warn('Select a player character.');
 const v=await readCometForm('Record approved advancement','<form><p>Apply only the approved advancement manually, then record what changed. This log grants no stat, item or rank.</p><label>Actual change and source<textarea name="description"></textarea></label></form>',['description']);if(!v||!v.description.trim())return;
 if(await confirmCricDialog({title:'Confirm advancement history entry',content:'<p>'+foundry.utils.escapeHTML(v.description)+'</p>'}))await CometCampaignService.logAdvancement(actor,v.description);
}
export async function revealHandoutDialog(){
 CometCampaignService.requireGM();const e=foundry.utils.escapeHTML;
 const v=await readCometForm('Reveal selected handout','<form><p>Enter the UUID of a source-verified player handout journal. A separate copy contains only its approved player pages; no WM metadata or notes.</p><label>Journal UUID<input name="uuid"></label><label>Recipient<select name="recipient"><option value="party">Entire party</option>'+Array.from(game.users).filter(u=>!u.isGM).map(u=>'<option value="'+u.id+'">'+e(u.name)+'</option>').join('')+'</select></label></form>',['uuid','recipient']);if(!v)return;
 const src=await fromUuid(v.uuid).catch(()=>null);if(src?.documentName!=='JournalEntry'||!src.getFlag('crichtonis','cometPlayerHandout'))return ui.notifications.warn('Only source-marked player handouts are eligible.');
 const users=Array.from(game.users).filter(u=>!u.isGM&&(v.recipient==='party'||u.id===v.recipient));
 if(!users.length)return ui.notifications.warn('No selected players.');
 if(!await confirmCricDialog({title:'Confirm reveal',content:'<h3>'+e(src.name)+'</h3><p>'+users.map(u=>e(u.name)).join(', ')+'</p>'+Array.from(src.pages).map(p=>p.text?.content??'').join('')}))return;
 const copy=await JournalEntry.create({name:src.name,ownership:{default:0,...Object.fromEntries(users.map(u=>[u.id,2]))},pages:Array.from(src.pages).map(p=>({name:p.name,type:'text',text:{format:1,content:p.text?.content??''}})),flags:{crichtonis:{cometRevealedSource:src.uuid}}});
 const j=await CometCampaignService.campaignJournal();await j.createEmbeddedDocuments('JournalEntryPage',[{name:'Handout reveal — '+src.name,type:'text',text:{format:1,content:'<p>'+e(src.uuid)+' → '+e(copy.uuid)+'; '+users.map(u=>e(u.name)).join(', ')+'</p>'}}]);
}
