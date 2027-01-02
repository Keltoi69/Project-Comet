// V14 structured private campaign pages; existing narrative / player-facing journals remain text.
// Only links, bookkeeping and source notes are stored here, never a second inventory/advancement ledger.
import {activeWM,mergeOwnership} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
import {privateOwnership} from './comet-settlement-service.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??''));
const c=x=>Array.from(x??[]);
export const RECORD_TYPES=Object.freeze({
 partyRecord:{label:'Party Record',icon:'fa-users',fields:{partyId:'Party record ID',rosterRoles:'Roles / roster notes',sharedNotes:'Shared notes (publish through Party Management)',travel:'Travel notes'},tool:'party'},
 containerRecord:{label:'Container Record',icon:'fa-box',fields:{sceneUuid:'Scene or marker UUID',accessNotes:'Access / lock notes',capacitySource:'Capacity source'},tool:'containers'},
 factionDossier:{label:'Faction Dossier',icon:'fa-landmark',fields:{leadership:'Leadership',relationships:'Relationships',territory:'Region / settlement',goals:'Goals',clockRef:'Existing faction clock reference'},tool:'clocks'},
 campaignObjective:{label:'Campaign Objective',icon:'fa-scroll',fields:{hook:'Source hook',prerequisites:'Prerequisites / choices',involved:'Related Actors / locations',status:'WM-selected status',rewardRef:'Reward / transfer reference'}},
 sessionRecord:{label:'Session Record',icon:'fa-calendar',fields:{date:'Session date',attendance:'Attendance',receipts:'Receipt references',clocks:'Open clocks',consequences:'Consequences',nextHook:'Next hook'},tool:'wrap'},
 handoutDossier:{label:'Handout / Dossier',icon:'fa-file-image',fields:{category:'Handout category',sourcePage:'Source page UUID',publication:'Publication history / recipients (reference)'},tool:'handout'},
 advancementHistory:{label:'Advancement History Index',icon:'fa-book',fields:{ledger:'Receipt links',prerequisites:'Source / prerequisite notes',review:'Review notes'},tool:'advancement'},
 workbenchRecord:{label:'Project / Workbench Record',icon:'fa-hammer',fields:{recipe:'Recipe / source',materials:'Actual owned material UUIDs and confirmed requirements',tools:'Actual tool UUIDs',successes:'Confirmed accumulated successes',target:'Confirmed required successes',cost:'Quote / costs',outcome:'Outcome / receipt reference'},tool:'workbench'},
 vendorServiceRegister:{label:'Vendor / Service Register',icon:'fa-store',fields:{settlement:'Settlement UUID',service:'Service description',availability:'Availability / explicit quote',receiptRefs:'Actual receipts'},tool:'market'},
 locationRecord:{label:'Location / Landmark Record',icon:'fa-map-marker-alt',fields:{region:'Region',sceneUuid:'Scene UUID',mapPlaceholder:'Map placeholder',related:'Related Actors / Journals',playerOverview:'Public overview (separate publication)'}}
});
const custom=p=>Object.hasOwn(RECORD_TYPES,p?.type);
const candidateOwnership=(doc,change)=>mergeOwnership(doc.ownership,change);
export function recordCanShare(page,ownership=page.ownership){return privateOwnership(page.parent?.ownership,c(game.users))&&privateOwnership(ownership,c(game.users))}
export function registerRecordPages(){
 const f=foundry.data.fields,Base=foundry.applications.sheets.journal.JournalEntryPageHandlebarsSheet;
 for(const [type,def] of Object.entries(RECORD_TYPES)){
  class RecordModel extends foundry.abstract.TypeDataModel {
   static defineSchema(){return Object.fromEntries(['sourceUuid','sourceReference','notes',...Object.keys(def.fields)].map(k=>[k,new f.StringField({initial:''})]));}
  }
  class RecordSheet extends Base {
   static DEFAULT_OPTIONS={classes:['crichtonis','comet-record-page'],position:{width:720,height:680},window:{resizable:true},form:{submitOnChange:false}};
   static VIEW_PARTS={content:{template:'systems/crichtonis/templates/journal-record-page.hbs'}};
   static EDIT_PARTS={...super.EDIT_PARTS,content:{template:'systems/crichtonis/templates/journal-record-page.hbs',scrollable:['.comet-record-scroll']}};
   async _prepareContext(options){const ctx=await super._prepareContext(options);return {...ctx,...this.recordContext()}}
   recordContext(){return {title:def.label,wm:game.user.isGM,sourceUuid:this.document.system.sourceUuid,recordFields:Object.entries({sourceReference:'Source reference',...def.fields,notes:'Private WM notes'}).map(([key,label])=>({key,label,value:this.document.system[key]??''})),tool:!!def.tool}}
   async _preparePartContext(part,ctx,options){return {...await super._preparePartContext(part,ctx,options),...this.recordContext()}}
   async _onRender(ctx,options){await super._onRender(ctx,options);const root=this.element;root?.querySelector('[data-record-edit]')?.addEventListener('click',()=>editRecord(this.document).catch(err=>ui.notifications.warn(err.message)));root?.querySelector('[data-record-source]')?.addEventListener('click',async()=>{const d=await fromUuid(this.document.system.sourceUuid).catch(()=>null);d?.sheet?.render(true)});root?.querySelector('[data-record-tool]')?.addEventListener('click',()=>openTool(def.tool).catch(err=>ui.notifications.warn(err.message)));}
  }
  Object.defineProperty(RecordSheet,'name',{value:'Crichtonis'+type[0].toUpperCase()+type.slice(1)+'Sheet'});
  CONFIG.JournalEntryPage.dataModels[type]=RecordModel;CONFIG.JournalEntryPage.typeLabels[type]='Crichtonis '+def.label;CONFIG.JournalEntryPage.typeIcons[type]='fa-solid '+def.icon;
  foundry.applications.apps.DocumentSheetConfig.registerSheet(CONFIG.JournalEntryPage.documentClass,'crichtonis',RecordSheet,{types:[type],makeDefault:true,label:def.label});
 }
 Hooks.on('preCreateJournalEntry',(doc,data,opts,u)=>{if(u===game.user.id&&c(doc.pages).some(custom)&&(!game.user.isGM||!privateOwnership(doc.ownership,c(game.users))))return false});
 Hooks.on('preCreateJournalEntryPage',(p,data,opts,u)=>{if(u===game.user.id&&custom(p)&&(!game.user.isGM||!recordCanShare(p)))return false});
 Hooks.on('preUpdateJournalEntry',(doc,change,opts,u)=>{if(u===game.user.id&&c(doc.pages).some(custom)&&(!game.user.isGM||!privateOwnership(candidateOwnership(doc,change),c(game.users))))return false});
 Hooks.on('preUpdateJournalEntryPage',(p,change,opts,u)=>{if(u===game.user.id&&(custom(p)||Object.hasOwn(RECORD_TYPES,change.type))&&(!game.user.isGM||!recordCanShare(p,candidateOwnership(p,change))))return false});
}
async function openTool(tool){
 if(!activeWM())return;
 const paths={workbench:['./comet-workbench.mjs','workbenchDialog'],party:['./comet-party-service.mjs','openPartyManagement'],containers:['./comet-loot-market.mjs','manageContainers'],clocks:['./comet-campaign-service.mjs','trackerDialog'],wrap:['./comet-wm-workspace.mjs','openSessionSummary'],handout:['./comet-campaign-service.mjs','revealHandoutDialog'],market:['./comet-loot-market.mjs','manageVendors']};
 if(tool==='advancement')return (await import('./comet-advancement-service.mjs')).CometAdvancementService.dialog();
 const p=paths[tool];if(p){const m=await import(p[0]);return m[p[1]]()}
}
export async function createRecordDialog(actor=null){
 if(!activeWM())return;
 const v=await readForm('Create private campaign record','<form><label>Type<select name="type">'+Object.entries(RECORD_TYPES).map(([type,d])=>'<option value="'+type+'">'+e(d.label)+'</option>').join('')+'</select></label><label>Title<input name="title"></label><label>Linked source UUID<input name="source" value="'+e(actor?.uuid??'')+'"></label><p>Existing objects and receipts remain the authoritative records. No new Actors, items, clocks or maps are generated.</p></form>',['type','title','source']);
 if(!v?.title.trim()||!RECORD_TYPES[v.type])return;
 if(v.source&&!await fromUuid(v.source).catch(()=>null))throw Error('Linked source not found.');
 const j=await JournalEntry.create({name:v.title,ownership:{default:0},flags:{crichtonis:{cometJournalKind:'structuredRecord'}},pages:[]});if(!j)throw Error('Private record creation failed.');
 const [p]=await j.createEmbeddedDocuments('JournalEntryPage',[{name:v.title,type:v.type,ownership:{default:-1},system:{sourceUuid:v.source}}]);if(!p)throw Error('Page creation failed.');
 await editRecord(p);p.sheet.render(true);
}
async function editRecord(page){
 if(!activeWM()||!custom(page)||!recordCanShare(page))throw Error('Use a private WM record.');
 const fields={sourceUuid:'Source UUID',sourceReference:'Source reference',...RECORD_TYPES[page.type].fields,notes:'Private WM notes'};
 const vals=await readForm(page.name,'<form><div style="max-height:60vh;overflow:auto">'+Object.entries(fields).map(([k,label])=>'<label>'+e(label)+'<textarea name="'+k+'" rows="2">'+e(page.system[k]??'')+'</textarea></label>').join('')+'</div></form>',Object.keys(fields),'Save');
 if(!vals)return;if(vals.sourceUuid&&!await fromUuid(vals.sourceUuid).catch(()=>null))throw Error('Source UUID does not resolve.');
 await page.update(Object.fromEntries(Object.entries(vals).map(([k,v])=>['system.'+k,v])));page.sheet.render(true);
}
