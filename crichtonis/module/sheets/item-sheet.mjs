import {mk2Rail,gemSocketCapacity} from '../services/comet-v35-contract.mjs';
import {sheetAction} from '../utils/comet-sheet-action.mjs';
import {appearanceBackgroundStyle} from '../utils/comet-safe-markup.mjs';
import {abilityRoute} from '../services/comet-profile-engine.mjs';
import {sameActor} from '../services/comet-token-instances.mjs';
import { CometEquipmentService, ammoProfile, ammoReady } from '../services/comet-equipment-service.mjs';
import {
  CRIC_ATTACK_TYPES,
  CRIC_DAMAGE_TYPES,
  CRIC_TARGET_CLASSES,
  CRIC_TEMPLATE_SHAPES,
  CRIC_DEFENSE_TYPES,
  CRIC_LIMB_TARGETS
} from '../data/mechanics-taxonomy.mjs';
const { HandlebarsApplicationMixin } = foundry.applications.api;
import { getDocumentBackgroundImage, saveBackgroundImage } from '../ui/appearance-manager.mjs';

function csvArray(value) {
  if (Array.isArray(value)) return value.map(v => String(v).trim()).filter(Boolean);
  return String(value ?? '').split(',').map(v => v.trim()).filter(Boolean);
}

export class CrichtonisItemSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ["crichtonis", "sheet", "item"],
    position: { width: 760, height: 680 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false }
  });

  static PARTS = {
    form: {
      template: "systems/crichtonis/templates/item/item-sheet.hbs",
      root: true,
      scrollable: [".cric-panel"]
    }
  };


  getDefaultTab() { return 'core'; }

  getItemSheetTabs() {
    const tabs = ['core', 'economy'];
    const type = this.item?.type;
    const combatTypes = new Set(['weapon','armor','ammo','action','condition','synapsearm','vehicle','mount']);
    const activationTypes = new Set(['consumable','psypower','mutation','augmentation','toilerAffinity','spellbrand','printPlate','mountModule','action','synapsearm']);
    const socketTypes = new Set(['gem','weapon','armor','gear','tool','vehicle','mount','trinket','augmentation','synapsearm','mountModule']);
    if (combatTypes.has(type)) tabs.push('combat');
    if (activationTypes.has(type)) tabs.push('activation');
    if (socketTypes.has(type) || Number(this.item?.system?.gemSlots || 0) > 0) tabs.push('sockets');
    if (this.shouldShowControlledAssetPanel()) tabs.push('controlled-asset');
    if (this.shouldShowLanguagePanel()) tabs.push('language');
    if (['kit','species','society','background','occupation'].includes(type)) tabs.push('grants');
    if (game.user?.isGM || Number(game.user?.role ?? 0) >= Number(CONST?.USER_ROLES?.ASSISTANT ?? 3)) tabs.push('advanced');
    return Array.from(new Set(tabs));
  }

  getItemTabLabel(id) {
    return { core:'Core', economy:'Economy', combat:'Combat', activation:'Activation', sockets:'Sockets', 'controlled-asset':'Controlled Asset', language:'Language', grants:'Grants', advanced:'Advanced' }[id] || id;
  }

  shouldShowControlledAssetPanel() {
    const type = this.item?.type;
    if (['mount', 'vehicle', 'mountModule'].includes(type)) return true;
    return type === 'gear' && this.item?.system?.controlledAsset?.enabled === true;
  }

  shouldShowLanguagePanel() {
    return this.item?.type === 'language';
  }

  activateItemTabs(root = this.element) {
    if (!root) return;
    const available = Array.from(root.querySelectorAll('.cric-item-sheet-tabs [data-tab]')).map(el => el.dataset.tab).filter(Boolean);
    if (!available.length) return;
    if (!available.includes(this._activeTab)) this._activeTab = available[0];
    const active = this._activeTab;
    for (const nav of root.querySelectorAll('.cric-item-sheet-tabs [data-tab]')) nav.classList.toggle('active', nav.dataset.tab === active);
    for (const page of root.querySelectorAll('[data-group="primary"][data-tab]')) {
      if (page.closest('.cric-item-sheet-tabs')) continue;
      const show = page.dataset.tab === active;
      page.hidden = !show;
      page.classList.toggle('active', show);
      for(const field of page.querySelectorAll('input[name],select[name],textarea[name]')){
        if(!show&&!field.disabled){field.disabled=true;field.dataset.cometInactive='1';}
        else if(show&&field.dataset.cometInactive==='1'){field.disabled=false;delete field.dataset.cometInactive;}
      }
    }
    if (!game.user?.isGM && this.item.actor) {
      for (const el of root.querySelectorAll('input[name],select[name],textarea[name]')) {
        if (!['system.notes', 'system.equipped'].includes(el.name)) {
          el.disabled = true;
          delete el.dataset.cometInactive;
        }
      }
    }
    for (const nav of root.querySelectorAll('.cric-item-sheet-tabs [data-tab]')) {
      if (nav.dataset.cricTabsBound === '1') continue;
      nav.dataset.cricTabsBound = '1';
      nav.addEventListener('click', ev => {
        ev.preventDefault();
        this._activeTab = ev.currentTarget.dataset.tab || available[0];
        this.activateItemTabs(root);
      });
    }
  }

  _prepareSubmitData(event, form, formData, updateData={}) {
    const data = foundry.utils.deepClone(formData?.object ?? {});
    if (updateData && typeof updateData === 'object') foundry.utils.mergeObject(data, updateData, { inplace: true, overwrite: true });
    for (const path of ['system.gemSlotTypes', 'system.creationPromptTypes', 'system.compatibleSlots', 'system.grantedAbilities', 'system.embeddedGems', 'system.socketedGemEffects', 'system.choiceTags', 'system.installedModules', 'system.module.compatibleMounts', 'system.module.actionGrants', 'system.attackTypes', 'system.damageTypes', 'system.conditionNames', 'system.allowedLimbTargets', 'system.limbCoverage', 'system.targetTags', 'system.traversalTags', 'system.hardpointTypes', 'system.affinity.grantedAbilities', 'system.progression.grantedAbilities', 'system.progression.linkedItemIds', 'system.progression.linkedActionIds', 'system.combatProfile.damageTypes', 'system.combatProfile.allowedLimbs', 'system.combatProfile.targetTags', 'system.consumableData.conditionCures', 'system.consumableData.conditionApplies', 'system.consumableData.ingredientTags', 'system.resistDamageTypes', 'system.vulnerableDamageTypes', 'system.economy.scarcityTags', 'system.economy.currenciesAccepted', 'system.gemHost.contexts', 'system.gemHost.acceptedGemSizes']) {
      const value = foundry.utils.getProperty(data, path);
      if (value !== undefined) foundry.utils.setProperty(data, path, csvArray(value));
    }
    if (this.item?.type === 'synapsearm' && (foundry.utils.hasProperty(data,'system.synapsearm.rareGemIntegration')||foundry.utils.hasProperty(data,'system.rareGemIntegration'))) {
      const rare = foundry.utils.getProperty(data, 'system.synapsearm.rareGemIntegration') === true || foundry.utils.getProperty(data, 'system.rareGemIntegration') === true;
      foundry.utils.setProperty(data, 'system.synapsearm.rareGemIntegration', rare);
      foundry.utils.setProperty(data, 'system.rareGemIntegration', rare);
      if (mk2Rail(this.item)) {foundry.utils.setProperty(data, 'system.gemSlots', 1);foundry.utils.setProperty(data, 'system.synapsearm.rareGemIntegration', true);foundry.utils.setProperty(data, 'system.rareGemIntegration', true);}
      else if (!rare) foundry.utils.setProperty(data, 'system.gemSlots', 0);
    }
    if(!game.user?.isGM&&this.item.actor){
      const allowed=['system.notes','system.equipped'];
      const flat=foundry.utils.flattenObject(data);
      return Object.fromEntries(Object.entries(flat).filter(([k])=>allowed.includes(k)));
    }
    return data;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const bg = getDocumentBackgroundImage(this.item);
    const sourceReview=this.item.getFlag?.('crichtonis','cometSourceReview');
    const missing=sourceReview?.fields?.filter(field=>{const value=this.item.system?.[field];return value===undefined||value===null||['','n/a','none','[]','unknown','tbd','-'].includes(String(value).trim().toLowerCase())||(field==='damage'&&value===0);})??[];
    const showGemHostPanel = ['weapon','armor','gear','tool','vehicle','mount','trinket','augmentation','synapsearm','mountModule'].includes(this.item.type);
    return {
      ...context,
      item: this.item,
      cometRoute:abilityRoute(this.item,this.item.actor).route,
      cometMissingSourceFields:missing,
      cometProfileSource:abilityRoute(this.item,this.item.actor).source||this.item.system?.sourcePageRef||'Unverified source; WasteMaster review',
      cometAmmo:this.item.actor&&this.item.type==='weapon'&&this.item.system.consumesAmmo?{ready:ammoReady(this.item),capacity:ammoProfile(this.item)?.capacity??'Confirm with WM',linked:this.item.actor.getLinkedAmmoForWeapon?.(this.item)?.name??'Unlinked'}:null,
      cometWM:!!game.user?.isGM,
      cometOwnedEquipment:!!this.item.actor && ['weapon','armor','gear','ammo','gem','tool','mount','vehicle','mountModule','augmentation','synapsearm','spellbrand','printPlate','container','consumable'].includes(this.item.type),
      system: this.item.system,
      document: this.item,
      cssClass: ["cric-sheet", ...(this.options.classes ?? [])].join(" "),
      backgroundStyle: appearanceBackgroundStyle(bg),
      customFields: this.item.flags?.['custom-fields'] ?? this.item.flags?.customFields ?? this.item.flags?.['sir.sly.custom-fields'] ?? null,
      owner: this.isEditable,
      editable: this.isEditable,
      ammoOptions: this.item.actor ? this.item.actor.items.filter(i => i.type === 'ammo').map(i => ({ id: i.id, name: i.name, kind: i.system?.ammoKind || '' })) : [],
      isOwned: !!this.item.actor,
      hasGemSlots: gemSocketCapacity(this.item) > 0,
      canRequestGemSlot: !!this.item.actor && showGemHostPanel && this.item.type!=='synapsearm',
      gemSlotActionLabel: (game.user?.isGM || Number(game.user?.role ?? 0) >= Number(CONST?.USER_ROLES?.ASSISTANT ?? 3)) ? 'Add Gem Slot' : 'Request Gem Slot Addition',
      gemOptions: this.item.actor ? this.item.actor.items.filter(i => i.type === 'gem').map(i => ({ id: i.id, name: i.name, gemType: i.system?.gemType || '', gemSize: i.system?.gemSize || '' })) : [],
      socketedGems: this.item.actor ? (this.item.system?.embeddedGems ?? []).map(id => this.item.actor.items.get(id)).filter(Boolean).map(g => ({ id: g.id, name: g.name, effects: g.system?.grantedAbilities ?? [], powerLevel: g.system?.powerLevel ?? 0, corruption: g.system?.corruption ?? 0 })) : [],
      attackTypeOptions: CRIC_ATTACK_TYPES,
      damageTypeOptions: CRIC_DAMAGE_TYPES,
      targetClassOptions: CRIC_TARGET_CLASSES,
      templateShapeOptions: CRIC_TEMPLATE_SHAPES,
      defenseTypeOptions: CRIC_DEFENSE_TYPES,
      limbTargetOptions: CRIC_LIMB_TARGETS,
      recognitionTypeOptions: ['feat','mutation','augmentation','psypower','toilerAffinity','language','skill','weapon','armor','gear','trinket','gem','tool','container','consumable','material','mount','vehicle','mountModule','armorMod','action','kit'],
      recognitionGroupOptions: ['feat','mutation','augmentation','psypower','toilerAffinity','language','skill','weapon','armor','gear','trinket','relic','tech','magic','survival','gem','companion','mount','vehicle','tool','container','consumable','material','kit'],
      recognitionRequired: ['category','selectionGroup','itemClass','choiceTags','creationPromptTypes'],
      isAdvancedEditor: game.user?.isGM || Number(game.user?.role ?? 0) >= Number(CONST?.USER_ROLES?.ASSISTANT ?? 3),
      isSimpleItem: ['language','skill','reference','condition','service','kit','species','society','background','occupation'].includes(this.item.type),
      showControlledAssetPanel: this.shouldShowControlledAssetPanel(),
      showGemHostPanel,
      showLanguagePanel: this.shouldShowLanguagePanel(),
      activeTab: this._activeTab || this.getDefaultTab(),
      itemSheetTabs: this.getItemSheetTabs(),
      visibleItemTabs: this.getItemSheetTabs().map(id => ({ id, label: this.getItemTabLabel(id) })),
      requiresRecognition: ['weapon','armor','gear','ammo','feat','toilerAffinity','psypower','mutation','augmentation','mount','vehicle','trinket','gem','consumable','material','tool','container','mountModule','kit','language','service','action','armorMod','skill','spellbrand','printPlate','synapsearm'].includes(this.item.type)
    };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const root = this.element;
    if (!root) return;
    this.activateItemTabs(root);
    for (const el of root.querySelectorAll('.cric-set-background')) {
      el.addEventListener('click', ev => {
        ev.preventDefault();
        new foundry.applications.apps.FilePicker.implementation({
          type: 'imagevideo',
          current: getDocumentBackgroundImage(this.item),
          callback: sheetAction(this,'Set background',async path => {
            await saveBackgroundImage(this.item, path || '');
            await this.render();
          })
        }).render(true);
      });
    }
    for (const el of root.querySelectorAll('.cric-activate-item')) {
      el.addEventListener('click', sheetAction(this,'Activate item',async ev => {await this.item.activate?.({actor:this.item.actor});}));
    }
    for (const el of root.querySelectorAll('.cric-use-consumable')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.useConsumable?.({ actor: this.item.actor }); }));
    }

    for (const el of root.querySelectorAll('.cric-item-sheet-socket-gem')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => {
        ev.preventDefault();
        const actor = this.item.actor;
        if (!actor) return ui.notifications.warn('Only owned items can socket gems.');
        const gemId = root.querySelector('.cric-item-sheet-gem-select')?.value || '';
        if (!gemId) return ui.notifications.warn('Choose a gem to socket.');
        await actor.socketGem?.(this.item.id, gemId);
        await this.render(false);
      }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-refresh-gems')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => {
        ev.preventDefault();
        await this.item.actor?.refreshGemSockets?.(this.item.id);
        await this.render(false);
      }));
    }

    for (const el of root.querySelectorAll('.cric-item-sheet-add-gem-slot')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.addGemSlot?.(this.item.id, 'universal'); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-repair-gem')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.repairGem?.(this.item.id, 1); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-install-spellbrand')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.installSpellbrand?.(this.item.id); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-use-print-plate')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.usePrintPlate?.(this.item.id); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-bond-synapsearm')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.bondSynapsearm?.(this.item.id); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-unbond-synapsearm')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.unbondSynapsearm?.(this.item.id); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-open-bonded-actor')) {
      el.addEventListener('click', sheetAction(this,'Open bonded actor',async ev => {
        ev.preventDefault();
        const uuid = this.item.system?.synapsearm?.bondedActorUuid || '';
        const id = this.item.system?.synapsearm?.bondedActorId || '';
        const actor = (uuid ? await fromUuid(uuid).catch(() => null) : null) || (id ? game.actors?.get(id) : null) || this.item.actor || null;
        if (!actor) return ui.notifications.warn('Bonded actor could not be found.');
        actor.sheet?.render?.(true);
      }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-uninstall-rail')) {
      el.addEventListener('click', sheetAction(this,'Uninstall rail component',async ev => {
        ev.preventDefault();
        const componentId = ev.currentTarget.dataset.componentId || '';
        await this.item.actor?.uninstallSynapseRailComponent?.(componentId, this.item.id);
        await this.render(false);
      }));
    }
    for(const el of root.querySelectorAll('.comet-item-ammo'))el.addEventListener('click',sheetAction(this,'Item action',async ev =>{ev.preventDefault();const a=this.item.actor;if(!a)return;const fn=ev.currentTarget.dataset.operation;if(['reload','unload','configureAmmo'].includes(fn))await CometEquipmentService[fn](a,this.item);await this.render(false);}));
    for(const el of root.querySelectorAll('.comet-item-maintenance'))el.addEventListener('click',sheetAction(this,'Item action',async ev =>{ev.preventDefault();await CometEquipmentService.maintenance(this.item.actor,this.item);await this.render(false)}));
    for (const el of root.querySelectorAll('.cric-item-approve-pending')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); if(!game.user?.isGM)return; await this.item.update({ 'system.approvalStatus': 'approved', 'system.disabled': false, 'system.creationPendingApproval': false, 'system.active': true }); await this.item.actor?.resolvePersistentApprovalForItem?.(this.item, 'approved'); await this.item.actor?.refreshGemSockets?.(); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-reject-pending')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); if(!game.user?.isGM)return; await this.item.update({ 'system.approvalStatus': 'rejected', 'system.disabled': true, 'system.creationPendingApproval': true, 'system.active': false }); await this.item.actor?.resolvePersistentApprovalForItem?.(this.item, 'rejected'); await this.item.actor?.refreshGemSockets?.(); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-run-crafting-workflow')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.runCraftingWorkflow?.(this.item); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-oracle-workflow')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.runOracleManifestationWorkflow?.(this.item); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-install-synapse-rail')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => { ev.preventDefault(); await this.item.actor?.installSynapseRailComponent?.(this.item.id); await this.render(false); }));
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-unsocket-gem')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => {
        ev.preventDefault();
        await this.item.actor?.unsocketGem?.(this.item.id, ev.currentTarget.dataset.gemId || '');
        await this.render(false);
      }));
    }
    if(this.item.actor && gemSocketCapacity(this.item)>0){
      root.addEventListener('dragover',ev=>{ev.preventDefault()});
      root.addEventListener('drop',sheetAction(this,'Item action',async ev =>{
        ev.preventDefault();ev.stopPropagation();
        let data;try{data=JSON.parse(ev.dataTransfer?.getData('text/plain')??'{}')}catch{return}
        const gem=data?.uuid?await fromUuid(data.uuid).catch(()=>null):null;
        if(gem?.type!=='gem'||!sameActor(gem.parent,this.item.actor))return ui.notifications.warn('Only an already-owned Gem may be socketed; use an approved transfer first.');
        await this.item.actor.socketGem?.(this.item.id,gem.id);await this.render(false);
      }));
    }
    for (const el of root.querySelectorAll('.cric-validate-controlled-asset')) { el.addEventListener('click', ev => { ev.preventDefault(); const ca=this.item.system?.controlledAsset; if(!ca?.enabled) return ui.notifications.info('Controlled asset metadata is not enabled.'); if(!ca.actorType || !ca.actorTemplate?.subtype) return ui.notifications.warn('Controlled asset template needs actor type and subtype.'); ui.notifications.info('Controlled asset template has the required visible fields.'); }); }
    for (const el of root.querySelectorAll('.cric-clear-background')) {
      el.addEventListener('click', sheetAction(this,'Item action',async ev => {
        ev.preventDefault();
        await saveBackgroundImage(this.item, '');
        await this.render();
      }));
    }
  }
}


