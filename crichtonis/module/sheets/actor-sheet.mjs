const { HandlebarsApplicationMixin } = foundry.applications.api;
import { getActorAppearanceContext, captureControlledTokenAsIdentity, applyIdentity, deleteIdentity, saveStatusArtMappings, saveBackgroundImage } from '../ui/appearance-manager.mjs';

const ATTRIBUTE_ORDER = ["mind", "power", "resistance", "precision", "tact"];
const LIMB_ORDER = [
  ["head", "Head"],
  ["leftArm", "Left Arm"],
  ["rightArm", "Right Arm"],
  ["torso", "Torso"],
  ["leftLeg", "Left Leg"],
  ["rightLeg", "Right Leg"],
  ["handsFeet", "Hands / Feet"]
];

function isCybernetic(item) {
  if (!item || item.type !== "augmentation") return false;
  const s = item.system ?? {};
  const tags = (s.choiceTags ?? []).map(t => String(t).toLowerCase());
  const values = [s.subtype, s.selectionGroup, s.itemClass, s.category, item.name]
    .filter(Boolean)
    .map(v => String(v).toLowerCase());
  return tags.includes("cybernetic") || values.some(v => v.includes("cyber") || v.includes("implant") || v.includes("bionic"));
}


function parseWeight(value) {
  if (value == null) return 0;
  const match = String(value).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}



function coerceInt(value, fallback = 0) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function coerceNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeActorSystemData(system = {}) {
  const s = foundry.utils.deepClone(system ?? {});
  const set = foundry.utils.setProperty;
  const get = foundry.utils.getProperty;
  const intDefaults = {
    'attributes.mind': 3,
    'attributes.precision': 3,
    'attributes.tact': 3,
    'attributes.power': 3,
    'attributes.resistance': 3,
    'movement.speed': 60,
    'resources.tc': 0,
    'resources.rations': 0,
    'resources.water': 0,
    'survival.daysWithoutFood': 0,
    'survival.daysWithoutWater': 0,
    'combat.cover': 0,
    'creation.freeStatPoints': 0,
    'limbs.head.hp': 5,
    'limbs.leftArm.hp': 6,
    'limbs.rightArm.hp': 6,
    'limbs.torso.hp': 10,
    'limbs.leftLeg.hp': 6,
    'limbs.rightLeg.hp': 6,
    'limbs.handsFeet.hp': 3,
    'limbs.head.max': 5,
    'limbs.leftArm.max': 6,
    'limbs.rightArm.max': 6,
    'limbs.torso.max': 10,
    'limbs.leftLeg.max': 6,
    'limbs.rightLeg.max': 6,
    'limbs.handsFeet.max': 3
  };
  for (const [path, fallback] of Object.entries(intDefaults)) set(s, path, coerceInt(get(s, path), fallback));
  set(s, 'resources.corruption', coerceNumber(get(s, 'resources.corruption'), 0));
  return s;
}
function makeTrack(count, max = 12) {
  const safeCount = Number(count) || 0;
  return Array.from({ length: max }, (_, i) => ({
    index: i,
    filled: i < safeCount
  }));
}

