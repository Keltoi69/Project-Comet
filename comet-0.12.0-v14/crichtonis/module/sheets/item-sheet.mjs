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
    position: { width: 650, height: 520 },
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
    return ['mount','vehicle','gear','mountModule'].includes(type) && (this.item?.system?.controlledAsset?.enabled || /mount|vehicle|cart|drone|companion|beast|frame|glider|horse/i.test(this.item?.name || ''));
  }

  shouldShowLanguagePanel() {
    return this.item?.type === 'language' || /language|talk|kings|buzz|squamch|crystallin|mystongue/i.test(this.item?.name || '');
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
    if (this.item?.type === 'synapsearm') {
      const rare = foundry.utils.getProperty(data, 'system.synapsearm.rareGemIntegration') === true || foundry.utils.getProperty(data, 'system.rareGemIntegration') === true;
      foundry.utils.setProperty(data, 'system.synapsearm.rareGemIntegration', rare);
      foundry.utils.setProperty(data, 'system.rareGemIntegration', rare);
      if (!rare) foundry.utils.setProperty(data, 'system.gemSlots', 0);
    }
    return data;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const bg = getDocumentBackgroundImage(this.item);
    return {
      ...context,
      item: this.item,
      system: this.item.system,
      document: this.item,
      cssClass: ["cric-sheet", ...(this.options.classes ?? [])].join(" "),
      backgroundStyle: bg ? `--cric-sheet-bg-image: url('${bg.replace(/'/g, "%27")}')` : '',
      customFields: this.item.flags?.['custom-fields'] ?? this.item.flags?.customFields ?? this.item.flags?.['sir.sly.custom-fields'] ?? null,
      owner: this.isEditable,
      editable: this.isEditable,
      ammoOptions: this.item.actor ? this.item.actor.items.filter(i => i.type === 'ammo').map(i => ({ id: i.id, name: i.name, kind: i.system?.ammoKind || '' })) : [],
      isOwned: !!this.item.actor,
      hasGemSlots: Number(this.item.system?.gemSlots || 0) > 0,
      canRequestGemSlot: !!this.item.actor && this.showGemHostPanel,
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
      showGemHostPanel: ['weapon','armor','gear','tool','vehicle','mount','trinket','augmentation','synapsearm','mountModule'].includes(this.item.type),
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
          callback: async path => {
            await saveBackgroundImage(this.item, path || '');
            this.render();
          }
        }).render(true);
      });
    }
    for (const el of root.querySelectorAll('.cric-activate-item')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.activate?.({ actor: this.item.actor }); });
    }
    for (const el of root.querySelectorAll('.cric-use-consumable')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.useConsumable?.({ actor: this.item.actor }); });
    }

    for (const el of root.querySelectorAll('.cric-item-sheet-socket-gem')) {
      el.addEventListener('click', async ev => {
        ev.preventDefault();
        const actor = this.item.actor;
        if (!actor) return ui.notifications.warn('Only owned items can socket gems.');
        const gemId = root.querySelector('.cric-item-sheet-gem-select')?.value || '';
        if (!gemId) return ui.notifications.warn('Choose a gem to socket.');
        await actor.socketGem?.(this.item.id, gemId);
        this.render(false);
      });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-refresh-gems')) {
      el.addEventListener('click', async ev => {
        ev.preventDefault();
        await this.item.actor?.refreshGemSockets?.(this.item.id);
        this.render(false);
      });
    }

    for (const el of root.querySelectorAll('.cric-item-sheet-add-gem-slot')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.actor?.addGemSlot?.(this.item.id, 'universal'); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-repair-gem')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.actor?.repairGem?.(this.item.id, 1); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-install-spellbrand')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.actor?.installSpellbrand?.(this.item.id); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-use-print-plate')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.actor?.usePrintPlate?.(this.item.id); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-bond-synapsearm')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.actor?.bondSynapsearm?.(this.item.id); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-approve-pending')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.update({ 'system.approvalStatus': 'approved', 'system.disabled': false, 'system.creationPendingApproval': false, 'system.active': true }); await this.item.actor?.resolvePersistentApprovalForItem?.(this.item, 'approved'); await this.item.actor?.refreshGemSockets?.(); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-reject-pending')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.update({ 'system.approvalStatus': 'rejected', 'system.disabled': true, 'system.creationPendingApproval': true, 'system.active': false }); await this.item.actor?.resolvePersistentApprovalForItem?.(this.item, 'rejected'); await this.item.actor?.refreshGemSockets?.(); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-run-crafting-workflow')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.actor?.runCraftingWorkflow?.(this.item); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-oracle-workflow')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.actor?.runOracleManifestationWorkflow?.(this.item); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-install-synapse-rail')) {
      el.addEventListener('click', async ev => { ev.preventDefault(); await this.item.actor?.installSynapseRailComponent?.(this.item.id); this.render(false); });
    }
    for (const el of root.querySelectorAll('.cric-item-sheet-unsocket-gem')) {
      el.addEventListener('click', async ev => {
        ev.preventDefault();
        await this.item.actor?.unsocketGem?.(this.item.id, ev.currentTarget.dataset.gemId || '');
        this.render(false);
      });
    }
    for (const el of root.querySelectorAll('.cric-item-gem-socket-drop')) {
      el.addEventListener('dragover', ev => { ev.preventDefault(); ev.currentTarget.classList.add('is-drop-target'); });
      el.addEventListener('dragleave', ev => ev.currentTarget.classList.remove('is-drop-target'));
      el.addEventListener('drop', async ev => {
        ev.preventDefault();
        ev.currentTarget.classList.remove('is-drop-target');
        const actor = this.item.actor;
        if (!actor) return ui.notifications.warn('Only owned items can socket dropped gems.');
        let data = null;
        try { data = JSON.parse(ev.dataTransfer?.getData('text/plain') || '{}'); } catch (_) { data = null; }
        const dropped = data?.uuid ? await fromUuid(data.uuid).catch(() => null) : null;
        if (!dropped || dropped.type !== 'gem') return ui.notifications.warn('Drop a gem item to socket it.');
        let gem = dropped.parent?.id === actor.id ? dropped : null;
        if (!gem) {
          const gemData = dropped.toObject ? dropped.toObject() : foundry.utils.deepClone(dropped);
          delete gemData._id;
          [gem] = await actor.createEmbeddedDocuments('Item', [gemData]);
        }
        if (gem) await actor.socketGem?.(this.item.id, gem.id);
        this.render(false);
      });
    }

    if (this.item.actor && Number(this.item.system?.gemSlots || 0) > 0) {
      root.addEventListener('dragover', ev => { ev.preventDefault(); root.classList.add('is-drop-target'); });
      root.addEventListener('dragleave', () => root.classList.remove('is-drop-target'));
      root.addEventListener('drop', async ev => {
        root.classList.remove('is-drop-target');
        const raw = ev.dataTransfer?.getData('text/plain');
        if (!raw) return;
        let data = null;
        try { data = JSON.parse(raw); } catch (err) { return; }
        if (!data?.uuid) return;
        const dropped = await fromUuid(data.uuid).catch(() => null);
        if (dropped?.type !== 'gem') return;
        let gem = dropped.parent?.id === this.item.actor.id ? dropped : null;
        if (!gem) {
          const gemData = dropped.toObject ? dropped.toObject() : foundry.utils.deepClone(dropped);
          delete gemData._id;
          [gem] = await this.item.actor.createEmbeddedDocuments('Item', [gemData]);
        }
        if (gem) {
          await this.item.actor.socketGem?.(this.item.id, gem.id);
          this.render(false);
        }
      });
    }
    for (const el of root.querySelectorAll('.cric-validate-controlled-asset')) { el.addEventListener('click', ev => { ev.preventDefault(); const ca=this.item.system?.controlledAsset; if(!ca?.enabled) return ui.notifications.info('Controlled asset metadata is not enabled.'); if(!ca.actorType || !ca.actorTemplate?.subtype) return ui.notifications.warn('Controlled asset template needs actor type and subtype.'); ui.notifications.info('Controlled asset template has the required visible fields.'); }); }
    for (const el of root.querySelectorAll('.cric-clear-background')) {
      el.addEventListener('click', async ev => {
        ev.preventDefault();
        await saveBackgroundImage(this.item, '');
        this.render();
      });
    }
  }
}


export class CrichtonisLanguageItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','language','advanced']; }
}
export class CrichtonisGemItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','economy','sockets','activation','advanced']; }
}
export class CrichtonisControlledAssetItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','economy','controlled-asset','sockets','combat','advanced']; }
}
export class CrichtonisOriginItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','grants','advanced']; }
}
export class CrichtonisReferenceItemSheet extends CrichtonisItemSheet {
  getItemSheetTabs() { return ['core','advanced']; }
}