export class CrichtonisLanguageItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','language',...(game.user?.isGM?['advanced']:[])]; }
}
export class CrichtonisGemItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','economy','sockets','activation',...(game.user?.isGM?['advanced']:[])]; }
}
export class CrichtonisControlledAssetItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','economy','controlled-asset','sockets','combat',...(game.user?.isGM?['advanced']:[])]; }
}
export class CrichtonisOriginItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','grants',...(game.user?.isGM?['advanced']:[])]; }
}
export class CrichtonisReferenceItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core',...(this.item.type==='condition'?['combat']:[]),...(game.user?.isGM?['advanced']:[])]; }
}

export class CrichtonisWeaponItemSheet extends CrichtonisItemSheet {
 getItemSheetTabs(){return ['core','combat','economy',...(this.item.type==='ammo'?[]:['sockets']),...(game.user?.isGM?['advanced']:[])];}
}
export class CrichtonisAbilityItemSheet extends CrichtonisItemSheet {
 getItemSheetTabs(){return ['core','activation',...(this.item.type==='action'?['combat']:[]),...(this.item.type==='augmentation'?['sockets','economy']:[]),...(game.user?.isGM?['advanced']:[])];}
}
export class CrichtonisSupplyItemSheet extends CrichtonisItemSheet {
 getItemSheetTabs(){return ['core','economy',...(this.item.type==='consumable'?['activation']:[]),...(this.item.type==='tool'?['sockets']:[]),...(game.user?.isGM?['advanced']:[])];}
}