export class CrichtonisActorSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ["crichtonis", "sheet", "actor"],
    position: { width: 1200, height: 980 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false }
  });

  static PARTS = {
    form: {
      template: "systems/crichtonis/templates/actor/character-sheet.hbs",
      root: true,
      scrollable: [".sheet-body", ".tab[data-tab=\"creation\"]"]
    }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const appearance = getActorAppearanceContext(this.actor);
    const safeSystem = sanitizeActorSystemData(this.actor.system ?? {});
    const grouped = this._groupItems();
    const featureItems = this.actor.items.filter(i => ["feat", "psypower", "condition", "society", "background", "species", "occupation"].includes(i.type));
    const cyberneticItems = this.actor.items.filter(i => isCybernetic(i));
    const augmentationItems = this.actor.items.filter(i => i.type === "augmentation" && !isCybernetic(i));
    const mutationItems = this.actor.items.filter(i => i.type === "mutation");
    const gearItems = this.actor.items.filter(i => ["gear", "weapon", "armor", "trinket", "gem", "mount", "vehicle"].includes(i.type));
    const combatItems = this.actor.items.filter(i => ["weapon", "armor", "mount", "vehicle"].includes(i.type));
    const ammoItems = this.actor.getAmmoItems?.() ?? this.actor.items.filter(i => i.type === "ammo");
    const freeformFeatures = Array.isArray(this.actor.system.freeformFeatures) ? this.actor.system.freeformFeatures : [];
    let active = this.tabGroups.primary ?? (safeSystem.creation?.finalized ? 'core' : 'creation');
    if (safeSystem.creation?.finalized && active === 'creation') active = 'core';
    this.tabGroups.primary = active;
    const inventoryItems = this.actor.items.filter(i => ["gear", "weapon", "armor", "trinket", "gem", "mount", "vehicle", "ammo", "augmentation", "mutation", "feat", "psypower"].includes(i.type));
    const rationItems = this.actor.getConsumableItems?.('ration') ?? [];
    const waterItems = this.actor.getConsumableItems?.('water') ?? [];
    const inventoryRows = inventoryItems.map(item => {
      const qty = Number(item.system?.quantity || 1);
      const eachWeight = parseWeight(item.system?.weight);
      return {
        item,
        id: item.id,
        name: item.name,
        type: item.type,
        quantity: qty,
        weight: item.system?.weight || '',
        eachWeight,
        totalWeight: eachWeight * qty,
        container: item.system?.container || 'Unsorted'
      };
    });
    const inventoryByContainer = Object.entries(inventoryRows.reduce((acc, row) => {
      const key = row.container || 'Unsorted';
      acc[key] ??= [];
      acc[key].push(row);
      return acc;
    }, {})).map(([name, rows]) => ({ name, rows, totalWeight: rows.reduce((n, r) => n + r.totalWeight, 0) }));
    const totalWeight = inventoryRows.reduce((n, r) => n + r.totalWeight, 0);
    const powerValue = Number(safeSystem.attributes?.power ?? 0);

    return {
      ...context,
      actor: this.actor,
      system: safeSystem,
      document: this.actor,
      itemsByType: grouped,
      cricData: game.crichtonis?.data ?? { origins: { skills: [] }, reference: { languages: [] } },
      buildWarnings: this.actor.getBuildWarnings(),
      activeTravelAsset: safeSystem.travel?.activeMountVehicleId ? this.actor.items.get(safeSystem.travel.activeMountVehicleId) : null,
      isGM: game.user?.isGM ?? false,
      activeStatuses: this.actor.getTrackedStatuses(),
      statusOptions: Array.from(CONFIG.statusEffects ?? []),
      appearance,
      backgroundStyle: appearance.backgroundImage ? `--cric-sheet-bg-image: url('${appearance.backgroundImage.replace(/'/g, "%27")}')` : '',
      customFields: this.actor.flags?.['custom-fields'] ?? this.actor.flags?.customFields ?? this.actor.flags?.['sir.sly.custom-fields'] ?? null,
      cssClass: ["cric-sheet", ...(this.options.classes ?? [])].join(" "),
      owner: this.isEditable,
      editable: this.isEditable,
      activeTab: active,
      attributeEntries: ATTRIBUTE_ORDER.map(key => ({ key, label: key.charAt(0).toUpperCase() + key.slice(1), value: this.actor.system.attributes?.[key] ?? 0 })),
      powerValue,
      powerTrack: makeTrack(powerValue),
      corruptionTrack: makeTrack(Math.round((safeSystem.resources?.corruption ?? 0))),
      featureItems,
      inventoryRows,
      inventoryByContainer,
      totalWeight,
      rationItems,
      waterItems,
      cyberneticItems,
      augmentationItems,
      mutationItems,
      gearItems,
      combatItems,
      freeformFeatures,
      ammoItems,
      creationFinalized: !!safeSystem.creation?.finalized,
      limbsForDisplay: LIMB_ORDER.map(([key, label]) => ({ key, label, ...(safeSystem.limbs?.[key] ?? {}) }))
    };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.setPosition({ width: this.position.width, height: this.position.height });
    this.#applyScrollMode();
    this.#activateTabs();
    this.#activateListeners();
  }



  #applyScrollMode() {
    const root = this.element;
    if (!root) return;
    const safeSystem = sanitizeActorSystemData(this.actor.system ?? {});
    const finalized = !!safeSystem.creation?.finalized;
    const windowContent = root.closest('.window-content') || root.parentElement;
    const body = root.querySelector(':scope > .sheet-body');
    const creation = root.querySelector(':scope > .sheet-body > .tab[data-tab="creation"]');
    const tabs = root.querySelector(':scope > .sheet-tabs');

    if (windowContent) {
      windowContent.style.display = 'block';
      windowContent.style.minHeight = '0';
      windowContent.style.height = '100%';
      windowContent.style.overflowX = 'hidden';
      windowContent.style.overflowY = finalized ? 'hidden' : 'auto';
      windowContent.style.position = 'relative';
    }

    if (tabs) {
      tabs.style.position = finalized ? '' : 'sticky';
      tabs.style.top = finalized ? '' : '0';
      tabs.style.zIndex = finalized ? '' : '5';
    }

    if (finalized) {
      root.style.display = 'flex';
      root.style.flexDirection = 'column';
      root.style.height = '100%';
      root.style.minHeight = '0';
      root.style.overflow = 'hidden';
      if (body) {
        body.style.display = 'block';
        body.style.flex = '1 1 auto';
        body.style.minHeight = '0';
        body.style.height = '0';
        body.style.maxHeight = 'none';
        body.style.overflowY = 'hidden';
        body.style.overflowX = 'hidden';
      }
      for (const tab of root.querySelectorAll(':scope > .sheet-body > .tab')) {
        const isActive = tab.dataset.tab === this.tabGroups.primary;
        tab.style.display = isActive ? 'block' : 'none';
        tab.hidden = !isActive;
        tab.style.height = '100%';
        tab.style.maxHeight = '100%';
        tab.style.minHeight = '0';
        tab.style.overflowY = isActive ? 'auto' : 'hidden';
        tab.style.overflowX = 'hidden';
        tab.style.paddingBottom = isActive ? '32px' : '';
        tab.style.webkitOverflowScrolling = 'touch';
      }
      if (creation) {
        creation.style.height = '';
        creation.style.maxHeight = '';
        creation.style.overflow = '';
        creation.style.paddingBottom = '';
      }
      return;
    }

    // Pre-finalization: use the whole window as the only scroll container.
    root.style.display = 'block';
    root.style.height = 'auto';
    root.style.minHeight = '100%';
    root.style.overflow = 'visible';
    if (body) {
      body.style.display = 'block';
      body.style.flex = '0 0 auto';
      body.style.minHeight = 'auto';
      body.style.height = 'auto';
      body.style.maxHeight = 'none';
      body.style.overflow = 'visible';
    }
    if (creation) {
      creation.style.display = 'block';
      creation.style.height = 'auto';
      creation.style.maxHeight = 'none';
      creation.style.minHeight = 'auto';
      creation.style.overflow = 'visible';
      creation.style.paddingBottom = '180px';
    }
  }

  _prepareSubmitData(updateData) {
    const data = super._prepareSubmitData(updateData);
    const fallback = sanitizeActorSystemData(this.actor.toObject().system ?? {});
    const submittedSystem = sanitizeActorSystemData(foundry.utils.getProperty(data, 'system') ?? {});
    foundry.utils.setProperty(
      data,
      'system',
      foundry.utils.mergeObject(fallback, submittedSystem, { inplace: false, insertKeys: true, insertValues: true, overwrite: true })
    );
    return data;
  }

  _groupItems() {
    const grouped = {};
    for (const item of this.actor.items) {
      grouped[item.type] ??= [];
      grouped[item.type].push(item);
    }
    return grouped;
  }

  #activateTabs() {
    const root = this.element;
    if (!root) return;
    const safeSystem = sanitizeActorSystemData(this.actor.system ?? {});
    let active = this.tabGroups.primary ?? (safeSystem.creation?.finalized ? 'core' : 'creation');
    if (safeSystem.creation?.finalized && active === 'creation') active = 'core';
    this.tabGroups.primary = active;

    for (const tab of root.querySelectorAll('.tab[data-group="primary"]')) {
      const isActive = tab.dataset.tab === active;
      tab.classList.toggle("active", isActive);
      tab.hidden = !isActive;
    }

    for (const nav of root.querySelectorAll('.sheet-tabs [data-tab]')) {
      const isActive = nav.dataset.tab === active;
      nav.classList.toggle("active", isActive);
      nav.addEventListener("click", ev => {
        ev.preventDefault();
        this.tabGroups.primary = ev.currentTarget.dataset.tab;
        this.#activateTabs();
      });
    }
  }

  #activateListeners() {
    const root = this.element;
    if (!root) return;
    const on = (selector, handler) => {
      for (const el of root.querySelectorAll(selector)) el.addEventListener("click", handler);
    };

    on(".cric-roll-attribute", async ev => {
      const attribute = ev.currentTarget.dataset.attribute;
      const difficulty = Number(ev.currentTarget.dataset.difficulty || 2);
      await this.actor.rollAttribute(attribute, { difficulty });
    });

    on(".cric-roll-skill", async ev => {
      const index = Number(ev.currentTarget.dataset.skillIndex);
      await this.actor.rollSkill(index, 2);
    });

    on(".cric-roll-weapon", async ev => {
      const itemId = ev.currentTarget.dataset.itemId;
      await this.actor.openAttackDialog(itemId);
    });

    on(".cric-apply-creation", async () => {
      await this.actor.applyCreationSelections({
        species: root.querySelector('[name="system.species"]')?.value ?? "",
        society: root.querySelector('[name="system.society"]')?.value ?? "",
        background: root.querySelector('[name="system.background"]')?.value ?? "",
        occupation: root.querySelector('[name="system.occupation"]')?.value ?? "",
        reset: true
      });
      this.render();
    });

    on(".cric-init-character", async () => { await this.actor.initializeNewCharacter(); this.render(); });
    on(".cric-clear-kits", async () => { await this.actor.clearKitItems(); this.render(); });
    on(".cric-finalize-creation", async () => { await this.actor.finalizeCreation(); this.tabGroups.primary = 'core'; this.render(); });
    on(".cric-reopen-creation", async () => { await this.actor.reopenCreation(); this.tabGroups.primary = 'creation'; this.render(); });
    on(".cric-recover-ammo", async ev => { await this.actor.recoverAmmo(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on(".cric-spend-free-stat", async ev => { await this.actor.spendFreeStat(ev.currentTarget.dataset.attribute, 1); this.render(); });
    on(".cric-resolve-choice", async ev => { await this.actor.resolvePendingChoice(Number(ev.currentTarget.dataset.choiceIndex)); this.render(); });

    on('.cric-capture-identity', async () => {
      const name = root.querySelector('[name="cric-new-identity-name"]')?.value?.trim() || '';
      await captureControlledTokenAsIdentity(this.actor, name);
      this.render();
    });
    on('.cric-apply-identity', async ev => { await applyIdentity(this.actor, ev.currentTarget.dataset.identityId); this.render(); });
    on('.cric-delete-identity', async ev => { await deleteIdentity(this.actor, ev.currentTarget.dataset.identityId); this.render(); });
    on('.cric-revert-identity', async () => { await applyIdentity(this.actor, ''); this.render(); });
    on('.cric-save-status-art', async () => {
      const mappings = {};
      for (const input of root.querySelectorAll('[data-status-art-id]')) mappings[input.dataset.statusArtId] = input.value?.trim() || '';
      await saveStatusArtMappings(this.actor, mappings);
      this.render();
    });
    on('.cric-set-background', async () => {
      new foundry.applications.apps.FilePicker.implementation({ type: 'imagevideo', current: this.actor.getFlag('crichtonis','appearance')?.backgroundImage || '', callback: async path => { await saveBackgroundImage(this.actor, path || ''); this.render(); } }).render(true);
    });
    on('.cric-clear-background', async () => { await saveBackgroundImage(this.actor, ''); this.render(); });

    on(".cric-add-skill", async () => {
      const skills = foundry.utils.deepClone(this.actor.system.skills ?? []);
      skills.push({ name: "New Skill", attribute: "mind", rank: 1 });
      await this.actor.update({ "system.skills": skills });
    });

    on(".cric-seed-skill-list", async () => {
      const skillRows = game.crichtonis?.data?.reference?.skillsTable ?? [];
      const skills = skillRows.slice(1).map(row => ({ name: row[0], attribute: "mind", rank: 0 }));
      await this.actor.update({ "system.skills": skills });
    });

    on(".cric-delete-skill", async ev => {
      const index = Number(ev.currentTarget.dataset.skillIndex);
      const skills = foundry.utils.deepClone(this.actor.system.skills ?? []);
      skills.splice(index, 1);
      await this.actor.update({ "system.skills": skills });
    });

    on(".cric-add-freeform-feature", async () => {
      const features = foundry.utils.deepClone(this.actor.system.freeformFeatures ?? []);
      features.push("New feature");
      await this.actor.update({ "system.freeformFeatures": features });
    });

    on(".cric-delete-freeform-feature", async ev => {
      const index = Number(ev.currentTarget.dataset.featureIndex);
      const features = foundry.utils.deepClone(this.actor.system.freeformFeatures ?? []);
      features.splice(index, 1);
      await this.actor.update({ "system.freeformFeatures": features });
    });

    on(".cric-consume-ration", async () => { await this.actor.consumeRation(); this.render(); });
    on(".cric-consume-water", async () => { await this.actor.consumeWater(); this.render(); });
    on(".cric-advance-day", async () => { await this.actor.advanceDay(); this.render(); });
    on(".cric-reset-combat-state", async () => { await this.actor.clearTemporaryCombatState(); this.render(); });
    on(".cric-roll-craft", async () => { await this.actor.rollCraftCheck(); });
    on(".cric-set-travel-asset", async ev => { await this.actor.setTravelAsset(ev.currentTarget.dataset.itemId); this.render(); });
    on(".cric-travel-action", async ev => { await this.actor.rollTravelAction(ev.currentTarget.dataset.itemId, ev.currentTarget.dataset.mode || "maneuver"); });

    on(".cric-set-power-corruption", async () => {
      const value = Number(root.querySelector('[name="cric-power-corruption-select"]')?.value || 0);
      await this.actor.update({ 'system.attributes.power': value, 'system.resources.corruption': value });
      this.render();
    });

    for (const el of root.querySelectorAll('.cric-container-field')) {
      el.addEventListener('change', async ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        await item.update({ 'system.container': ev.currentTarget.value || '' });
        this.render();
      });
    }

    on(".cric-assign-status", async () => {
      const statusId = root.querySelector('[name="cric-status-select"]')?.value;
      if (!statusId) return;
      await this.actor.setTrackedStatus(statusId, true);
      this.render();
    });

    on(".cric-toggle-status", async ev => {
      const statusId = ev.currentTarget.dataset.statusId;
      if (!statusId) return;
      await this.actor.toggleTrackedStatus(statusId);
      this.render();
    });

    for (const imgEl of root.querySelectorAll('img[data-edit="img"], .profile-img')) {
      imgEl.addEventListener('click', ev => {
        ev.preventDefault();
        new foundry.applications.apps.FilePicker.implementation({
          type: 'imagevideo',
          current: this.actor.img,
          callback: async path => {
            if (!path) return;
            await this.actor.update({ img: path });
            this.render();
          }
        }).render(true);
      });
    }

    for (const el of root.querySelectorAll(".item-edit")) {
      el.addEventListener("click", ev => {
        ev.preventDefault();
        this.actor.items.get(ev.currentTarget.dataset.itemId)?.sheet.render(true);
      });
    }

    on(".cric-item-create", async ev => {
      await this.actor.createEmbeddedDocuments("Item", [{ name: `New ${ev.currentTarget.dataset.type}`, type: ev.currentTarget.dataset.type }]);
    });
    on(".cric-item-delete", async ev => {
      await this.actor.deleteEmbeddedDocuments("Item", [ev.currentTarget.dataset.itemId]);
    });
  }

  async _onDropItem(event, data) {
    const itemDocumentClass = CONFIG.Item?.documentClass ?? getDocumentClass("Item");
    const itemData = await (itemDocumentClass.fromDropData?.(data) ?? Item.implementation.fromDropData(data));
    if (!itemData) return super._onDropItem(event, data);

    const plain = itemData.toObject ? itemData.toObject() : foundry.utils.deepClone(itemData);
    if (["society", "background", "species", "occupation"].includes(plain.type)) {
      const existing = this.actor.items.filter(i => i.type === plain.type).map(i => i.id);
      if (existing.length) await this.actor.deleteEmbeddedDocuments("Item", existing);
      const created = await this.actor.createEmbeddedDocuments("Item", [plain]);
      const chosen = {
        species: this.actor.system.species || "",
        society: this.actor.system.society || "",
        background: this.actor.system.background || "",
        occupation: this.actor.system.occupation || ""
      };
      if (plain.type === "species") chosen.species = plain.name;
      if (plain.type === "society") chosen.society = plain.name;
      if (plain.type === "background") chosen.background = plain.name;
      if (plain.type === "occupation") chosen.occupation = plain.name;
      await this.actor.applyCreationSelections({ ...chosen, reset: true });
      this.render(false);
      ui.notifications.info(`${this.actor.name}: applied ${plain.type} ${plain.name}.`);
      return created;
    }

    return super._onDropItem(event, data);
  }
}
