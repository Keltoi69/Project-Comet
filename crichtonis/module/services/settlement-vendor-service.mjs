import {activeWM} from './comet-integrity.mjs';
import {multiplyDecimal,explicitValue} from './comet-inventory-transactions.mjs';
import { CricDialogV2 } from '../utils/dialog-v14.mjs';
import { CrichtonisApprovalService, canUseCrichtonisApprovalWorkflow } from './approval-service.mjs';

const MODULE_ID='crichtonis';
const CURRENCIES=['TC','water','rations','plumes','nibs','barter'];
const VENDOR_TYPES=['scavenger','medic','mechanic','spellbrand','food-water','caravan','black-market','relic-broker','gem-cutter','stable-master','transport','general-goods','service-only'];
const EXAMPLE_SETTLEMENTS=['Trade Towne','Dustwilds','Greenbelt','Cutburg','Bounties Peril','MacPhersons Refuge'];
const SALEABLE_TYPES=new Set(['weapon','armor','gear','tool','trinket','consumable','material','mount','vehicle','mountModule','augmentation','ammo','gem','container','synapsearm']);
function safeHtml(v=''){return foundry.utils.escapeHTML(String(v??''));}
function rootElement(html){return html?.querySelector?html:(html?.[0]??null);} 
function canEdit(){return canUseCrichtonisApprovalWorkflow(game.user);} 

