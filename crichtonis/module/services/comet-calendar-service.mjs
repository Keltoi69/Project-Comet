import {compatibilityStatus} from './comet-module-compatibility.mjs';
import {MONTHS,DEFAULT_CALENDAR,ordinal,calendarAt,validateCalendar,normalizeCalendar,upgradeDayLength,daySeconds,elapsedSeconds,monthGrid,elapsedDayIds,effectDue,dueClock} from './comet-calendar-contract.mjs';
import {activeWM,serialFor} from './comet-integrity.mjs';
import {actorKey,resolveActor} from './comet-token-instances.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
import {CrichtonisConditionEngine} from './condition-engine.mjs';
const S='crichtonis',K='cometCalendar',F='cometCalendarExpiry';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
const requireWM=()=>{if(!activeWM())throw Error('The active WasteMaster must confirm calendar changes.');};
function hasCalendarHistory(){
 return actors().some(a=>Object.values(a.getFlag(S,'cometDayReceipts')??{}).some(r=>String(r.eventId).startsWith('AS-day:')))||game.journal.some(j=>(j.getFlag(S,'cometCalendarRecords')??[]).length);
}
export const calendarConfig=()=>{const raw=game.settings.get(S,K)??DEFAULT_CALENDAR;return normalizeCalendar(raw,{legacyReceipts:raw.hoursPerDay===null&&hasCalendarHistory()});};
async function initializeCalendar(){
 if(!activeWM())return;
 await serialFor('calendar-advance',async()=>{
  requireWM();
  const raw=game.settings.get(S,K);
  if(raw?.hoursPerDay===null||raw?.hoursPerDay===undefined)await game.settings.set(S,K,calendarConfig());
 });
}
export const moduleCompatibility=()=>compatibilityStatus(currentDate(),calendarConfig());
export const currentDate=()=>calendarAt(game.time.worldTime,calendarConfig());
export function dayEventId(){return 'AS-day:'+currentDate().absoluteDay;}
function actors(){
 const out=new Map();
 const add=a=>{if(a&&!a.getFlag(S,'cometContainerBacking')&&!a.getFlag(S,'cometPartyBacking'))out.set(actorKey(a),a);};
 for(const a of game.actors??[])add(a);
 for(const s of game.scenes??[])for(const t of s.tokens??[])if(!t.actorLink)add(t.actor);
 return [...out.values()];
}
function actorOptions(rows){return rows.map(a=>'<option value="'+esc(actorKey(a))+'">'+esc(a.name)+' ('+esc(a.isToken?'independent token':a.type)+')</option>').join('');}
const LINK='cometCalendarEffectLinks';
function calendarJournal(){return game.journal.find(j=>j.getFlag(S,'cometJournalKind')==='wmCampaign');}
const effectKey=uuid=>String(uuid).replaceAll('.','~');
function effectRule(e){return (calendarJournal()?.getFlag(S,LINK)??{})[effectKey(e.uuid)]??null;}
function editableEffect(e){return !e.disabled&&!e.flags?.crichtonis?.wound&&!e.flags?.crichtonis?.projection&&!e.flags?.crichtonis?.itemEffect&&e.parent?.documentName==='Actor';}
export async function linkCalendarEffect(effect,rule){
 requireWM();if(!editableEffect(effect))throw Error('Select a direct, eligible Actor effect.');
 return serialFor('calendar-link-ledger',async()=>{
  requireWM();const j=await CometCampaignService.campaignJournal(),old=j.getFlag(S,LINK)??{},next={...old};
  if(!rule)delete next[effectKey(effect.uuid)];else{
   if(!rule.source?.trim()||!['time','rest'].includes(rule.kind)||rule.kind==='time'&&!Number.isSafeInteger(rule.end))throw Error('A verified expiry source and valid deadline are required.');
   next[effectKey(effect.uuid)]={kind:rule.kind,source:rule.source.trim(),end:rule.kind==='time'?rule.end:null,by:game.user.id,actor:actorKey(effect.parent)};
  }
  await j.update({['flags.'+S+'.'+LINK]:foundry.data.operators.ForcedReplacement.create(next)});
  // Display metadata is not expiry authority. A player cannot trigger the GM by editing it.
  if(rule)await effect.setFlag(S,F,{kind:rule.kind,end:rule.kind==='time'?rule.end:null,confirmed:true});else await effect.unsetFlag(S,F);
  return next[effectKey(effect.uuid)]??null;
 });
}
export async function expireActorEffects(actor,world,{rest=false,ids=null}={}){
 requireWM();
 return serialFor('calendar-effects:'+actorKey(actor),async()=>{
  const expired=[];
  for(const e of Array.from(actor.effects??[])){
   const rule=effectRule(e);if(!editableEffect(e)||ids&&!ids.includes(e.id)||rule?.actor!==actorKey(actor)||!effectDue(rule,world,{rest}))continue;
   const source=e.flags?.crichtonis,uuid=e.uuid;
   if(source?.coreStatus){
    await CrichtonisConditionEngine.removeInstance(actor,e.id);
    for(const c of actor.system?.conditionClocks??[])if(c.active&&!c.resolved&&c.statusId===source.statusId&&c.source===source.source&&(c.limb??'')===(source.targetLimb??''))await CrichtonisConditionEngine.resolveClock(actor,c.id);
   }else await actor.deleteEmbeddedDocuments('ActiveEffect',[e.id]);
   await serialFor('calendar-link-ledger',async()=>{const j=calendarJournal();if(!j)return;const links={...(j.getFlag(S,LINK)??{})};delete links[effectKey(uuid)];await j.update({['flags.'+S+'.'+LINK]:foundry.data.operators.ForcedReplacement.create(links)});});
   expired.push(e.id);
  }
  return expired;
 });
}
export async function expireWorldTime(){
 if(!activeWM())return [];
 return serialFor('calendar-world-expiry',async()=>{
  const expired=[];
  for(const a of actors()){
   if(!Array.from(a.effects??[]).some(e=>editableEffect(e)&&effectDue(effectRule(e),game.time.worldTime)))continue;
   try{expired.push(...await expireActorEffects(a,game.time.worldTime));}catch(err){console.error('Crichtonis | calendar effect expiry',a.uuid,err);ui.notifications.warn('Timed effect needs WasteMaster review: '+a.name);}
  }
  return expired;
 });
}
export async function configureCalendar(){
 requireWM();const old=calendarConfig(),openedWorld=game.time.worldTime;let d;try{d=currentDate();}catch{d={year:1,month:1,day:1,hour:0,minute:0};}
 const v=await readForm('Set merchant ledger date','<form><p>Change the displayed date without moving elapsed world time. Existing timers and upkeep receipts are not reset. Set this before starting the campaign.</p><label>Year AS<input type="number" name="year" min="1" value="'+d.year+'"></label><label>Month<select name="month">'+MONTHS.map((m,i)=>'<option value="'+(i+1)+'" '+(d.month===i+1?'selected':'')+'>'+esc(m.name)+' ('+m.days+' days)</option>').join('')+'</select></label><label>Day<input type="number" name="day" min="1" max="31" value="'+d.day+'"></label><label>Hour<input name="hour" type="number" min="0" max="'+(old.hoursPerDay-1)+'" value="'+d.hour+'"></label><label>Minute<input name="minute" type="number" min="0" max="59" value="'+d.minute+'"></label><p>Day length: '+old.hoursPerDay+' hours.</p>'+(old.hoursPerDay===24?'<label><input type="checkbox" name="upgrade"> Adopt 25-hour days from this instant, preserving the displayed date/time and old receipts. Do not change the date in the same operation.</label>':'')+'<label>Seven weekday labels (one per line)<textarea name="week">'+esc(old.weekdays.join('\n'))+'</textarea></label><label><input name="show" type="checkbox" '+(old.showWeekdays?'checked':'')+'> Display merchant weekday</label><label>Local season / day-night note<input name="season" value="'+esc(old.season)+'"></label><label>Local trading custom<textarea name="custom">'+esc(old.custom)+'</textarea></label><label><input name="confirm" type="checkbox"> Confirm date anchor (not elapsed time)</label></form>',['year','month','day','hour','minute','week','show','season','custom','confirm','upgrade']);
 if(!v?.confirm)return;
 const h=Number(v.hour),m=Number(v.minute);if(!Number.isInteger(h)||h<0||h>=old.hoursPerDay||!Number.isInteger(m)||m<0||m>59)throw Error('Invalid hour/minute.');
 const proposedDay=ordinal(Number(v.year),Number(v.month),Number(v.day)),sameDate=proposedDay===d.absoluteDay&&h===d.hour&&m===d.minute;
 const hasUpkeep=hasCalendarHistory();
 if(v.upgrade&&(!sameDate||old.hoursPerDay!==24))throw Error('Upgrade day length without changing the date or time.');
 if(v.upgrade&&(calendarJournal()?.getFlag(S,'cometCalendarRecords')??[]).some(r=>['prepared','needs-reconciliation'].includes(r.state)))throw Error('Reconcile unfinished calendar receipts before adopting 25-hour days.');
 if(hasUpkeep&&!sameDate)throw Error('Calendar date is already in use. Keep the date anchor and edit regional labels only; changing the anchor would invalidate prior day receipts.');
 const base=v.upgrade?upgradeDayLength(old,openedWorld):old;
 const next=validateCalendar({...base,legacyAnchor:sameDate?base.legacyAnchor:undefined,anchorWorld:sameDate?base.anchorWorld:openedWorld,anchorDay:sameDate?base.anchorDay:proposedDay,anchorSecond:sameDate?base.anchorSecond:h*3600+m*60,weekdays:v.week.split(/\r?\n/).map(s=>s.trim()),showWeekdays:v.show,season:v.season.slice(0,120),custom:v.custom.slice(0,500)});
 await serialFor('calendar-advance',async()=>{requireWM();if(game.time.worldTime!==openedWorld||JSON.stringify(old)!==JSON.stringify(calendarConfig())||(!sameDate&&hasCalendarHistory()))throw Error('Calendar or time changed. Reopen date configuration.');await game.settings.set(S,K,JSON.parse(JSON.stringify(next)));});
}
async function appendRecord(j,r){
 const rows=j.getFlag(S,'cometCalendarRecords')??[];
 await j.setFlag(S,'cometCalendarRecords',[...rows,r]);
}
export async function advanceCalendar(seconds,{actorIds=[],consume=true,skipDamage=false,rest=false,reason='',expectedWorld,expectedCalendar}={}){
 requireWM();if(!Number.isSafeInteger(seconds)||seconds<0||seconds>366*daySeconds(calendarConfig())||!reason.trim()||(!seconds&&!rest))throw Error('Confirm elapsed time or completed rest and give a reason.');
 return serialFor('calendar-advance',async()=>{
  requireWM();const before=game.time.worldTime;if(expectedWorld!==undefined&&expectedWorld!==before)throw Error('World time changed; reopen calendar.');
  const c=calendarConfig();if(expectedCalendar&&JSON.stringify(c)!==JSON.stringify(expectedCalendar))throw Error('Calendar changed; reopen calendar.');
  const raw=game.settings.get(S,K);if(raw?.hoursPerDay==null)await game.settings.set(S,K,c);
  const after=before+seconds,days=elapsedDayIds(before,after,c),targets=[];
  for(const key of new Set(actorIds)){const a=await resolveActor(key);if(!a||!actors().some(x=>actorKey(x)===key))throw Error('Actor is no longer available: '+key);targets.push(a);}
  if(rest&&!targets.length)throw Error('Choose at least one Actor for qualifying rest.');
  const j=await CometCampaignService.campaignJournal(),id=foundry.utils.randomID();
  if((j.getFlag(S,'cometCalendarRecords')??[]).some(r=>r.state==='prepared'||r.state==='needs-reconciliation'))throw Error('Reconcile unfinished calendar receipt before advancing again.');
  const r={id,state:'prepared',before,after,days,calendarHours:c.hoursPerDay,actorIds:targets.map(actorKey),rest,reason,by:game.user.id,records:[]};
  const save=async()=>{const rows=j.getFlag(S,'cometCalendarRecords')??[];await j.setFlag(S,'cometCalendarRecords',rows.map(x=>x.id===id?structuredClone(r):x));};
  await appendRecord(j,r);
  try{
   if(seconds){if(game.time.worldTime!==before||JSON.stringify(calendarConfig())!==JSON.stringify(c))throw Error('World time or calendar changed before passage.');await game.time.advance(seconds,{cometCalendar:id});if(game.time.worldTime!==after)throw Error('World time did not advance as expected.');await expireWorldTime();}
   for(const a of targets){
    if(['character','npc'].includes(a.type))for(const eventId of days){const prior=Object.values(a.getFlag(S,'cometDayReceipts')??{}).find(x=>x.eventId===eventId&&x.state==='committed');if(prior)continue;const rec=await a.advanceDay({consume,skipDamage,eventId,postChat:true});if(rec?.state!=='committed')throw Error('Daily upkeep not committed for '+a.name+' '+eventId);r.records.push({actor:actorKey(a),eventId,receipt:rec.id});await save();}
    if(rest){const effects=await expireActorEffects(a,after,{rest:true});r.records.push({actor:actorKey(a),rest:true,effects});await save();}
   }
   r.state='committed';await save();
  }catch(err){r.state='needs-reconciliation';r.error=String(err.message??err);await save();throw Error('Calendar receipt '+id+' needs reconciliation; do not repeat elapsed time. '+r.error);}
  await j.createEmbeddedDocuments('JournalEntryPage',[{name:'Time — '+calendarAt(after,c).label,type:'text',text:{format:1,content:'<p>'+esc(reason)+'</p><p>'+esc(calendarAt(before,c).label+' '+calendarAt(before,c).time+' → '+calendarAt(after,c).label+' '+calendarAt(after,c).time)+'</p><p>Receipt '+esc(id)+'; '+days.length+' day boundaries; '+targets.length+' selected actors; rest '+(rest?'confirmed':'not confirmed')+'.</p>'}}]);
  return r;
 });
}
export async function configureExpiry(){
 requireWM();const rows=actors().filter(a=>Array.from(a.effects??[]).some(editableEffect));
 if(!rows.length)return ui.notifications.info('No eligible active effects on actors.');
 const v=await readForm('Link an effect to time or rest','<form><label>Actor<select name="actor">'+actorOptions(rows)+'</select></label></form>',['actor']);
 if(!v)return;const a=rows.find(x=>actorKey(x)===v.actor);if(!a)return;
 const es=Array.from(a.effects).filter(editableEffect);
 const w=await readForm('Confirm exact effect expiry','<form><p>Only link an effect whose source explicitly ends after time or rest. Permanent injuries, item projections and transferred effects are excluded.</p><label>Effect<select name="effect">'+es.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name+(effectRule(x)?' — '+effectRule(x).kind+' ('+effectRule(x).source+')':''))+'</option>').join('')+'</select></label><label>Expiry<select name="kind"><option value="time">Elapsed time</option><option value="rest">Confirmed qualifying rest</option><option value="clear">Clear calendar link</option></select></label><label>Elapsed minutes (time only)<input name="minutes" type="number" min="1" value="60"></label><label>Rule / source and qualifying rest terms<textarea name="source"></textarea></label><label><input name="confirm" type="checkbox"> Confirm source-specific expiry</label></form>',['effect','kind','minutes','source','confirm']);
 if(!w?.confirm||!w.source.trim())return;requireWM();const effect=a.effects.get(w.effect);if(!effect||!editableEffect(effect))return;
 if(w.kind==='clear')return linkCalendarEffect(effect,null);
 const n=Number(w.minutes);if(w.kind==='time'&&(!Number.isSafeInteger(n)||n<1||n>366*daySeconds(calendarConfig())/60))throw Error('Invalid elapsed minutes.');
 await linkCalendarEffect(effect,{kind:w.kind,source:w.source.trim(),end:w.kind==='time'?game.time.worldTime+n*60:null});
}
export async function openCalendar(){
 requireWM();let d;try{d=currentDate();}catch{return configureCalendar();}
 const j=game.journal.find(x=>x.getFlag(S,'cometJournalKind')==='wmCampaign'),trackers=Object.values(j?.getFlag(S,'cometTrackers')??{}),due=trackers.filter(t=>dueClock(t,game.time.worldTime));
 const rows=actors().filter(a=>['character','npc','companion','vehicle'].includes(a.type));
 const rests=rows.flatMap(a=>Array.from(a.effects??[]).filter(e=>effectRule(e)?.kind==='rest').map(e=>a.name+' — '+e.name+': '+effectRule(e).source));
 const c=calendarConfig(),openedWorld=game.time.worldTime,v=await readForm('Trade Tribes Calendar and rest','<form class="comet-calendar"><p>One merchant day = '+c.hoursPerDay+' hours. Use this workflow for upkeep and confirmed rest.</p><h2>'+esc(d.label)+' · '+esc(d.time)+'</h2><p>'+esc(d.ledger)+' · '+esc(d.clerk)+(c.showWeekdays?' · '+esc(d.weekday):'')+'</p><p>'+esc(c.season||'')+' '+esc(c.custom||'')+'</p><p>Due campaign clocks (review, not automatic): '+esc(due.map(t=>t.key).join(', ')||'None')+'</p><label>Action<select name="action"><option value="advance">Advance elapsed time / confirm rest</option><option value="date">Set ledger date or regional notes</option><option value="effects">Link an effect to time or rest</option><option value="clocks">Campaign clocks / due times</option><option value="receipt">Inspect unfinished receipts</option></select></label><label>Minutes elapsed<input name="minutes" type="number" min="0" value="0"></label><label>Hours elapsed<input name="hours" type="number" min="0" value="0"></label><label>Days elapsed<input name="days" type="number" min="0" value="0"></label><fieldset><legend>Actors receiving confirmed upkeep or rest</legend>'+rows.map((a,i)=>'<label><input type="checkbox" name="a'+i+'"> '+esc(a.name)+' ('+esc(a.isToken?'token':a.type)+')</label>').join('')+'</fieldset><details><summary>Recorded qualifying rest terms ('+rests.length+')</summary><ul>'+rests.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details><label><input type="checkbox" name="consume" checked> Consume actual rations/water for crossed days</label><label><input type="checkbox" name="skip"> Skip starvation/dehydration HP damage (WM override)</label><label><input type="checkbox" name="rest"> Confirm selected actors completed qualifying rest for all their linked rest effects</label><label>Reason / rest terms<textarea name="reason"></textarea></label></form>',['action','minutes','hours','days','consume','skip','rest','reason',...rows.map((_,i)=>'a'+i)],'Continue');
 if(!v)return;
 if(v.action==='date')return configureCalendar();
 if(v.action==='effects')return configureExpiry();
 if(v.action==='clocks')return (await import('./comet-campaign-service.mjs')).trackerDialog();
 if(v.action==='receipt'){const pending=(j?.getFlag(S,'cometCalendarRecords')??[]).filter(r=>['prepared','needs-reconciliation'].includes(r.state));if(!pending.length)return ui.notifications.info('No unfinished calendar receipts.');const q=await readForm('Reconcile calendar receipt','<form><p>Inspect elapsed time, day receipts, rest effects, and fuel. Do not replay a partially completed transaction. Acknowledge after manual reconciliation.</p><label>Receipt<select name="id">'+pending.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.id+' — '+r.state+' '+(r.error??''))+'</option>').join('')+'</select></label><label>Actual reconciliation notes<textarea name="note"></textarea></label><label><input type="checkbox" name="confirm"> Confirm actual reconciliation</label></form>',['id','note','confirm']);if(q?.confirm&&q.note.trim())await serialFor('calendar-advance',async()=>{requireWM();await j.setFlag(S,'cometCalendarRecords',(j.getFlag(S,'cometCalendarRecords')??[]).map(r=>r.id===q.id&&['prepared','needs-reconciliation'].includes(r.state)?{...r,state:'reconciled',reconciliation:q.note,by:game.user.id}:r));});return;}
 const nums=[v.minutes,v.hours,v.days].map(Number);if(nums.some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Use nonnegative whole time units.');
 const seconds=elapsedSeconds(...nums,c),expectedWorld=openedWorld,targets=rows.filter((_,i)=>v['a'+i]).map(actorKey);
 if(!Number.isSafeInteger(seconds)||seconds>366*daySeconds(calendarConfig())||!v.reason.trim()||!seconds&&!v.rest)return ui.notifications.warn('Confirm elapsed time or qualifying rest and enter the reason.');
 if(game.time.worldTime!==expectedWorld||JSON.stringify(c)!==JSON.stringify(calendarConfig()))return ui.notifications.warn('Time or calendar changed; reopen the calendar.');
 const next=calendarAt(expectedWorld+seconds,c);
 if(!await confirmCricDialog({title:'Confirm calendar passage',content:'<p>'+esc(d.label+' '+d.time+' → '+next.label+' '+next.time)+'</p><p>'+targets.length+' selected actors; '+elapsedDayIds(expectedWorld,expectedWorld+seconds,c).length+' crossed day boundaries. No automatic HP healing or faction consequences.</p><p>'+esc(v.reason)+'</p>'}))return;
 return advanceCalendar(seconds,{actorIds:targets,consume:v.consume,skipDamage:v.skip,rest:v.rest,reason:v.reason,expectedWorld,expectedCalendar:c});
}
let miniApp,miniClass;
export async function openCalendarPopup(){
 if(!miniClass)throw Error('Calendar window not initialized.');
 miniApp??=new miniClass();
 await miniApp.render({force:true});return miniApp;
}
function refreshDateDisplays(){
 let d;try{d=currentDate();}catch{return;}
 for(const el of document.querySelectorAll('.comet-calendar-date'))el.textContent='Trade Tribes Calendar · '+d.label+' · '+d.time+(calendarConfig().showWeekdays?' · '+d.weekday:'');
 if(miniApp?.rendered)void Promise.resolve(miniApp.render({force:true})).catch(console.error);
}
function renderDateDisplay(app,html){
 const root=html?.querySelector?html:html?.[0];if(!root||root.querySelector('.comet-calendar-date'))return;
 const form=root.querySelector('#chat-form')??root.querySelector('form');if(!form)return;
 const el=document.createElement('button');el.type='button';el.className='comet-calendar-date';el.setAttribute('aria-label','Campaign date');form.prepend(el);el.tabIndex=0;el.setAttribute('role','button');el.title='Open Trade Tribes Calendar';el.addEventListener('click',()=>void openCalendarPopup().catch(console.error));refreshDateDisplays();
}
export function registerCalendar(){
 class CalendarSettings extends foundry.applications.api.ApplicationV2{static DEFAULT_OPTIONS={id:'comet-calendar-settings',window:{title:'Trade Tribes Calendar'}};async render(){await configureCalendar();return this;}}
 const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
 miniClass=class extends HandlebarsApplicationMixin(ApplicationV2){
  static DEFAULT_OPTIONS={id:'comet-calendar-popup',classes:['crichtonis','comet-calendar-popup'],position:{width:365,height:'auto'},window:{title:'Trade Tribes Calendar',resizable:true},actions:{
   manage:()=>void openCalendar().catch(err=>ui.notifications.error(err.message))
  }};
  static PARTS={body:{template:'systems/crichtonis/templates/apps/comet-calendar.hbs'}};
  async _prepareContext(){try{
   const date=currentDate(),config=calendarConfig(),status=moduleCompatibility();
   return {date,config,month:MONTHS[date.month-1],cells:monthGrid(date),week:config.weekdays.map(w=>({full:w,short:w.slice(0,3)})),wm:activeWM(),status};
  }catch(err){return {error:err.message,wm:activeWM()};}}
 };
 game.settings.register(S,'cometCalendarPopup',{name:'Trade Tribes Calendar popup at login',hint:'Open a compact read-only calendar when entering this world. Click the date above chat to open it manually.',scope:'client',config:true,type:Boolean,default:false,onChange:enabled=>{if(!game.ready)return;if(enabled)void openCalendarPopup().catch(console.error);else if(miniApp?.rendered)void miniApp.close();}});
 game.settings.register(S,K,{name:'Trade Tribes Calendar anchor',scope:'world',config:false,type:Object,default:{...DEFAULT_CALENDAR,hoursPerDay:null},onChange:refreshDateDisplays});
 game.settings.registerMenu(S,'cometCalendarMenu',{name:'Trade Tribes Calendar',label:'Set ledger date and customs',hint:'Configure the AS date and optional local week or season labels.',icon:'fas fa-calendar-days',type:CalendarSettings,restricted:true});
 Hooks.on('renderChatLog',renderDateDisplay);
 Hooks.on('renderApplicationV2',(app,element)=>{if(/chat/i.test(app?.id??app?.constructor?.name??''))renderDateDisplay(app,element);});
 Hooks.on('updateWorldTime',(world,delta,options)=>{
  refreshDateDisplays();void expireWorldTime().catch(console.error);
  if(!activeWM()||options?.cometCalendar||!Number.isFinite(delta)||!delta)return;
  try{const c=calendarConfig();if(calendarAt(world,c).absoluteDay!==calendarAt(world-delta,c).absoluteDay)ui.notifications.warn('External time crossed a merchant day. Review upkeep manually; no automatic consumption or rest.');}catch{}
 });
 Hooks.once('ready',async()=>{try{await initializeCalendar();}catch(err){console.error('Crichtonis | calendar anchor startup',err);}try{if(game.settings.get(S,'cometCalendarPopup'))await openCalendarPopup();}catch(err){console.error('Crichtonis | Trade Tribes Calendar popup',err);ui.notifications.error('Trade Tribes Calendar could not open. See console.');}try{await expireWorldTime();}catch(err){console.error('Crichtonis | calendar expiry startup',err);}});
}
