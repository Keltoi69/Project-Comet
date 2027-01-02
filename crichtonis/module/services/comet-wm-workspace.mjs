import { CometCampaignService } from './comet-campaign-service.mjs';
import {readForm} from './comet-form-service.mjs';
import { confirmCricDialog } from '../utils/dialog-v14.mjs';
const e=s=>foundry.utils.escapeHTML(String(s??''));
async function append(j,kind,record){
 const current=j.getFlag('crichtonis',kind)??[];
 await j.setFlag('crichtonis',kind,[...current,record]);
 await j.createEmbeddedDocuments('JournalEntryPage',[{name:record.title,type:'text',text:{format:1,content:'<dl>'+Object.entries(record).filter(([k])=>k!=='title').map(([k,v])=>'<dt>'+e(k)+'</dt><dd>'+e(typeof v==='object'?JSON.stringify(v):v)+'</dd>').join('')+'</dl>'}}]);
}
export async function openEncounterPrep(){
 CometCampaignService.requireGM();const journal=await CometCampaignService.campaignJournal();
 const opts=Array.from(game.actors??[]).map(a=>'<option value="'+e(a.uuid)+'">'+e(a.name)+'</option>').join('');
 const v=await readForm('Encounter preparation','<form><label>Encounter name<input name="title"></label><label>Scene / location<input name="scene" value="'+e(canvas?.scene?.name??'')+'"></label><label>Source reference<input name="source"></label><label>Primary actor<select name="actor"><option value="">None</option>'+opts+'</select></label>'+['Want','Obstacle','Pressure','Witness','Escape','Consequence','Morale and loot','Clocks / hazards'].map(k=>'<label>'+k+'<textarea name="'+k+'"></textarea></label>').join('')+'</form>',['title','scene','source','actor','Want','Obstacle','Pressure','Witness','Escape','Consequence','Morale and loot','Clocks / hazards']);
 if(!v?.title.trim())return;
 await append(journal,'encounterPreparations',{...v,sceneUuid:canvas?.scene?.uuid??'',id:foundry.utils.randomID(),at:Date.now(),by:game.user.id});
 journal.sheet.render({force:true});
}
export async function openLootRecord(){
 CometCampaignService.requireGM();const journal=await CometCampaignService.campaignJournal(), selected=canvas?.tokens?.controlled?.map(t=>t.actor)??[];
 const suggestions=selected.flatMap(a=>Array.from(a.items??[]).filter(i=>i.flags?.crichtonis?.lootSuggestion).map(i=>a.name+': '+i.name)).join('; ');
 const v=await readForm('Persistent encounter loot','<form><p>Recommended drops (not automatically granted): '+e(suggestions||'Select an adversary to view its recommendations.')+'</p><label>Encounter / source<input name="title" value="'+e(game.combat?.name??canvas?.scene?.name??'')+'"></label><label>Item or named currency<input name="name"></label><label>Quantity (WM determines)<input name="quantity" type="number" min="0" step="1"></label><label>Quality / state<input name="quality"></label><label>Recipient or storage<input name="recipient"></label><label>Disposition<select name="disposition"><option>Unclaimed</option><option>Assigned (WM records actual transfer)</option><option>Left behind</option><option>Destroyed</option></select></label><label>Source and reason<textarea name="source"></textarea></label></form>',['title','name','quantity','quality','recipient','disposition','source']);
 if(!v||!v.title.trim()||!v.name.trim()||v.quantity===''||!Number.isInteger(Number(v.quantity))||Number(v.quantity)<0||!v.source.trim())return;
 const record={...v,title:'Loot — '+v.title+' — '+v.name,encounter:game.combat?.uuid??'',quantity:Number(v.quantity),id:foundry.utils.randomID(),at:Date.now(),by:game.user.id};
 if(!await confirmCricDialog({title:'Confirm loot record',content:'<p>'+e(v.quantity)+' × '+e(v.name)+' · '+e(v.quality)+' · '+e(v.disposition)+'. Record only; the WM grants actual inventory from its verified source separately.</p>'}))return;
 await append(journal,'lootRecords',record);journal.sheet.render({force:true});
}
export async function openSessionSummary(){
 CometCampaignService.requireGM();const journal=await CometCampaignService.campaignJournal();
 const clocks=Object.values(journal.getFlag('crichtonis','cometTrackers')??{}).map(c=>c.key+': '+c.value+'/'+c.max).join('; ');
 const tx=Object.values(journal.getFlag('crichtonis','cometInventoryReceipts')??{}).filter(r=>r.state==='committed').slice(-20);
 const loot=[...(journal.getFlag('crichtonis','lootRecords')??[]).slice(-20).map(r=>r.quantity+' '+r.name+' — '+r.disposition),...tx.map(r=>r.quantity+' '+r.itemName+' — '+r.reason+' ['+r.id+']')].join('; ');
 const advance=Object.values(journal.getFlag('crichtonis','cometAdvancementTransactions')??{}).filter(r=>r.state==='committed').slice(-20).map(r=>r.id+' — '+(r.summary??r.actor??'')).join('; ');
 const v=await readForm('Session summary (opt-in)','<form><p>Preview recorded state; no automatic story outcomes.</p><label>Session name<input name="title"></label><label>Unresolved clocks<textarea name="clocks">'+e(clocks)+'</textarea></label><label>Rewards / loot<textarea name="loot">'+e(loot)+'</textarea></label><label>Advancement receipts<textarea name="advancement">'+e(advance)+'</textarea></label><label>Campaign events / consequences<textarea name="events"></textarea></label><label>Next hook<textarea name="next"></textarea></label></form>',['title','clocks','loot','advancement','events','next']);
 if(!v?.title.trim())return;
 await append(journal,'sessionSummaries',{...v,title:'Session — '+v.title,at:Date.now(),by:game.user.id,worldTime:game.time.worldTime,calendar:game.crichtonis?.calendar?.current?.()?.label??'',inventoryReceiptIds:tx.map(r=>r.id)});journal.sheet.render({force:true});
 if(game.settings.get('crichtonis','cometSessionDayPrompt')){
  if(await confirmCricDialog({title:'Record session time',content:'<p>Open the shared merchant calendar to confirm actual passage of time or qualifying rest?</p>'}))await game.crichtonis.calendar.open();
 }
}
export async function reopenReview(actor){
 if(!actor?.isOwner&&!game.user?.isGM)return;
 if(!game.user.isGM){
  const v=await readForm('Request origin review','<form><p>This does not reopen or grant resources; the WM must review individual source differences.</p><label>Reason<textarea name="reason"></textarea></label></form>',['reason']);if(!v?.reason.trim())return;
  await actor.setFlag('crichtonis','originReviewRequest',{reason:v.reason,by:game.user.id,at:Date.now(),status:'pending'});
  await ChatMessage.create({whisper:Array.from(game.users).filter(u=>u.isGM).map(u=>u.id),content:'<p>Origin review requested: '+e(actor.name)+' — '+e(v.reason)+'</p>',speaker:ChatMessage.getSpeaker({actor})});return;
 }
 const old=actor.getFlag('crichtonis','originReviewRequest');
 const sourceGrants=Array.from(actor.items??[]).filter(i=>i.flags?.crichtonis?.sourceUuid||i.system?.fromOrigin||i.flags?.crichtonis?.creationGrant).map(i=>i.name+' ('+(i.flags?.crichtonis?.sourceUuid??i.system?.sourcePageRef??'source grant')+')').join('\n');
 const v=await readForm('WM origin-revision review','<form><p>Current source grants (verify provenance before any change):</p><pre>'+e(sourceGrants||'No automatically identifiable source grants; inspect owned items individually.')+'</pre><p>Request: '+e(old?.reason??'WM initiated')+'</p><label>Proposed source-grant changes / prerequisites<textarea name="diff"></textarea></label><label>Confirm individual changes and separate acquired gear/injury preservation<textarea name="reason"></textarea></label></form>',['diff','reason']);
 if(!v?.diff.trim()||!v.reason.trim())return;
 // No automatic regrant or reset; record WM-approved manual correction, preserve creation lock.
 await actor.setFlag('crichtonis','originReviewRequest',{...old,status:'wm-reviewed',diff:v.diff,reason:v.reason,reviewer:game.user.id,at:Date.now()});
 await CometCampaignService.logAdvancement(actor,'Origin review (manual source-scoped correction; no automatic grants): '+v.diff+' — '+v.reason);
}