class CrichtonisSettlementVendorSettingsMenu extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    id: 'crichtonis-settlement-vendor-settings-menu',
    classes: ['crichtonis', 'settlement-vendor-settings-menu'],
    window: {
      title: 'Settlement Vendor Tools',
      resizable: false
    },
    position: {
      width: 420,
      height: 'auto'
    }
  }, { inplace: false });

  async _renderHTML(context, options) {
    const section = document.createElement('section');
    section.className = 'cric-card cric-settlement-vendor-settings-menu';
    section.innerHTML = '<p>Opening Crichtonis settlement vendor settings...</p>';
    queueMicrotask(async () => {
      try {
        await CrichtonisSettlementVendorService.openSettingsDialog();
      } finally {
        this.close({ force: true });
      }
    });
    return section;
  }

  _replaceHTML(result, content, options) {
    content.replaceChildren(result);
  }
}
function normalizeSettlementCurrencies(value){if(Array.isArray(value))return value.map(v=>String(v||'').trim()).filter(Boolean);return String(value??'').split(/[,;|]+/).map(v=>v.trim()).filter(Boolean);}
function settlementData(doc){const merged=foundry.utils.mergeObject({enabled:false,settlementLanguage:'Trade Talk',vendorList:[],tradeRestrictions:'',currenciesAccepted:['TC','water','rations','barter'],currencyProfile:{waterWeight:1,tcWeight:1,rationsWeight:1,plumesWeight:1,nibsWeight:1,scarcityTags:[],notes:''},barterNotes:'',securityNotes:'',lawNotes:'',factionControl:'',availableServices:'',playerNotes:'',wmNotes:'',brokenVendorLinks:[]},doc?.getFlag?.(MODULE_ID,'settlement')??{},{inplace:false,insertKeys:true,overwrite:true});merged.currenciesAccepted=normalizeSettlementCurrencies(merged.currenciesAccepted);merged.vendorList=Array.isArray(merged.vendorList)?merged.vendorList:[];return merged;}
function vendorPayload(actor,type='general-goods'){return {actorUuid:actor.uuid,actorName:actor.name,vendorType:type,tradeRestrictions:actor.system?.vendor?.tradeRestrictions||'',currenciesAccepted:actor.system?.vendor?.currenciesAccepted?.length?actor.system.vendor.currenciesAccepted:['TC','barter'],notes:actor.system?.vendor?.notes||''};}
export class CrichtonisSettlementVendorService{
 static SALEABLE_TYPES=SALEABLE_TYPES; static CURRENCIES=CURRENCIES; static VENDOR_TYPES=VENDOR_TYPES; static _registered=false; static getSettlementData(doc){ return settlementData(doc); }
 static registerSettings(){
  game.settings.register(MODULE_ID,'settlementVendorsEnabled',{
    name:'Enable Settlement Vendor Journals',
    hint:'Adds Crichtonis settlement and vendor tools to marked settlement journals.',
    scope:'world',
    config:true,
    type:Boolean,
    default:true
  });
  game.settings.register(MODULE_ID,'settlementVendorConfig',{
    name:'Settlement Vendor Defaults',
    scope:'world',
    config:false,
    type:Object,
    default:{vendorTypes:VENDOR_TYPES,currencies:CURRENCIES,exampleSettlements:EXAMPLE_SETTLEMENTS}
  });
  game.settings.registerMenu(MODULE_ID,'settlementVendorMenu',{
    name:'Settlement Vendors',
    label:'Settlement Vendor Tools',
    hint:'GM/Assistant settlement vendor settings and reconciliation tools.',
    icon:'fas fa-store',
    type:CrichtonisSettlementVendorSettingsMenu,
    restricted:true
  });
}
 static register(){if(this._registered)return;this._registered=true;Hooks.on('renderJournalEntrySheet',(app,html)=>this.renderJournal(app,html));Hooks.on('renderJournalEntryPageSheet',(app,html)=>this.renderJournal(app,html));Hooks.on('renderApplicationV2',(app,element)=>{if(app?.document?.documentName==='JournalEntry')this.renderJournal(app,element);});}
 static isSettlementJournal(doc){return settlementData(doc).enabled===true;}
 static async markSettlement(doc){if(!activeWM())throw Error('Active WasteMaster only.');if(!doc){ui.notifications?.warn?.('Open or pass a JournalEntry to mark it as a settlement.');return null;} const data=settlementData(doc);data.enabled=true;await doc.setFlag(MODULE_ID,'settlement',data);ui.notifications?.info?.(`${doc.name} marked as a Crichtonis settlement journal.`);doc.sheet?.render?.(true);return data;}
 static renderJournal(app,html){if(!game.user?.isGM)return;if(app?.document?.pages?.some?.(p=>p.type==='settlement')||app?.document?.type==='settlement')return;if(!game.settings?.get?.(MODULE_ID,'settlementVendorsEnabled'))return;const doc=app?.document;if(!doc?.setFlag)return;const root=rootElement(html);if(!root||root.querySelector('.cric-settlement-vendor-tab'))return;const data=settlementData(doc);if(!data.enabled)return; const panel=document.createElement('section');panel.className='cric-settlement-vendor-tab cric-card cric-scroll-body';panel.innerHTML=this.renderSettlementPanel(doc,data);(root.querySelector('.journal-entry-content')||root.querySelector('.window-content')||root).append(panel);panel.querySelector('.cric-save-settlement-details')?.addEventListener('click',ev=>{ev.preventDefault();this.saveSettlementDetailsFromPanel(doc,panel);});panel.querySelector('.cric-add-selected-vendor')?.addEventListener('click',ev=>{ev.preventDefault();this.addSelectedVendor(doc);});panel.querySelector('.cric-reconcile-vendors')?.addEventListener('click',ev=>{ev.preventDefault();this.reconcileSettlementVendors(doc,{repair:true});});panel.querySelectorAll('[data-open-vendor]').forEach(btn=>btn.addEventListener('click',async ev=>{ev.preventDefault();const actor=await fromUuid(btn.dataset.openVendor).catch(()=>null);actor?.sheet?.render?.(true);}));panel.querySelectorAll('[data-remove-vendor]').forEach(btn=>btn.addEventListener('click',ev=>{ev.preventDefault();this.removeVendor(doc,btn.dataset.removeVendor);}));}
 static renderSettlementPanel(doc,data){const rows=(data.vendorList||[]).map(v=>`<tr><td><button type="button" data-open-vendor="${safeHtml(v.actorUuid)}">${safeHtml(v.actorName||v.actorUuid)}</button></td><td>${safeHtml(v.vendorType)}</td><td>${safeHtml((v.currenciesAccepted||[]).join(', '))}</td><td>${safeHtml(v.tradeRestrictions||'')}</td><td><button type="button" data-remove-vendor="${safeHtml(v.actorUuid)}">Remove</button></td></tr>`).join('')||'<tr><td colspan="5">No vendors linked.</td></tr>';return `<h2>Settlement Vendors</h2><div class="cric-grid-2"><label>Settlement Language <input name="flags.${MODULE_ID}.settlement.settlementLanguage" value="${safeHtml(data.settlementLanguage)}"></label><label>Currencies <input name="flags.${MODULE_ID}.settlement.currenciesAccepted" value="${safeHtml((data.currenciesAccepted||[]).join(', '))}"></label></div><label>Trade Restrictions<textarea name="flags.${MODULE_ID}.settlement.tradeRestrictions">${safeHtml(data.tradeRestrictions)}</textarea></label><label>Available Services<textarea name="flags.${MODULE_ID}.settlement.availableServices">${safeHtml(data.availableServices||'')}</textarea></label><label>Barter Notes<textarea name="flags.${MODULE_ID}.settlement.barterNotes">${safeHtml(data.barterNotes)}</textarea></label><label>Security / Law<textarea name="flags.${MODULE_ID}.settlement.securityNotes">${safeHtml(data.securityNotes||'')}</textarea></label><table class="cric-vendor-table"><thead><tr><th>Vendor</th><th>Type</th><th>Currency</th><th>Restrictions</th><th></th></tr></thead><tbody>${rows}</tbody></table><div class="cric-actions"><button type="button" class="cric-save-settlement-details">Save Settlement Details</button><button type="button" class="cric-add-selected-vendor">Add Selected/Open NPC Vendor</button><button type="button" class="cric-reconcile-vendors">Reconcile / Repair Links</button></div><p class="hint">Ordinary journals stay clean until marked as settlement journals.</p>`;}
 static async saveSettlementDetailsFromPanel(doc,panel){if(!activeWM())throw Error('Active WasteMaster only.');if(!doc?.setFlag||!panel)return null;const data=settlementData(doc);const field=(name)=>panel.querySelector(`[name="flags.${MODULE_ID}.settlement.${name}"]`)?.value ?? '';data.enabled=true;data.settlementLanguage=String(field('settlementLanguage')||data.settlementLanguage||'Trade Talk').trim();data.currenciesAccepted=normalizeSettlementCurrencies(field('currenciesAccepted')||data.currenciesAccepted);for(const key of ['tradeRestrictions','barterNotes','availableServices','securityNotes','lawNotes','factionControl','playerNotes','wmNotes'])data[key]=String(field(key)||data[key]||'').trim();await doc.setFlag(MODULE_ID,'settlement',data);ui.notifications?.info?.('Settlement details saved.');doc.sheet?.render?.(true);return data;}
 static async addSelectedVendor(doc){const actor=canvas?.tokens?.controlled?.[0]?.actor??Array.from(foundry.applications?.instances?.values?.()??[]).find(w=>w?.document?.documentName==='Actor')?.document;if(!actor){ui.notifications?.warn?.('Select a vendor token or open an NPC/vendor actor sheet first.');return null;}return this.addVendor(doc,actor);}
 static async addVendor(doc,actor,{vendorType=null}={}){if(!doc||!actor)return null;if(!activeWM())throw Error('Active WasteMaster only.');if(doc.pages?.some?.(p=>p.type==='settlement')||doc.type==='settlement')throw Error('Use the structured Settlement management page to link persistent vendors.');const data=settlementData(doc);data.enabled=true;const type=vendorType||actor.system?.vendor?.vendorType||'general-goods';const payload=vendorPayload(actor,type);data.vendorList=(data.vendorList||[]).filter(v=>v.actorUuid!==actor.uuid);data.vendorList.push(payload);await doc.setFlag(MODULE_ID,'settlement',data);await this.syncVendorActorToSettlement(actor,doc,{vendorType:type});doc.sheet?.render?.(true);return payload;}
 static async removeVendor(doc,actorUuid){if(!activeWM())throw Error('Active WasteMaster only.');const data=settlementData(doc);data.vendorList=(data.vendorList||[]).filter(v=>v.actorUuid!==actorUuid);await doc.setFlag(MODULE_ID,'settlement',data);const actor=await fromUuid(actorUuid).catch(()=>null);if(actor)await actor.update({'system.vendor.settlementJournalUuid':'','system.vendor.canonicalVendor':false});doc.sheet?.render?.(true);}
 static async syncVendorActorToSettlement(actor,doc,{vendorType=null}={}){if(!activeWM())throw Error('Active WasteMaster only.');if(!actor?.update||!doc?.uuid)return null;const sys=actor.system?.vendor??{};await actor.update({'system.vendor.enabled':true,'system.vendor.vendorType':vendorType||sys.vendorType||'general-goods','system.vendor.settlementJournalUuid':doc.uuid,'system.vendor.canonicalVendor':true,'system.vendor.currenciesAccepted':sys.currenciesAccepted?.length?sys.currenciesAccepted:['TC','barter']});return actor;}
 static async reconcileSettlementVendors(doc,{repair=false}={}){if(!activeWM())throw Error('Active WasteMaster only.');if(!doc){ui.notifications?.warn?.('Open or pass a settlement journal first.');return null;}const data=settlementData(doc);const broken=[];for(const v of data.vendorList||[]){const actor=await fromUuid(v.actorUuid).catch(()=>null);if(!actor){broken.push({actorUuid:v.actorUuid,reason:'Actor UUID could not be resolved'});continue;}if(repair)await this.syncVendorActorToSettlement(actor,doc,{vendorType:v.vendorType});}data.brokenVendorLinks=broken;await doc.setFlag(MODULE_ID,'settlement',data);ui.notifications?.info?.(`Settlement vendor reconciliation complete: ${broken.length} broken link(s).`);return{broken};}
 static openVendorSheetMode(actor){if(!actor?.update)return null;return actor.update({'system.vendor.enabled':true,'system.vendor.sheetMode':'vendor'}).then(()=>actor.sheet?.render?.(true));}
 static saleableVendorItems(actor){return Array.from(actor?.items??[]).filter(item=>SALEABLE_TYPES.has(item.type)&&item.system?.economy?.saleable!==false&&item.system?.referenceOnly!==true);}
 static groupVendorItems(actor){const goods=[],restricted=[];for(const item of this.saleableVendorItems(actor)){const row={item,valueTC:Number(item.system?.economy?.valueTC??item.system?.value??0),scarcityTags:item.system?.economy?.scarcityTags??[],restricted:!!item.system?.economy?.tradeRestrictions};(row.restricted?restricted:goods).push(row);}return{goods,restricted};}
 static barterQuote({vendor=null,item=null,settlement=null,baseValue=0}={}){const vendorSys=vendor?.system?.vendor??{},itemEco=item?.system?.economy??{},profile=settlement?settlementData(settlement):{};const price=item?explicitValue(item)||String(baseValue):String(baseValue);const buy=multiplyDecimal(price,vendorSys.buyModifier??itemEco.buyModifier??1),sell=multiplyDecimal(price,vendorSys.sellModifier??itemEco.sellModifier??1);const accepted=vendorSys.currenciesAccepted?.length?vendorSys.currenciesAccepted:(profile.currenciesAccepted??CURRENCIES);return {baseValueTC:Number(price),buyValueTC:Number(buy),sellValueTC:Number(sell),exactBuyTC:buy,exactSellTC:sell,currencyQuotes:Object.fromEntries(accepted.map(c=>[c,String(c).toLowerCase()==='tc'?buy:null])),acceptedCurrencies:accepted,scarcityTags:[...(vendorSys.scarcityTags??[]),...(itemEco.scarcityTags??[]),...(profile.scarcityTags??[])],notes:'D127/D145: exact TC valuation; physical denominations, barter and remainder require WM confirmation. '+(profile.barterNotes??'')};}
 static async openSettingsDialog(){if(!canEdit()){ui.notifications?.warn?.('Only GM/Assistant GM users can configure settlement vendors.');return null;}const cfg=game.settings.get(MODULE_ID,'settlementVendorConfig')??{};const content=`<form class="cric-vendor-settings"><label>Vendor Types<textarea name="vendorTypes">${safeHtml((cfg.vendorTypes||VENDOR_TYPES).join(', '))}</textarea></label><label>Currencies<textarea name="currencies">${safeHtml((cfg.currencies||CURRENCIES).join(', '))}</textarea></label><label>Example Settlements<textarea name="exampleSettlements">${safeHtml((cfg.exampleSettlements||EXAMPLE_SETTLEMENTS).join(', '))}</textarea></label><p class="hint">Assistant GMs submit changes to active GMs; full GMs apply immediately.</p></form>`;const data=await CricDialogV2.wait({window:{title:'Settlement Vendor Settings'},content,buttons:[{action:'save',label:game.user?.isGM?'Save':'Submit to GM',default:true,callback:(_event,button)=>{const form=button.form;const data={vendorTypes:(form?.querySelector('[name="vendorTypes"]')?.value||'').split(',').map(s=>s.trim()).filter(Boolean),currencies:(form?.querySelector('[name="currencies"]')?.value||'').split(',').map(s=>s.trim()).filter(Boolean),exampleSettlements:(form?.querySelector('[name="exampleSettlements"]')?.value||'').split(',').map(s=>s.trim()).filter(Boolean)};return data;}},{action:'cancel',label:'Cancel'}],rejectClose:false});if(!data||typeof data!=='object')return null;if(game.user?.isGM){if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');await game.settings.set(MODULE_ID,'settlementVendorConfig',data);ui.notifications?.info?.('Crichtonis settlement vendor settings updated.');return data;}return CrichtonisApprovalService.submitWorldSettingsRequest('settlementVendorConfig',data,{label:'Crichtonis Settlement Vendor Settings Change'});}
}


function getCrichtonisJournalEntrySheetClass() {
  if (
    globalThis.foundry &&
    foundry.applications &&
    foundry.applications.sheets &&
    foundry.applications.sheets.journal &&
    foundry.applications.sheets.journal.JournalEntrySheet
  ) {
    return foundry.applications.sheets.journal.JournalEntrySheet;
  }

  if (globalThis.JournalSheet) return globalThis.JournalSheet;
  if (globalThis.JournalEntrySheet) return globalThis.JournalEntrySheet;

  throw new Error('Crichtonis | No compatible JournalEntry sheet class found.');
}

const CrichtonisBaseJournalEntrySheet = getCrichtonisJournalEntrySheetClass();

export class CrichtonisSettlementJournalSheet extends CrichtonisBaseJournalEntrySheet {
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, { classes: ['crichtonis','sheet','settlement-journal'], position: { width: 760, height: 700 }, window: { resizable: true }, form: { submitOnChange: true, closeOnSubmit: false } });
  static PARTS = { form: { template: 'systems/crichtonis/templates/journal-settlement-sheet.hbs', root: true, scrollable: ['.cric-panel'] } };
  async _prepareContext(options) { const ctx = await super._prepareContext(options); const settlement = CrichtonisSettlementVendorService.getSettlementData(this.document); return { ...ctx, document: this.document, settlement, editable: this.isEditable }; }
  _prepareSubmitData(event, form, formData, updateData={}) { const data = foundry.utils.deepClone(formData?.object ?? {}); if(updateData&&typeof updateData==='object') foundry.utils.mergeObject(data, updateData, {inplace:true, overwrite:true}); const cur=foundry.utils.getProperty(data, 'flags.crichtonis.settlement.currenciesAccepted'); if(cur!==undefined) foundry.utils.setProperty(data, 'flags.crichtonis.settlement.currenciesAccepted', normalizeSettlementCurrencies(cur)); return data; }
  async _onRender(context, options) {
    await super._onRender(context, options);
    const root = this.element;
    this.activateSettlementTabs(root);
    root?.querySelector('.cric-save-settlement-sheet')?.addEventListener('click', async ev => { ev.preventDefault(); await this.saveSettlementFromSheet(root); });
    root?.querySelector('.cric-add-selected-vendor')?.addEventListener('click', ev => { ev.preventDefault(); CrichtonisSettlementVendorService.addSelectedVendor(this.document); });
    root?.querySelector('.cric-reconcile-vendors')?.addEventListener('click', ev => { ev.preventDefault(); CrichtonisSettlementVendorService.reconcileSettlementVendors(this.document, { repair: true }); });
    root?.querySelectorAll('[data-open-vendor]').forEach(btn => btn.addEventListener('click', async ev => { ev.preventDefault(); const actor = await fromUuid(btn.dataset.openVendor).catch(() => null); actor?.sheet?.render?.(true); }));
  }
  activateSettlementTabs(root=this.element){
    if(!root) return;
    const navs=Array.from(root.querySelectorAll('.sheet-tabs [data-tab]'));
    const pages=Array.from(root.querySelectorAll('.tab[data-group="primary"][data-tab]'));
    const available=navs.map(n=>n.dataset.tab).filter(Boolean);
    if(!available.length) return;
    this._activeTab = available.includes(this._activeTab) ? this._activeTab : available[0];
    for(const nav of navs){
      nav.classList.toggle('active', nav.dataset.tab===this._activeTab);
      if(nav.dataset.cricTabsBound==='1') continue;
      nav.dataset.cricTabsBound='1';
      nav.addEventListener('click', ev=>{ ev.preventDefault(); this._activeTab=ev.currentTarget.dataset.tab||available[0]; this.activateSettlementTabs(root); });
    }
    for(const page of pages){ const show=page.dataset.tab===this._activeTab; page.hidden=!show; page.classList.toggle('active', show); }
  }
  async saveSettlementFromSheet(root=this.element){
    const data = CrichtonisSettlementVendorService.getSettlementData(this.document);
    const field = (name) => root?.querySelector(`[name="flags.crichtonis.settlement.${name}"]`)?.value ?? '';
    data.enabled = true;
    data.settlementLanguage = String(field('settlementLanguage') || data.settlementLanguage || 'Trade Talk').trim();
    data.currenciesAccepted = String(field('currenciesAccepted') || '').split(/[,;|]+/).map(s=>s.trim()).filter(Boolean);
    for (const key of ['tradeRestrictions','barterNotes','availableServices','securityNotes','lawNotes','factionControl','playerNotes','wmNotes','linkedLocations']) data[key] = String(field(key) || data[key] || '').trim();
    await this.document.setFlag('crichtonis','settlement', data);
    ui.notifications?.info?.('Settlement details saved.');
    this.render(true);
    return data;
  }
}

