// Native V14 JournalEntryPage subtype; all structured settlement data is WM-private.
// Player-facing summaries are separate ordinary journals with explicitly selected permissions.
import {setDocumentOwnership,mergeOwnership,validOwnership} from './comet-integrity.mjs';
export {mergeOwnership};
import {CometCampaignService,changeTracker} from './comet-campaign-service.mjs';
import {requireWM,inventoryManifest,balance,CURRENCIES} from './comet-inventory-transactions.mjs';
import {isPrivateStore} from './comet-storage-policy.mjs';
import {bulkTransferDialog,eligibleWorldInventories} from './comet-storage-operations.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??'')), c=x=>Array.from(x??[]), flag=(d,k)=>d?.getFlag?.('crichtonis',k), id=()=>foundry.utils.randomID();
const sel=(k,rows)=>'<select name="'+k+'">'+rows.map(([v,n])=>'<option value="'+e(v)+'">'+e(n)+'</option>').join('')+'</select>';
const textKeys=['source','overview','language','region','government','law','security','trade','scarcity','currencies','servicesNotes','factionNotes','mapPlaceholder','wmNotes','playerNotes'];
const blank=()=>Object.fromEntries(textKeys.map(k=>[k,'']));
export function settlementProfile(page){const s=page?.system?.toObject?.()??page?.system??{};return {...blank(),...s,vendors:Array.isArray(s.vendors)?s.vendors:[],services:Array.isArray(s.services)?s.services:[],factions:Array.isArray(s.factions)?s.factions:[],history:Array.isArray(s.history)?s.history:[]};}
export function privateOwnership(ownership,users){
 if(!validOwnership(ownership)||Number(ownership?.default??0)>0)return false;
 return Object.entries(ownership??{}).every(([k,v])=>k==='default'||Number(v)<=0||users.some(u=>u.id===k&&u.isGM));
}
const parentPrivate=page=>page?.parent&&privateOwnership(page.parent.ownership,c(game.users));
function assertPage(page){requireWM();if(page?.documentName!=='JournalEntryPage'||page.type!=='settlement'||!parentPrivate(page)||!privateOwnership(page.ownership,c(game.users)))throw Error('Settlement administration requires a private Settlement journal page.');}
export function registerSettlementPages(){
class CometSettlementData extends foundry.abstract.TypeDataModel {
 static defineSchema(){const f=foundry.data.fields;return {...Object.fromEntries(textKeys.map(k=>[k,new f.StringField({initial:''})])),vendors:new f.ArrayField(new f.ObjectField()),services:new f.ArrayField(new f.ObjectField()),factions:new f.ArrayField(new f.ObjectField()),history:new f.ArrayField(new f.ObjectField()),viewId:new f.StringField({initial:''})};}
}
const PageBase=foundry.applications.sheets.journal.JournalEntryPageHandlebarsSheet;
class CometSettlementPageSheet extends PageBase {
 static DEFAULT_OPTIONS={classes:['crichtonis','comet-settlement-page'],position:{width:780,height:710},window:{resizable:true},form:{submitOnChange:false}};
 static VIEW_PARTS={content:{template:'systems/crichtonis/templates/journal-settlement-page.hbs'}};
 static EDIT_PARTS={...super.EDIT_PARTS,content:{template:'systems/crichtonis/templates/journal-settlement-page.hbs',scrollable:['.comet-settlement-scroll']}};
 async _prepareContext(options){const ctx=await super._prepareContext(options);return {...ctx,settlement:settlementProfile(this.document),wm:!!game.user?.isGM,title:this.document.parent?.name??this.document.name};}
 async _preparePartContext(partId,ctx,options){const result=await super._preparePartContext(partId,ctx,options);return {...result,settlement:ctx.settlement,wm:ctx.wm,title:ctx.title};}
 async _onRender(context,options){await super._onRender(context,options);this.element?.querySelectorAll('[data-comet-settlement-manage]').forEach(b=>b.addEventListener('click',ev=>{ev.preventDefault();manageSettlement(this.document).catch(err=>ui.notifications.warn(err.message));}));}
}

 CONFIG.JournalEntryPage.dataModels.settlement=CometSettlementData;
 CONFIG.JournalEntryPage.typeLabels??={};CONFIG.JournalEntryPage.typeLabels.settlement='Crichtonis Settlement';
 CONFIG.JournalEntryPage.typeIcons??={};CONFIG.JournalEntryPage.typeIcons.settlement='fa-solid fa-city';
 const Config=foundry.applications.apps.DocumentSheetConfig;
 Config.registerSheet(CONFIG.JournalEntryPage.documentClass,'crichtonis',CometSettlementPageSheet,{types:['settlement'],makeDefault:true,label:'Crichtonis Settlement'});
 // Keep secrets out of player-readable documents. Default page ownership -1 inherits private parent.
 Hooks.on('preCreateJournalEntry',(doc,data,opts,userId)=>{if(userId===game.user.id&&c(doc.pages).some(p=>p.type==='settlement')&&(!game.user.isGM||!privateOwnership(doc.ownership,c(game.users))))return false;});
 Hooks.on('preCreateJournalEntryPage',(page,data,opts,userId)=>{
  if(page.type!=='settlement'||userId!==game.user.id)return;
  if(!game.user.isGM||!parentPrivate(page)||!privateOwnership(page.ownership,c(game.users))){ui.notifications.warn('Create Settlement pages only within a private WM journal.');return false;}
 });
 Hooks.on('preUpdateJournalEntry',(doc,change,opts,userId)=>{
  if(userId!==game.user.id||!c(doc.pages).some(p=>p.type==='settlement'))return;
  if(!game.user.isGM)return false;
  const own=mergeOwnership(doc.ownership,change);if(!privateOwnership(own,c(game.users))){ui.notifications.warn('Publish a separate player overview instead of sharing private Settlement data.');return false;}
 });
 Hooks.on('preUpdateJournalEntryPage',(page,change,opts,userId)=>{
  if(userId!==game.user.id||page.type!=='settlement'&&change.type!=='settlement')return;
  if(!game.user.isGM||!parentPrivate(page)||!privateOwnership(mergeOwnership(page.ownership,change),c(game.users)))return false;
 });
}
function pages(){return c(game.journal).flatMap(j=>c(j.pages).filter(p=>p.type==='settlement'));}
async function createSettlement(legacy=null){
 requireWM();const name=legacy?.name??(await readForm('New settlement journal','<form><label>Settlement name<input name="name"></label></form>',['name']))?.name?.trim();if(!name)return;
 const old=legacy?flag(legacy,'settlement'):null;
 const data=old?{...blank(),source:'Imported from legacy journal '+legacy.uuid,overview:old.playerNotes??'',language:old.settlementLanguage??'',law:old.lawNotes??'',security:old.securityNotes??'',trade:old.tradeRestrictions??'',scarcity:old.barterNotes??'',currencies:(Array.isArray(old.currenciesAccepted)?old.currenciesAccepted.join(', '):String(old.currenciesAccepted??'')),servicesNotes:old.availableServices??'',factionNotes:old.factionControl??'',mapPlaceholder:old.linkedLocations??'',wmNotes:old.wmNotes??'',playerNotes:old.playerNotes??'',vendors:[],services:[],factions:[],history:[{kind:'legacy reference',source:legacy.uuid,at:Date.now(),by:game.user.id}]}:{...blank(),mapPlaceholder:'Map pending — WM to supply/approve.',vendors:[],services:[],factions:[],history:[]};
 // Do not silently move legacy vendor links or share private data. Link explicitly after inspection.
 const journal=await JournalEntry.create({name:name+' — Settlement',ownership:{default:0},flags:{crichtonis:{cometSettlementJournal:true,...(legacy?{cometLegacySettlement:legacy.uuid}:{})}}});
 if(!journal)throw Error('Settlement journal creation failed.');
 const [page]=await journal.createEmbeddedDocuments('JournalEntryPage',[{name:'Settlement management',type:'settlement',ownership:{default:-1},system:data}]);
 if(!page)throw Error('Settlement page failed; retain empty journal for inspection.');
 return page;
}
async function editProfile(page){
 assertPage(page);const s=settlementProfile(page);
 const labels={source:'Canonical source / WM reference',overview:'Settlement overview (private draft)',language:'Language',region:'Region / territory',government:'Government / leadership',law:'Law / regulations',security:'Security',trade:'Trade restrictions',scarcity:'Scarcity and barter notes',currencies:'Accepted denominations / negotiated alternatives',servicesNotes:'Services notes',factionNotes:'Faction control / relationships',mapPlaceholder:'Map placeholder / source reference',wmNotes:'Private WM notes',playerNotes:'Explicit player-facing overview (only this field is published)'};
 const v=await readForm(page.parent.name,'<form><div style="max-height:65vh;overflow:auto">'+textKeys.map(k=>'<label>'+labels[k]+'<textarea name="'+k+'" rows="2">'+e(s[k])+'</textarea></label>').join('')+'</div></form>',textKeys,'Save');if(!v)return;
 await page.update(Object.fromEntries(textKeys.map(k=>['system.'+k,v[k]])));page.sheet.render({force:true});
}
async function logPage(page,kind,note){const s=settlementProfile(page);await page.update({'system.history':[...s.history,{kind,note,at:Date.now(),by:game.user.id}]});}
export function validVendor(actor,page){return !!actor&&actor.type==='npc'&&!actor.isToken&&!isPrivateStore(actor)&&(!actor.system?.vendor?.settlementJournalUuid||actor.system.vendor.settlementJournalUuid===page.parent.uuid);}
async function vendorManager(page){
 assertPage(page);const s=settlementProfile(page),list=s.vendors,shown=list.map(r=>{const a=game.actors.get(r.actorId);return {r,a}});
 const v=await readForm('Settlement vendors','<form><p>Vendors linked here use their actual world Actor inventory. For persistent stock, future drops are explicitly linked; existing tokens are never silently converted.</p><ul>'+shown.map(({r,a})=>'<li>'+e(a?.name??r.name+' (missing)')+' — '+e(r.type)+' · '+(a?inventoryManifest(a).length+' transferable rows; '+CURRENCIES.map(k=>k+' '+balance(a,k)).join(', '):'broken link')+'</li>').join('')+'</ul><label>Vendor'+sel('vendor',list.map(r=>[r.actorId,r.name]))+'</label><label>Action'+sel('op',[['add','Link persistent world NPC'],['open','Open vendor sheet'],['restock','Move actual stock into vendor'],['notes','Record stock availability / service notes'],['remove','Unlink vendor']])+'</label></form>',['vendor','op']);if(!v)return;
 if(v.op==='add'){
  const candidates=c(game.actors).filter(a=>validVendor(a,page)&&!list.some(r=>r.actorId===a.id));
  const w=await readForm('Link persistent vendor','<form><label>NPC'+sel('actor',candidates.map(a=>[a.id,a.name]))+'</label><label>Vendor role<input name="role"></label><label>Stock availability / restocking notes<textarea name="notes"></textarea></label><label><input name="confirm" type="checkbox"> Confirm future drops should be linked to this world Actor, sharing its actual persistent stock</label></form>',['actor','role','notes','confirm']);
  const a=candidates.find(x=>x.id===w?.actor);if(!a||!w.confirm||!w.role.trim())return;
  if(!validVendor(a,page))throw Error('Vendor association changed.');
  await a.update({'system.vendor.enabled':true,'system.vendor.vendorType':w.role,'system.vendor.settlementJournalUuid':page.parent.uuid,'system.vendor.canonicalVendor':true,'prototypeToken.actorLink':true,'flags.crichtonis.cometKeepLinked':true,'flags.crichtonis.cometSettlementVendor':page.uuid});
  await page.update({'system.vendors':[...settlementProfile(page).vendors,{actorId:a.id,name:a.name,type:w.role,notes:w.notes}]});await logPage(page,'vendor linked',a.name);return;
 }
 const row=list.find(r=>r.actorId===v.vendor),a=game.actors.get(v.vendor);if(!row)return;
 if(v.op==='remove'){
  if(!await confirmCricDialog({title:'Unlink vendor?',content:'<p>Keep vendor inventory, tokens and intentional linkage. Remove only the settlement association.</p>'}))return;
  if(a&&a.system.vendor?.settlementJournalUuid===page.parent.uuid)await a.update({'system.vendor.settlementJournalUuid':'','system.vendor.canonicalVendor':false,'flags.crichtonis.cometSettlementVendor':new foundry.data.operators.ForcedDeletion()});
  await page.update({'system.vendors':list.filter(r=>r.actorId!==row.actorId)});await logPage(page,'vendor unlinked',row.name);return;
 }
 if(!a||a.system?.vendor?.settlementJournalUuid!==page.parent.uuid)throw Error('Vendor link missing or changed; reconcile manually.');
 if(v.op==='open')return a.sheet.render({force:true});
 if(v.op==='notes'){
  const w=await readForm('Vendor availability','<form><label>Availability / refresh policy (WM notes only)<textarea name="notes">'+e(row.notes)+'</textarea></label></form>',['notes']);if(w)await page.update({'system.vendors':list.map(r=>r.actorId===row.actorId?{...r,notes:w.notes}:r)});return;
 }
 if(v.op==='restock'){
  const sources=eligibleWorldInventories(a),w=await readForm('Actual vendor restock','<form><p>No automatic stock generation. Move actual inventory from an existing inventory.</p><label>Source'+sel('source',sources.map(x=>[x.id,x.name]))+'</label></form>',['source']);const source=sources.find(x=>x.id===w?.source);if(!source)return;
  await bulkTransferDialog(source,a,{reasonPrefix:'Settlement restock — '+page.parent.name});await logPage(page,'restock',a.name+' — inspect actual inventory receipts; republish market stock.');return;
 }
}
async function tracker(page,kind,key,label){
 assertPage(page);const j=await CometCampaignService.campaignJournal(),state=flag(j,'cometTrackers')??{},stable=page.uuid+':'+key,old=state[kind+':'+stable];
 const v=await readForm(label,'<form><p>Current: '+(old?old.value+'/'+old.max:'not yet recorded')+'. Record only explicit WM bookkeeping; no automatic effects on prices or factions.</p>'+(kind==='clock'?'<label>Segments<input name="max" type="number" min="1" value="'+(old?.max??4)+'"></label>':'')+'<label>New value<input name="value" type="number" min="0" value="'+(old?.value??0)+'"></label><label>Reason / event<textarea name="reason"></textarea></label><label><input type="checkbox" name="undo"> Restore previous recorded value</label></form>',['max','value','reason','undo']);if(!v?.reason.trim()||v.value==='')return;
 const latest=flag(j,'cometTrackers')??{};if(JSON.stringify(latest[kind+':'+stable]??null)!==JSON.stringify(old??null))throw Error('Tracker changed; reopen.');
 const next=changeTracker(latest,{kind,key:stable,max:kind==='heat'?5:Number(v.max),value:Number(v.value),reason:label+' — '+v.reason,undo:v.undo});
 await j.setFlag('crichtonis','cometTrackers',next);await logPage(page,kind,label+': '+next[kind+':'+stable].value+'/'+next[kind+':'+stable].max+' — '+v.reason);
}
async function editRows(page,kind){
 assertPage(page);const s=settlementProfile(page),list=s[kind],factions=kind==='factions';
 const v=await readForm(factions?'Faction relationships and clocks':'Settlement services','<form><label>Record'+sel('row',[['new','Add record'],...list.map(r=>[r.id,r.name])])+'</label><label>Action'+sel('op',[['edit','View / edit'],...(factions?[['clock','Update faction clock']]:[]),['remove','Remove listing']])+'</label></form>',['row','op']);if(!v)return;
 const row=list.find(r=>r.id===v.row);
 if(v.op==='remove'&&row){if(await confirmCricDialog({title:'Remove listing?',content:'<p>Remove only this listing; existing history and receipts remain.</p>'}))await page.update({['system.'+kind]:list.filter(r=>r.id!==row.id)});return;}
 if(v.op==='clock'&&row)return tracker(page,'clock','faction:'+row.id,row.name+' clock');
 const w=await readForm(factions?'Faction record':'Service record','<form><label>Name<input name="name" value="'+e(row?.name??'')+'"></label><label>'+(factions?'Relationship / influence':'Provider / actor / source')+'<input name="role" value="'+e(row?.role??'')+'"></label><label>'+(factions?'Current goals / stance':'Availability / terms / explicit price')+'<textarea name="terms">'+e(row?.terms??'')+'</textarea></label><label>Private source / notes<textarea name="notes">'+e(row?.notes??'')+'</textarea></label></form>',['name','role','terms','notes']);if(!w?.name.trim())return;
 const n={id:row?.id??id(),...w};await page.update({['system.'+kind]:[...list.filter(r=>r.id!==n.id),n]});await logPage(page,kind,w.name);
}
export function playerSettlementContent(s){return {overview:String(s.playerNotes??'')};}
async function publishOverview(page){
 assertPage(page);const s=settlementProfile(page),users=c(game.users).filter(u=>!u.isGM),keys=users.map((u,i)=>'u'+i);
 const v=await readForm('Publish settlement overview','<form><p>Only the explicitly player-facing overview is published. Private factions, vendor links, stock, notes, Heat and law drafts remain private.</p><p>'+e(s.playerNotes)+'</p>'+users.map((u,i)=>'<label><input type="checkbox" name="u'+i+'"> '+e(u.name)+'</label>').join('')+'</form>',keys,'Publish / revoke');if(!v)return;
 const own={default:0,...Object.fromEntries(users.filter((u,i)=>v['u'+i]).map(u=>[u.id,2]))},content='<p>'+e(playerSettlementContent(s).overview)+'</p>';
 let j=s.viewId?game.journal.get(s.viewId):null;if(j&&flag(j,'cometSettlementOverview')!==page.uuid)throw Error('Overview identity mismatch.');
 if(!j){j=await JournalEntry.create({name:page.parent.name+' — Player overview',ownership:{default:0},flags:{crichtonis:{cometSettlementOverview:page.uuid}},pages:[{name:'Overview',type:'text',text:{format:1,content}}]});if(!j)throw Error('Overview creation failed.');await page.update({'system.viewId':j.id});}
 await setDocumentOwnership(j,{default:0});await c(j.pages)[0].update({'text.content':content});await setDocumentOwnership(j,own);await logPage(page,'overview publication','Explicit player overview updated.');
}
export async function manageSettlement(page){
 assertPage(page);const s=settlementProfile(page),j=await CometCampaignService.campaignJournal(),heat=flag(j,'cometTrackers')?.['heat:'+page.uuid+':heat'];
 const v=await readForm(page.parent.name,'<form><p>Heat: '+(heat?heat.value+'/5':'not recorded')+' · '+s.vendors.length+' vendors · '+s.services.length+' services · '+s.factions.length+' factions</p><p>'+e(s.mapPlaceholder||'Map pending')+'</p><label>Action'+sel('op',[['profile','Edit settlement, laws, services, map placeholder and notes'],['vendors','Persistent vendors and stock'],['services','Service listings and availability'],['worksheet','Create source-linked vendor/workbench worksheet'],['factions','Faction relationships and clocks'],['heat','Update Heat (0–5)'],['publish','Publish/revoke player overview'],['history','Review private history']])+'</label></form>',['op']);if(!v)return;
 if(v.op==='worksheet')return (await import('./comet-worksheet-service.mjs')).openWorksheet(page.uuid);if(v.op==='profile')return editProfile(page);if(v.op==='vendors')return vendorManager(page);if(v.op==='services')return editRows(page,'services');if(v.op==='factions')return editRows(page,'factions');if(v.op==='heat')return tracker(page,'heat','heat',page.parent.name+' Heat');if(v.op==='publish')return publishOverview(page);if(v.op==='history')return readForm('Settlement history','<form><ul>'+s.history.map(r=>'<li>'+e(r.kind)+' — '+e(r.note??r.source)+'</li>').join('')+'</ul></form>',[],'Close');
}
export async function openSettlementManagement(){
 requireWM();const all=pages(),pack=game.packs.get('crichtonis.crichtonis-settlement-management'),refs=pack?c(await pack.getIndex()):[],legacy=c(game.journal).filter(j=>flag(j,'settlement')?.enabled&&!c(game.journal).some(x=>flag(x,'cometLegacySettlement')===j.uuid));
 const v=await readForm('Settlement management','<form><label>Settlement'+sel('id',[['new','Create native Settlement journal'],...refs.map(r=>['ref:'+r._id,'Import source reference — '+r.name]),...all.map(p=>[p.uuid,p.parent.name]),...legacy.map(j=>['legacy:'+j.id,'Import legacy profile — '+j.name])])+'</label></form>',['id']);if(!v)return;
 if(v.id.startsWith('ref:')){
  const doc=await pack.getDocument(v.id.slice(4)),src=c(doc?.pages).find(p=>p.type==='settlement');if(!src)throw Error('Settlement reference unavailable.');
  if(!await confirmCricDialog({title:'Import private settlement',content:'<p>'+e(doc.name)+' — retain original compendium content and source link. No vendors or maps are created automatically.</p>'}))return;
  const journal=await JournalEntry.create({name:doc.name.replace(' management reference',''),ownership:{default:0},flags:{crichtonis:{cometSettlementJournal:true,cometSettlementReference:doc.uuid}}});
  const [p]=await journal.createEmbeddedDocuments('JournalEntryPage',[{name:'Settlement management',type:'settlement',ownership:{default:-1},system:settlementProfile(src)}]);return p?.sheet.render({force:true});
 }
 if(v.id==='new'){const p=await createSettlement();if(p)return p.sheet.render({force:true});return;}
 if(v.id.startsWith('legacy:')){const old=legacy.find(j=>'legacy:'+j.id===v.id);if(!old)return;if(!await confirmCricDialog({title:'Import legacy profile',content:'<p>Create a private structured copy. Do not modify the original journal or transfer existing vendor links automatically.</p>'}))return;const p=await createSettlement(old);if(p)return p.sheet.render({force:true});return;}
 const p=all.find(p=>p.uuid===v.id);if(p)return p.sheet.render({force:true});
}
