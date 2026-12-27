import { confirmCricDialog, CricDialogV2 } from '../utils/dialog-v14.mjs';
const { HandlebarsApplicationMixin } = foundry.applications.api;

function canEditFinalizedCrichtonisSheet(user = game.user) {
  const roles = CONST?.USER_ROLES ?? {};
  const assistantRole = Number(roles.ASSISTANT ?? roles.ASSISTANT_GAMEMASTER ?? 3);
  return !!user?.isGM || Number(user?.role ?? 0) >= assistantRole;
}
import { getActorAppearanceContext, captureControlledTokenAsIdentity, applyIdentity, deleteIdentity, saveStatusArtMappings, saveBackgroundImage } from '../ui/appearance-manager.mjs';
import { openCrichtonisCreationWizard } from './creation-wizard.mjs';
import { syncCrichtonisCreationGuide, closeCrichtonisCreationGuide } from './creation-guide.mjs';
import { CrichtonisSettlementVendorService } from '../services/settlement-vendor-service.mjs';
import { CrichtonisLanguageChatService } from '../services/language-chat-service.mjs';
import { CrichtonisControlledAssetService } from '../services/controlled-asset-service.mjs';
import { CrichtonisVehicleCombatService } from '../services/vehicle-combat-service.mjs';

const CREATION_PROMPT_IN_FLIGHT = new Set();
const ATTRIBUTE_ORDER = ["mind", "power", "resistance", "precision", "tact"];
const LIMB_DEFAULTS = {
  head: 5,
  leftArm: 6,
  rightArm: 6,
  torso: 10,
  leftLeg: 6,
  rightLeg: 6,
  handsFeet: 3, leftHand: 3, rightHand: 3, leftFoot: 3, rightFoot: 3
};

const LIMB_ORDER = [
  ["head", "Head"],
  ["leftArm", "Left Arm"],
  ["rightArm", "Right Arm"],
  ["torso", "Torso"],
  ["leftLeg", "Left Leg"],
  ["rightLeg", "Right Leg"],
  ["leftHand", "Left Hand"], ["rightHand", "Right Hand"], ["leftFoot", "Left Foot"], ["rightFoot", "Right Foot"]
];


function actorSheetChoiceEffectiveType(choice, fallback = 'gear') {
  const raw = String(choice?.category || choice?.type || fallback || 'gear').trim();
  const compact = raw.replace(/[\s_-]+/g, '').toLowerCase();
  const defaults = {
    item: 'gear', either: 'gear', mark: 'mark', kitreview: 'mark', attribute: 'attribute', stat: 'attribute', stats: 'attribute', freestat: 'attribute', freestatpoint: 'attribute'
  };
  const direct = defaults[raw] || defaults[raw.toLowerCase?.()] || defaults[compact];
  if (direct) return direct;
  if (/free\s*stat|attribute|stat\s*point/i.test(`${raw} ${choice?.text || ''}`)) return 'attribute';
  return fallback;
}

function isActorSheetOutstandingChoice(choice) {
  const type = actorSheetChoiceEffectiveType(choice);
  return type !== 'attribute' && type !== 'mark';
}

function actorSheetOutstandingChoices(actor) {
  return (actor?.system?.creation?.pendingChoices ?? []).filter(isActorSheetOutstandingChoice);
}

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

function getInventoryWeightSettings(actor) {
  const stored = actor.getFlag?.('crichtonis', 'inventoryWeights') ?? {};
  return {
    tc: Number(stored.tc ?? 0.02) || 0.02,
    ration: Number(stored.ration ?? 1) || 1,
    water: Number(stored.water ?? 2) || 2
  };
}

function inferWeightFromItemData(item, settings = {}) {
  const explicit = parseWeight(item?.system?.weight);
  if (explicit > 0) return explicit;

  const lower = [
    item?.name,
    item?.type,
    item?.system?.category,
    item?.system?.subtype,
    item?.system?.selectionGroup,
    item?.system?.itemClass,
    item?.system?.size
  ].filter(Boolean).map(v => String(v).toLowerCase()).join(' ');

  const size = String(item?.system?.size || '').toLowerCase();
  const sizeDefaults = { tiny: 0.25, small: 1, reg: 3, big: 8, massive: 20, gargantuian: 60, gargantuan: 60, 'run away': 200, runaway: 200 };

  if (item?.type === 'ammo') return 0.1;
  if (/ration|food|meal/.test(lower)) return Number(settings.ration || 1);
  if (/water|waterskin|canteen|drink/.test(lower)) return Number(settings.water || 2);
  if (item?.type === 'weapon') return /pistol|revolver|handgun|dagger|knife/.test(lower) ? 2 : /rifle|shotgun|spear|long\s*sword|crossbow/.test(lower) ? 5 : 3;
  if (item?.type === 'armor') return /light/.test(lower) ? 5 : /heavy|plate/.test(lower) ? 15 : 8;
  if (item?.type === 'trinket') return 0.25;
  if (item?.type === 'gem') {
    const gemSize = String(item?.system?.gemSize || size).toLowerCase();
    return ({ tiny: 0.05, small: 0.25, reg: 1, big: 4 })[gemSize] ?? 0.05;
  }
  if (item?.type === 'mount') return 0;
  if (item?.type === 'vehicle') return 0;
  if (size in sizeDefaults) return sizeDefaults[size];
  return item?.type === 'gear' ? 1 : 0;
}

function displayWeight(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}


function restoreFinalizedProtectedSubmitData(data, actor) {
  if (!actor?.system?.creation?.finalized || canEditFinalizedCrichtonisSheet(game.user)) return data;
  const source = actor.toObject();
  for (const path of [
    'name', 'img', 'system.species', 'system.society', 'system.background', 'system.occupation',
    'system.attributes', 'system.creation', 'system.languages', 'system.skills', 'system.freeformFeatures'
  ]) {
    if (foundry.utils.hasProperty(data, path)) foundry.utils.setProperty(data, path, foundry.utils.getProperty(source, path));
  }
  return data;
}


function isContainerCapableItem(item) {
  if (!item) return false;
  // Only true containers, carriers, vehicles, or items with explicit storage capacity should act as storage targets.
  return ["container", "mount", "vehicle"].includes(item.type) || parseWeight(item.system?.maxWeight) > 0;
}

function findContainerItem(actor, { id = '', name = '' } = {}) {
  const cleanId = String(id || '').trim();
  if (cleanId) {
    const byId = actor.items.get(cleanId);
    if (byId && isContainerCapableItem(byId)) return byId;
  }
  const cleanName = String(name || '').trim().toLowerCase();
  if (!cleanName) return null;
  return actor.items.find(i => isContainerCapableItem(i) && String(i.name || '').trim().toLowerCase() === cleanName) ?? null;
}

function containerTargetFromElement(actor, target) {
  if (!target || target.classList?.contains('cric-inventory-clear-drop')) return null;
  return findContainerItem(actor, { id: target.dataset.containerId || '', name: target.dataset.containerName || '' });
}

function itemCapacityWeight(itemOrData, settings) {
  return inferWeightFromItemData(itemOrData, settings) * Math.max(1, Number(itemOrData?.system?.quantity || 1));
}

function currentContainerContentsWeight(actor, containerItem, { excludeId = '' } = {}) {
  if (!containerItem) return 0;
  const settings = getInventoryWeightSettings(actor);
  const id = String(containerItem.id || '').trim();
  const name = String(containerItem.name || '').trim().toLowerCase();
  return actor.items.reduce((total, item) => {
    if (!item || item.id === id || item.id === excludeId) return total;
    const containerId = String(item.system?.containerId || '').trim();
    const containerName = String(item.system?.container || '').trim().toLowerCase();
    if (containerId === id || (!!name && containerName === name)) return total + itemCapacityWeight(item, settings);
    return total;
  }, 0);
}

function canStoreInContainer(actor, itemOrData, containerItem, { excludeId = '' } = {}) {
  if (!containerItem) return { ok: true, reason: '' };
  const movingId = String(itemOrData?.id || itemOrData?._id || '').trim();
  if (movingId && movingId === containerItem.id) return { ok: false, reason: 'A container cannot be stored inside itself.' };
  const max = parseWeight(containerItem.system?.maxWeight);
  if (max <= 0) return { ok: true, reason: '' };
  const settings = getInventoryWeightSettings(actor);
  const current = currentContainerContentsWeight(actor, containerItem, { excludeId: excludeId || movingId });
  const incoming = itemCapacityWeight(itemOrData, settings);
  const total = current + incoming;
  if (total > max + 0.0001) {
    return { ok: false, reason: `${containerItem.name} can hold ${displayWeight(max)} wt; current load ${displayWeight(current)} + item ${displayWeight(incoming)} would be ${displayWeight(total)}.` };
  }
  return { ok: true, reason: '' };
}

function isInstalledComponent(item) { return String(item?.system?.inventoryState || '').toLowerCase() === 'installed' || !!item?.system?.installedIn; }

function isStackableInventoryItem(item) {
  const system = item?.system ?? {};
  const type = String(item?.type || '').toLowerCase();
  const tags = Array.isArray(system.choiceTags) ? system.choiceTags.map(t => String(t).toLowerCase()) : [];
  const marker = [item?.name, type, system.category, system.subtype, system.selectionGroup, system.itemClass, ...tags].filter(Boolean).join(' ').toLowerCase();
  return type === 'consumable' || type === 'material' || type === 'ammo' || system.consumable === true || system.consumableData?.stackable === true || /\b(ration|rations|water|ammo|ammunition|rounds|fuel|dose|material|supply|supplies)\b/.test(marker);
}

async function moveActorItemToContainer(actor, item, containerItem) {
  if (!item) return false;
  const check = canStoreInContainer(actor, item, containerItem, { excludeId: item.id });
  if (!check.ok) {
    ui.notifications.warn(check.reason);
    return false;
  }
  await item.update({
    'system.container': containerItem?.name || '',
    'system.containerId': containerItem?.id || ''
  });
  await actor.syncDerivedMovement?.();
  return true;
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
    'movement.effectiveSpeed': 60,
    'movement.travelSpeed': 60,
    'movement.dodgeDistance': 30,
    'resources.tc': 0,
    'resources.currency.tc': 0,
    'resources.currency.plumes': 0,
    'resources.currency.nibs': 0,
    'resources.rations': 0,
    'resources.water': 0,
    'survival.daysWithoutFood': 0,
    'survival.daysWithoutWater': 0,
    'combat.cover': 0,
    'encumbrance.carriedWeight': 0,
    'encumbrance.capacity': 0,
    'encumbrance.penalty': 0,
    'encumbrance.mountVehicleCapacity': 0,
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
  const legacyTc = coerceInt(get(s, 'resources.tc'), 0);
  const currencyTc = coerceInt(get(s, 'resources.currency.tc'), legacyTc);
  set(s, 'resources.currency.tc', currencyTc);
  set(s, 'resources.currency.plumes', coerceInt(get(s, 'resources.currency.plumes'), 0));
  set(s, 'resources.currency.nibs', coerceInt(get(s, 'resources.currency.nibs'), 0));
  set(s, 'resources.tc', currencyTc);
  set(s, 'encumbrance.overburdened', !!get(s, 'encumbrance.overburdened'));
  for (const [limbKey, defaultMax] of Object.entries(LIMB_DEFAULTS)) {
    const maxPath = `limbs.${limbKey}.max`;
    const hpPath = `limbs.${limbKey}.hp`;
    const woundedPath = `limbs.${limbKey}.wounded`;
    const rawMax = coerceInt(get(s, maxPath), defaultMax);
    const rawHp = coerceInt(get(s, hpPath), rawMax);
    const brokenZero = rawMax <= 0 && rawHp <= 0;
    const max = brokenZero ? defaultMax : Math.max(0, rawMax);
    const hp = Math.min(Math.max(brokenZero ? max : rawHp, 0), max || Number.MAX_SAFE_INTEGER);
    set(s, maxPath, max);
    set(s, hpPath, hp);
    set(s, woundedPath, hp * 2 < max);
  }
  return s;
}

function normalizeSubmittedScalar(value, fallback = '') {
  if (Array.isArray(value)) {
    const parts = value.map(v => normalizeSubmittedScalar(v, '')).filter(v => v !== '');
    if (!parts.length) return fallback;
    return parts[parts.length - 1];
  }
  if (value == null) return fallback;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (!trimmed.includes(',')) return trimmed;
  const parts = trimmed.split(',').map(v => v.trim()).filter(Boolean);
  if (!parts.length) return fallback;
  const unique = [...new Set(parts)];
  return unique.length === 1 ? unique[0] : unique[unique.length - 1];
}

function normalizeCreationSubmitData(data, actor) {
  if (!data || typeof data !== 'object') return data;
  const fallbackSystem = sanitizeActorSystemData(actor?.toObject?.().system ?? actor?.system ?? {});
  data.name = normalizeSubmittedScalar(data.name, actor?.name ?? '');

  const scalarPaths = [
    'system.player',
    'system.species',
    'system.society',
    'system.background',
    'system.occupation',
    'system.faction',
    'system.communityWork',
    'system.faith.religion',
    'system.faith.deity',
    'system.faith.electronicGod',
    'system.faith.divineExpressionNotes'
  ];

  for (const path of scalarPaths) {
    const current = foundry.utils.getProperty(data, path);
    const fallback = foundry.utils.getProperty(fallbackSystem, path.replace(/^system\./, '')) ?? '';
    if (current !== undefined) {
      foundry.utils.setProperty(data, path, normalizeSubmittedScalar(current, fallback));
    }
  }

  return data;
}

function makeTrack(count, max = 12) {
  const safeCount = Number(count) || 0;
  return Array.from({ length: max }, (_, i) => ({
    index: i,
    filled: i < safeCount
  }));
}


function shouldSyncCreationAttributesForSheet(actor) {
  if (!actor || actor.type !== 'character' || !actor.syncCreationAttributesAndFreeStats) return false;
  const creation = actor.system?.creation ?? {};
  if (creation.step === 'manual') return false;
  const applied = actor.getFlag?.('crichtonis', 'creationAppliedSelections') ?? actor.flags?.crichtonis?.creationAppliedSelections ?? null;
  const hasWizardState = !!creation.kitResolutionComplete || !!applied || ['packageStatMods','grantedStatPoints','spentStatPoints','spentGrantedStatPoints'].some(path => ATTRIBUTE_ORDER.some(key => Number(creation?.[path]?.[key] || 0)));
  return hasWizardState;
}

export class CrichtonisActorSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ["crichtonis", "sheet", "actor"],
    position: { width: 1280, height: 980 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false }
  });

  static PARTS = {
    form: {
      template: "systems/crichtonis/templates/actor/character-sheet.hbs",
      root: true,
      scrollable: []
    }
  };

  getSheetTabs(state = {}) {
    const tabs = [
      { id: 'character-sheet', label: this.actor.type === 'character' ? 'Overview' : 'Core' },
      { id: 'gear-body', label: 'Gear & Body' },
      { id: 'inventory', label: 'Inventory / Cargo' }
    ];
    if (state.hasPsyPowers) tabs.push({ id: 'psy', label: 'Psy' });
    if (state.hasMutations) tabs.push({ id: 'mutations', label: 'Mutations' });
    if (state.hasAugments) tabs.push({ id: 'augments', label: 'Augments' });
    if (state.hasGemsOrSockets) tabs.push({ id: 'gems', label: 'Gems & Sockets' });
    if (state.hasCompanionsOrVehicles) tabs.push({ id: 'companions-vehicles', label: 'Companions & Vehicles' });
    tabs.push({ id: 'combat', label: 'Actions & Combat' });
    if (state.vendorEnabled) tabs.push({ id: 'vendor', label: 'Vendor' });
    tabs.push({ id: 'notes', label: 'Notes' });
    return tabs;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    if (shouldSyncCreationAttributesForSheet(this.actor)) {
      try {
        await this.actor.syncCreationAttributesAndFreeStats?.({ includeItems: true, resetSpent: false });
      } catch (err) {
        console.warn('Crichtonis | Actor sheet could not synchronize creation attributes before rendering.', err);
      }
    }
    const appearance = getActorAppearanceContext(this.actor);
    const safeSystem = sanitizeActorSystemData(this.actor.system ?? {});
    safeSystem.languages = this.actor.knownLanguageNames?.() ?? safeSystem.languages ?? [];
    const grouped = this._groupItems();
    const featureItems = this.actor.items.filter(i => ["feat", "psypower", "condition", "society", "background", "species", "occupation", "mutation", "augmentation", "toilerAffinity", "language", "skill", "action", "kit", "reference", "spellbrand", "printPlate", "synapsearm"].includes(i.type));
    const cyberneticItems = this.actor.items.filter(i => isCybernetic(i));
    const augmentationItems = this.actor.items.filter(i => i.type === "augmentation" && !isCybernetic(i));
    const mutationItems = this.actor.items.filter(i => i.type === "mutation");
    const toilerAffinityItems = this.actor.getToilerAffinityItems?.() ?? this.actor.items.filter(i => i.type === "toilerAffinity");
    const tieredPackageItems = this.actor.getProgressionItems?.() ?? this.actor.items.filter(i => ["mutation", "augmentation", "psypower", "toilerAffinity"].includes(i.type));
    const gearItems = this.actor.items.filter(i => ["gear", "weapon", "armor", "trinket", "gem", "mount", "vehicle", "ammo", "consumable", "material", "tool", "container", "mountModule", "armorMod", "spellbrand", "printPlate", "synapsearm"].includes(i.type) && !isInstalledComponent(i));
    const baseCombatItems = this.actor.items.filter(i => ["weapon", "armor", "mount", "vehicle", "mountModule", "armorMod", "action", "spellbrand", "printPlate", "synapsearm"].includes(i.type));
    const ammoItems = this.actor.getAmmoItems?.() ?? this.actor.items.filter(i => i.type === "ammo");
    const freeformFeatures = Array.isArray(this.actor.system.freeformFeatures) ? this.actor.system.freeformFeatures : [];
    let active = this.tabGroups.primary ?? (safeSystem.creation?.finalized ? 'character-sheet' : 'creation');
    if (safeSystem.creation?.finalized && ['creation', 'core'].includes(active)) active = 'character-sheet';
    this.tabGroups.primary = active;
    const inventoryItems = this.actor.items.filter(i => ["gear", "weapon", "armor", "trinket", "gem", "mount", "vehicle", "ammo", "augmentation", "mutation", "feat", "psypower", "condition", "consumable", "material", "tool", "container", "mountModule", "kit", "language", "skill", "action", "armorMod", "reference", "spellbrand", "printPlate", "synapsearm", "species", "society", "background", "occupation"].includes(i.type) && !isInstalledComponent(i));
    const rationItems = (this.actor.getConsumableItems?.('ration') ?? []).map(item => ({
      item,
      id: item.id,
      name: item.name,
      quantity: Number(item.system?.quantity || 0),
      container: item.system?.container || 'Unsorted',
      weightDisplay: displayWeight(inferWeightFromItemData(item, getInventoryWeightSettings(this.actor))),
      rawWeight: item.system?.weight || ''
    }));
    const waterItems = (this.actor.getConsumableItems?.('water') ?? []).map(item => ({
      item,
      id: item.id,
      name: item.name,
      quantity: Number(item.system?.quantity || 0),
      container: item.system?.container || 'Unsorted',
      weightDisplay: displayWeight(inferWeightFromItemData(item, getInventoryWeightSettings(this.actor))),
      rawWeight: item.system?.weight || ''
    }));
    const weightSettings = getInventoryWeightSettings(this.actor);
    const inventoryRows = inventoryItems.map(item => {
      const qty = Number(item.system?.quantity || 1);
      const eachWeight = inferWeightFromItemData(item, weightSettings);
      const explicitWeight = parseWeight(item.system?.weight);
      const maxWeight = parseWeight(item.system?.maxWeight);
      return {
        item,
        id: item.id,
        name: item.name,
        type: item.type,
        quantity: qty,
        canSplitStack: isStackableInventoryItem(item) && qty > 1,
        weight: item.system?.weight || '',
        maxWeightValue: item.system?.maxWeight || '',
        maxWeight,
        eachWeight,
        explicitWeight,
        usesInferredWeight: explicitWeight <= 0 && eachWeight > 0,
        eachWeightDisplay: displayWeight(eachWeight),
        totalWeight: eachWeight * qty,
        totalWeightDisplay: displayWeight(eachWeight * qty),
        container: item.system?.container || 'Unsorted',
        containerId: item.system?.containerId || '',
        storageSort: Number(item.system?.storageSort || 0),
        isContainerCandidate: isContainerCapableItem(item),
        containedWeight: 0,
        containedWeightDisplay: '0',
        overburdened: false,
        hasGemSlots: Number(item.system?.gemSlots || 0) > 0,
        socketedGemSummary: item.system?.socketedGemSummary || '',
        socketedGemEffects: item.system?.socketedGemEffects ?? [],
        controlledAssetKind: CrichtonisControlledAssetService.controlledKindForItem(item),
        controlledActorUuid: item.system?.controlledAsset?.actorUuid || item.getFlag?.('crichtonis', 'controlledActorUuid') || '',
        hasControlledAsset: CrichtonisControlledAssetService.isControlledAssetItem(item),
        socketedGems: (item.system?.embeddedGems ?? []).map(id => this.actor.items.get(id)).filter(Boolean).map(g => ({ id: g.id, name: g.name, effects: g.system?.grantedAbilities ?? [], powerLevel: g.system?.powerLevel ?? 0, corruption: g.system?.corruption ?? 0 }))
      };
    });
    const currency = safeSystem.resources?.currency ?? { tc: safeSystem.resources?.tc ?? 0, plumes: 0, nibs: 0 };
    const tcWeight = Number(currency.tc || 0) * Number(weightSettings.tc || 0);
    const plumesWeight = Number(currency.plumes || 0) * 0.01;
    const nibsWeight = Number(currency.nibs || 0) * 0.005;
    const currencyWeight = tcWeight + plumesWeight + nibsWeight;
    const rowById = new Map(inventoryRows.map(row => [row.id, row]));
    const rowByName = new Map(inventoryRows.map(row => [row.name, row]));
    const containerRowByKey = new Map();
    for (const row of inventoryRows) {
      if (!row.isContainerCandidate) continue;
      containerRowByKey.set(`id:${row.id}`, row);
      containerRowByKey.set(`name:${row.name}`, row);
    }
    const groupedInventory = inventoryRows.reduce((acc, row) => {
      const key = row.containerId && rowById.has(row.containerId) ? `id:${row.containerId}` : `name:${row.container || 'Unsorted'}`;
      acc[key] ??= [];
      acc[key].push(row);
      return acc;
    }, {});
    const inventoryByContainer = Object.entries(groupedInventory).map(([key, rows]) => {
      rows.sort((a, b) => (Number(a.storageSort || 0) - Number(b.storageSort || 0)) || String(a.name).localeCompare(String(b.name)));
      const containerItem = containerRowByKey.get(key) ?? null;
      const name = containerItem?.name ?? key.replace(/^name:/, '').replace(/^id:/, 'Container');
      const contentsWeight = rows.reduce((n, r) => n + r.totalWeight, 0);
      const totalWeight = contentsWeight + (containerItem ? containerItem.totalWeight : 0);
      const maxWeight = containerItem?.maxWeight ?? 0;
      const overburdened = !!containerItem && maxWeight > 0 && contentsWeight > maxWeight;
      if (containerItem) {
        containerItem.containedWeight = contentsWeight;
        containerItem.containedWeightDisplay = displayWeight(contentsWeight);
        containerItem.overburdened = overburdened;
      }
      return {
        name,
        rows,
        containerItemId: containerItem?.id ?? '',
        contentsWeight,
        contentsWeightDisplay: displayWeight(contentsWeight),
        totalWeight,
        totalWeightDisplay: displayWeight(totalWeight),
        maxWeight,
        maxWeightDisplay: displayWeight(maxWeight),
        overburdened,
        hasContainerItem: !!containerItem
      };
    }).sort((a, b) => (a.name === 'Unsorted' ? -1 : b.name === 'Unsorted' ? 1 : a.name.localeCompare(b.name)));
    const combatItems = baseCombatItems.map(item => {
      const row = rowByName.get(item.name);
      return {
        ...item,
        overburdened: !!row?.overburdened,
        containedWeightDisplay: row?.containedWeightDisplay ?? '0',
        maxWeightDisplay: row?.maxWeight ? displayWeight(row.maxWeight) : ''
      };
    });
    const inventoryItemWeight = inventoryRows.reduce((n, r) => n + r.totalWeight, 0);
    const totalWeight = inventoryItemWeight + currencyWeight;
    const powerValue = Number(safeSystem.resources?.dynamicPower ?? safeSystem.resources?.power ?? 0);
    const corruptionValue = Number(safeSystem.resources?.corruption ?? 0);
    const skillPointTotal = this.actor.creationSkillPointTotal?.() ?? (safeSystem.skills ?? []).reduce((n, s) => n + Number(s.rank || 0), 0);
    const skillPointRemaining = Math.max(0, 10 - skillPointTotal);
    const skillSuggestions = this.actor.suggestCreationSkills?.() ?? [];
    const conditionalToggles = (this.actor.getConditionalBuildToggles?.() ?? []).map(toggle => ({ ...toggle, disabled: !safeSystem.creation?.finalized && !toggle.passive }));
    const vendorTypes = CrichtonisSettlementVendorService.vendorTypes?.() ?? [];
    const vendorCurrencies = CrichtonisSettlementVendorService.currencies?.() ?? ['TC','water','rations','plumes','nibs','barter'];
    const languageOptions = CrichtonisLanguageChatService.options?.() ?? [];
    const saleableVendorTypes = new Set(['gear','weapon','armor','ammo','consumable','material','tool','container','trinket','gem','augmentation','mount','vehicle','mountModule','spellbrand','printPlate','synapsearm']);
    const vendorInventoryRows = inventoryRows
      .filter(row => saleableVendorTypes.has(row.type))
      .filter(row => row.item?.system?.referenceOnly !== true && row.item?.system?.creationSearchableScope !== 'gmReferenceOnly')
      .map(row => ({
        ...row,
        valueTC: row.item?.system?.economy?.valueTC ?? row.item?.system?.value ?? '',
        scarcityTags: row.item?.system?.economy?.scarcityTags ?? [],
        currenciesAccepted: row.item?.system?.economy?.currenciesAccepted ?? [],
        stockRole: row.item?.system?.economy?.stockRole ?? 'goods',
        tradeRestrictions: row.item?.system?.economy?.tradeRestrictions ?? ''
      }));
    const vendorGoodsRows = vendorInventoryRows.filter(row => !/service|restricted|black/i.test(String(row.stockRole || row.tradeRestrictions || '')));
    const vendorRestrictedRows = vendorInventoryRows.filter(row => /restricted|black|contraband/i.test(String(row.stockRole || row.tradeRestrictions || '')));
    const controlledAssetRows = inventoryRows
      .filter(row => CrichtonisControlledAssetService.isControlledAssetItem(row.item))
      .map(row => ({
        ...row,
        kind: CrichtonisControlledAssetService.controlledKindForItem(row.item),
        actorUuid: row.item?.system?.controlledAsset?.actorUuid || row.item?.getFlag?.('crichtonis', 'controlledActorUuid') || '',
        actorType: row.item?.system?.controlledAsset?.actorType || '',
        actorName: row.item?.system?.controlledAsset?.actorUuid ? row.item?.system?.controlledAsset?.sourceItemName || row.name : '',
        linkStatus: row.item?.system?.controlledAsset?.actorUuid ? 'linked' : 'needs-sheet'
      }));
    const hasPsyPowers = featureItems.some(i => i.type === 'psypower');
    const hasMutations = featureItems.some(i => i.type === 'mutation');
    const hasAugments = featureItems.some(i => i.type === 'augmentation' || i.type === 'synapsearm' || isCybernetic(i));
    const hasPsyOrMutations = tieredPackageItems.length > 0 || hasPsyPowers || hasMutations || hasAugments || featureItems.some(i => ['toilerAffinity'].includes(i.type));
    const hasGemsOrSockets = inventoryRows.some(row => row.type === 'gem' || row.hasGemSlots || row.socketedGemSummary) || featureItems.some(i => i.type === 'toilerAffinity');
    const hasCompanionsOrVehicles = controlledAssetRows.length > 0;
    const sheetTabs = this.getSheetTabs({
      hasPsyPowers,
      hasMutations,
      hasAugments,
      hasPsyOrMutations,
      hasGemsOrSockets,
      hasCompanionsOrVehicles,
      vendorEnabled: !!safeSystem.vendor?.enabled
    });
    if (!sheetTabs.some(t => t.id === active)) {
      active = sheetTabs[0]?.id ?? 'character-sheet';
      this.tabGroups.primary = active;
    }

    const durabilityProfile = this.#durabilityProfileForActor(safeSystem);
    const durabilityRows = (durabilityProfile.rows ?? LIMB_ORDER).map(([key, label]) => ({ key, label, ...(safeSystem.limbs?.[key] ?? {}) }));
    const cargoStats = this.#cargoStatsForActor(safeSystem, totalWeight);
    const assetGemRows = inventoryRows.filter(row => row.type === 'gem' || row.hasGemSlots || row.socketedGemSummary || row.item?.system?.gemSlots > 0);
    const moduleRows = inventoryRows.filter(row => ['mountModule','armorMod','tool','gem','vehicle'].includes(row.type) || /module|hardpoint|upgrade|socket/i.test(String(row.name || row.item?.system?.category || row.item?.system?.subtype || '')));
    const companionSubtype = String(safeSystem.companionType || safeSystem.asset?.subtype || '').toLowerCase();
    const assetSubtypeOptions = [
      { id: 'animal', label: 'Animal / Beast' },
      { id: 'robot-drone', label: 'Robot / Drone' },
      { id: 'golem', label: 'Golem / Magical Construct' },
      { id: 'bonded-mount', label: 'Bonded Mount' },
      { id: 'pack-animal', label: 'Pack Animal' }
    ];
    const companionSubtypeTemplate = /robot|drone/.test(companionSubtype) ? 'robot-drone' : /golem|construct|magical/.test(companionSubtype) ? 'golem' : /bond|symbiant|mount|thunderhorse/.test(companionSubtype) ? 'bonded-mount' : /pack|haul|cargo/.test(companionSubtype) ? 'pack-animal' : 'animal';
    const linkedOwnerRules = await this.#linkedOwnerRuleContext(safeSystem);
    const vehicleActionCards = this.actor.type === 'vehicle' ? CrichtonisVehicleCombatService.actionDefinitions(this.actor) : [];
    const communicationLanguagesDisplay = Array.isArray(safeSystem.communication?.knownLanguages) ? safeSystem.communication.knownLanguages.join(', ') : String(safeSystem.communication?.knownLanguages || '');
    const gemContextEffects = this.#gemContextEffectsForActor(safeSystem, assetGemRows);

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
      conditionClocks: safeSystem.conditionClocks ?? [],
      concentrationEffects: this.actor.effects.filter(e => e.flags?.crichtonis?.concentration).map(e => ({ id: e.id, name: e.name, itemName: e.flags?.crichtonis?.itemName || e.name, sustain: e.flags?.crichtonis?.sustain || '', duration: e.flags?.crichtonis?.duration || '' })),
      statusOptions: Array.from(CONFIG.statusEffects ?? []),
      appearance,
      backgroundStyle: appearance.backgroundImage ? `--cric-sheet-bg-image: url('${appearance.backgroundImage.replace(/'/g, "%27")}')` : '',
      customFields: this.actor.flags?.['custom-fields'] ?? this.actor.flags?.customFields ?? this.actor.flags?.['sir.sly.custom-fields'] ?? null,
      cssClass: ["cric-sheet", ...(this.options.classes ?? [])].join(" "),
      owner: this.isEditable,
      editable: this.isEditable,
      activeTab: active,
      attributeEntries: ATTRIBUTE_ORDER.map(key => ({ key, label: key.charAt(0).toUpperCase() + key.slice(1), value: safeSystem.attributes?.[key] ?? this.actor.system.attributes?.[key] ?? 0 })),
      powerValue,
      corruptionValue,
      powerTrack: makeTrack(powerValue),
      corruptionTrack: makeTrack(Math.round(corruptionValue)),
      powerTrackColumn: Array.from({length: 12}, (_, i) => ({ value: 12 - i, filled: (12 - i) <= powerValue })),
      corruptionTrackColumn: Array.from({length: 12}, (_, i) => ({ value: 12 - i, filled: (12 - i) <= Math.round(corruptionValue) })),
      featureItems,
      inventoryRows,
      inventoryByContainer,
      totalWeight: displayWeight(totalWeight),
      inventoryItemWeight: displayWeight(inventoryItemWeight),
      tcWeight: displayWeight(tcWeight),
      plumesWeight: displayWeight(plumesWeight),
      nibsWeight: displayWeight(nibsWeight),
      currencyWeight: displayWeight(currencyWeight),
      currency,
      encumbrance: safeSystem.encumbrance ?? {},
      rationItems,
      waterItems,
      cyberneticItems,
      augmentationItems,
      mutationItems,
      toilerAffinityItems,
      tieredPackageItems,
      gearItems,
      combatItems,
      freeformFeatures,
      ammoItems,
      gemOptions: this.actor.items.filter(i => i.type === 'gem').map(i => ({ id: i.id, name: i.name })),
      creationFinalized: !!safeSystem.creation?.finalized,
      canEditFinalizedSheet: canEditFinalizedCrichtonisSheet(game.user),
      skillPointTotal,
      skillPointRemaining,
      skillSuggestions,
      conditionalToggles,
      vendorTypes,
      vendorCurrencies,
      languageOptions,
      vendorInventoryRows,
      vendorGoodsRows,
      vendorRestrictedRows,
      controlledAssetRows,
      hasCompanionsOrVehicles,
      hasPsyOrMutations,
      hasPsyPowers,
      hasMutations,
      hasAugments,
      hasGemsOrSockets,
      sheetTabs,
      durabilityProfile,
      durabilityRows,
      componentRows: durabilityRows,
      cargoStats,
      assetGemRows,
      moduleRows,
      assetSubtypeOptions,
      companionSubtypeTemplate,
      linkedOwnerRules,
      vehicleActionCards,
      communicationLanguagesDisplay,
      gemContextEffects,
      limbsForDisplay: durabilityRows
    };
  }

  #durabilityProfileForActor(system = {}) {
    const type = this.actor?.type || 'character';
    const subtype = String(system.companionType || system.asset?.subtype || system.vehicle?.vehicleType || '').toLowerCase();
    if (type === 'vehicle') return {
      title: 'Vehicle Damage / Conditions',
      componentLabel: 'Frame / Engine / Cargo / Controls / Propulsion',
      rows: [
        ['head', 'Controls / Sensors'], ['leftArm', 'Left Frame / Mount'], ['rightArm', 'Right Frame / Mount'],
        ['torso', 'Hull / Frame'], ['leftLeg', 'Propulsion / Left Track'], ['rightLeg', 'Propulsion / Right Track'], ['handsFeet', 'Cargo / Couplings']
      ]
    };
    if (/robot|drone|golem|construct|mechanical|ai/.test(subtype)) return {
      title: /golem|construct/.test(subtype) ? 'Golem Chassis / Conditions' : 'Robot Chassis / Conditions',
      componentLabel: 'Chassis / Components',
      rows: [
        ['head', 'Sensor Head'], ['leftArm', 'Left Manipulator'], ['rightArm', 'Right Manipulator'],
        ['torso', 'Core Chassis'], ['leftLeg', 'Left Locomotion'], ['rightLeg', 'Right Locomotion'], ['handsFeet', 'Fine Actuators']
      ]
    };
    return {
      title: 'Durability / Conditions',
      componentLabel: 'Limbs / Wounds',
      rows: LIMB_ORDER
    };
  }

  #cargoStatsForActor(system = {}, totalWeight = 0) {
    const capacity = Number(system.encumbrance?.capacity || system.encumbrance?.mountVehicleCapacity || 0) || 0;
    const used = Number(totalWeight || system.encumbrance?.carriedWeight || 0) || 0;
    return {
      used: displayWeight(used),
      capacity: displayWeight(capacity),
      rawUsed: used,
      rawCapacity: capacity,
      overburdened: capacity > 0 && used > capacity,
      penalty: Number(system.encumbrance?.penalty || 0) || 0,
      externalLoad: system.asset?.carryingNotes || system.vehicle?.cargoNotes || '',
      crewCapacity: system.vehicle?.crew || system.vehicle?.capacity || '',
      notes: system.vehicle?.cargoNotes || system.asset?.carryingNotes || ''
    };
  }



  #gemContextEffectsForActor(system = {}, gemRows = []) {
    const fixtures = game.crichtonis?.data?.reference?.gemContextFixtures ?? [];
    const aliases = game.crichtonis?.data?.reference?.gemContextAliases ?? {};
    const actorType = this.actor?.type || '';
    const subtype = String(system.companionType || system.asset?.subtype || system.vehicle?.vehicleType || '').toLowerCase();
    let context = system.assetSystems?.gemContext || system.asset?.gemContext || '';
    if (!context) {
      if (actorType === 'vehicle') context = system.asset?.subtype?.includes?.('loader') || /loader/.test(subtype) ? 'loaderFrameUpgrade' : 'vehicle';
      else if (/robot|drone|golem|construct/.test(subtype)) context = 'robotGolem';
      else context = 'companionHarness';
    }
    const contexts = Array.from(new Set([context, aliases[context] || '', actorType === 'vehicle' ? 'vehicleMechSocket' : '', actorType === 'vehicle' ? 'vehicle' : '', /robot|drone|golem|construct/.test(subtype) ? 'robotGolem' : '', 'loaderFrameUpgrade', 'synapsearmGemSocket'].filter(Boolean)));
    const rows = [];
    for (const row of gemRows ?? []) {
      const item = row.item ?? row;
      const gemType = String(item?.system?.gemType || item?.name || row.name || '').replace(/\s+(Tiny|Small|Reg|Big)\s+Gem$/i, '').trim();
      const gemSize = String(item?.system?.gemSize || item?.system?.size || '').toLowerCase();
      const matches = fixtures.filter(f => String(f.gemType || '').toLowerCase() === gemType.toLowerCase() && (!gemSize || String(f.gemSize || '').toLowerCase() === gemSize) && contexts.includes(String(f.context || '')));
      for (const m of matches.slice(0, 4)) rows.push({ itemName: row.name || item?.name || gemType, gemType: m.gemType, gemSize: m.gemSize, context: m.context, action: m.action, effect: m.effect, corruption: m.corruption });
    }
    return rows;
  }

  async #linkedOwnerRuleContext(system = {}) {
    const result = { ownerName: system.asset?.ownerActorName || '', ownerUuid: system.asset?.ownerActorUuid || '', rules: [] };
    const uuid = String(system.asset?.ownerActorUuid || '').trim();
    if (!uuid) return result;
    let owner = null;
    try { owner = await fromUuid(uuid); } catch { owner = null; }
    if (!owner) return result;
    const text = [owner.system?.occupation, owner.system?.species, owner.system?.background, owner.system?.society, ...(owner.items?.map(i => i.name) ?? [])].filter(Boolean).join(' ').toLowerCase();
    const add = (key, label, note) => result.rules.push({ key, label, note });
    if (/tamer/.test(text)) add('tamer', 'Tamer / Thunderhorse Bond', 'While mounted on a Thunderhorse, the rider may receive the Tamer mounted Precision benefit; separation can impose the occupation penalty noted on the owner sheet.');
    if (/symbiant/.test(text)) add('symbiant', 'Symbiant Bond', 'Corruption and danger can be shared through the bonded mount. Track separation and bond state on both sheets.');
    if (/star wrangler|starwrangler/.test(text)) add('star-wrangler', 'Star Wrangler Companion Link', 'When connected to the augmented companion, Star Wrangler precision and scouting benefits may apply.');
    if (/aetheric pilot|aether pilot/.test(text)) add('aetheric-pilot', 'Aetheric Pilot Craft Bond', 'Aetheric craft condition and separation matter for pilot penalties and aerial-maneuver benefits.');
    if (/starlight delver|delver/.test(text)) add('starlight-delver', 'Delver Companion', 'Companion animal can support star-metal recovery and scouting; note training and commands here.');
    return result;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const needsCreationWorkflow = this.actor?.type === 'character' && !sanitizeActorSystemData(this.actor.system ?? {}).creation?.finalized;
    if (needsCreationWorkflow) {
      const workflow = String(this.actor.getFlag?.('crichtonis', 'creationWorkflow') || '');
      if (workflow === 'wizard') {
        openCrichtonisCreationWizard(this.actor, { sourceSheet: this });
        return;
      }
      if (workflow === 'manual') {
        this.setPosition({ width: this.position.width, height: this.position.height });
        this.#activateTabs();
        this.#syncVisibleFormControls();
        this.#applyScrollMode();
        this.#applyFinalizedLayout();
        this.#activateListeners();
        await syncCrichtonisCreationGuide(this);
        return;
      }
      await this.#promptForCreationWorkflow();
      return;
    }
    this.setPosition({ width: this.position.width, height: this.position.height });
    this.#activateTabs();
    this.#syncVisibleFormControls();
    this.#applyScrollMode();
    this.#applyFinalizedLayout();
    this.#activateListeners();
    await syncCrichtonisCreationGuide(this);
  }


  async #markManualCreationSheet() {
    await this.actor.setFlag?.('crichtonis', 'creationWorkflow', 'manual');
    await this.actor.update({
      'system.creation.finalized': false,
      'system.creation.step': 'manual'
    });
    this.tabGroups.primary = 'creation';
    this.render(true);
  }

  async #promptForCreationWorkflow() {
    const actorKey = this.actor?.uuid || this.actor?.id || this.id;
    if (CREATION_PROMPT_IN_FLIGHT.has(actorKey)) return;
    CREATION_PROMPT_IN_FLIGHT.add(actorKey);
    try {
      const choice = await CricDialogV2.wait({
        window: { title: 'Create Crichtonis Character' },
        content: `
          <div class="cric-dialog cric-creation-workflow-dialog">
            <p>Would you like to proceed with the Character Creation Wizard or proceed to a new Character Sheet?</p>
            <p class="hint">Choose the wizard for guided package and kit resolution. Choose a new character sheet if you want to drag and drop items and custom-build the actor manually.</p>
          </div>`,
        buttons: [
          { action: 'wizard', label: 'Proceed with Character Creation Wizard', default: true },
          { action: 'manual', label: 'Proceed to a New Character Sheet' },
          { action: 'cancel', label: 'Cancel' }
        ],
        modal: true,
        rejectClose: false
      });
      if (choice === 'wizard') {
        await this.actor.setFlag?.('crichtonis', 'creationWorkflow', 'wizard');
        openCrichtonisCreationWizard(this.actor, { sourceSheet: this });
        return;
      }
      if (choice === 'manual') {
        await this.#markManualCreationSheet();
        return;
      }
      this.close({ force: true });
    } catch (err) {
      console.error('Crichtonis | Creation workflow prompt failed.', err);
      ui.notifications?.error?.('Crichtonis character creation prompt failed. Check the console for details.');
    } finally {
      CREATION_PROMPT_IN_FLIGHT.delete(actorKey);
    }
  }


  #applyScrollMode() {
    const root = this.element;
    if (!root) return;
    const windowContent = root.closest('.window-content');
    const form = root.matches('form') ? root : root.querySelector('form');
    const shell = root.querySelector('.cric-sheet-shell');
    const sheetBody = root.querySelector('.sheet-body');

    if (windowContent) {
      Object.assign(windowContent.style, {
        overflow: 'hidden',
        height: '100%',
        minHeight: '0',
        display: 'flex',
        flexDirection: 'column'
      });
    }

    for (const el of [root, form, shell, sheetBody]) {
      if (!el) continue;
      Object.assign(el.style, {
        minHeight: '0',
        minWidth: '0'
      });
    }

    Object.assign(root.style, {
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden'
    });

    if (form) {
      Object.assign(form.style, {
        flex: '1 1 auto',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      });
    }

    if (shell) {
      Object.assign(shell.style, {
        flex: '1 1 auto',
        width: '100%',
        height: '100%',
        display: 'flex',
        overflow: 'hidden'
      });
    }

    if (sheetBody) {
      Object.assign(sheetBody.style, {
        flex: '1 1 auto',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      });
    }
  }

  #applyFinalizedLayout() {
    const root = this.element;
    if (!root) return;
    const finalized = !!sanitizeActorSystemData(this.actor.system ?? {}).creation?.finalized;
    const shell = root.querySelector('.cric-sheet-shell');
    const nav = root.querySelector('.sheet-tabs[data-group="primary"]');
    const sheetBody = root.querySelector('.sheet-body');
    if (!sheetBody || !shell) return;

    if (!finalized) {
      shell.classList.add('cric-sheet-shell--creation');
      shell.classList.remove('cric-sheet-shell--finalized');
      Object.assign(shell.style, {
        flexDirection: 'column',
        alignItems: 'stretch'
      });
      Object.assign(sheetBody.style, {
        order: '1',
        flex: '1 1 auto',
        width: '100%',
        maxWidth: 'none',
        height: '100%'
      });
      if (nav) nav.remove();
    } else {
      shell.classList.add('cric-sheet-shell--finalized');
      shell.classList.remove('cric-sheet-shell--creation');
      Object.assign(shell.style, {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 'var(--cric-space-4, 1rem)'
      });
      if (nav) {
        Object.assign(nav.style, {
          order: '2',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          justifyContent: 'flex-start',
          flex: '0 0 var(--cric-tab-width, 11rem)',
          width: 'var(--cric-tab-width, 11rem)',
          minWidth: 'var(--cric-tab-width, 11rem)',
          maxWidth: 'var(--cric-tab-width, 11rem)',
          height: '100%',
          minHeight: '0',
          overflowY: 'auto',
          overflowX: 'hidden'
        });
      }
      Object.assign(sheetBody.style, {
        order: '1',
        flex: '1 1 auto',
        width: 'auto',
        maxWidth: 'none',
        height: '100%'
      });
    }

    for (const page of root.querySelectorAll('.tab[data-group="primary"]')) {
      const isActive = page.classList.contains('active') && !page.hidden;
      Object.assign(page.style, {
        minWidth: '0',
        minHeight: '0'
      });
      if (!isActive) {
        page.style.display = 'none';
        page.style.overflow = 'hidden';
        continue;
      }
      Object.assign(page.style, {
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 auto',
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        overflowX: 'hidden'
      });
    }
  }


  #syncVisibleFormControls() {
    const root = this.element;
    if (!root) return;
    for (const tab of root.querySelectorAll('.tab[data-group="primary"]')) {
      const active = tab.classList.contains('active') && !tab.hidden;
      for (const field of tab.querySelectorAll('input[name], select[name], textarea[name]')) {
        if (active) {
          if (field.dataset.cricAutoDisabled === 'true') {
            field.disabled = false;
            delete field.dataset.cricAutoDisabled;
          }
        } else if (!field.disabled) {
          field.disabled = true;
          field.dataset.cricAutoDisabled = 'true';
        }
      }
    }
  }

  _prepareSubmitData(event, form, formData, updateData={}) {
    const data = foundry.utils.deepClone(formData?.object ?? {});
    if (updateData && typeof updateData === 'object') foundry.utils.mergeObject(data, updateData, { inplace: true, overwrite: true });
    normalizeCreationSubmitData(data, this.actor);
    const fallback = sanitizeActorSystemData(this.actor.toObject().system ?? {});
    const submittedSystem = foundry.utils.getProperty(data, 'system') ?? {};
    const mergedSystem = foundry.utils.mergeObject(fallback, submittedSystem, { inplace: false, insertKeys: true, insertValues: true, overwrite: true });
    foundry.utils.setProperty(data, 'system', sanitizeActorSystemData(mergedSystem));
    restoreFinalizedProtectedSubmitData(data, this.actor);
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
    let active = this.tabGroups.primary ?? (safeSystem.creation?.finalized ? 'character-sheet' : 'creation');
    if (safeSystem.creation?.finalized && ['creation', 'core'].includes(active)) active = 'character-sheet';
    const availableTabIds = Array.from(root.querySelectorAll('.sheet-tabs [data-tab]')).map(el => el.dataset.tab).filter(Boolean);
    if (availableTabIds.length && !availableTabIds.includes(active)) active = availableTabIds[0];
    this.tabGroups.primary = active;

    for (const tab of root.querySelectorAll('.tab[data-group="primary"]')) {
      const isActive = tab.dataset.tab === active;
      tab.classList.toggle('active', isActive);
      tab.hidden = !isActive;
      if (isActive) {
        tab.style.display = safeSystem.creation?.finalized ? 'flex' : 'block';
        if (safeSystem.creation?.finalized) tab.style.flexDirection = 'column';
        tab.scrollTop = 0;
      } else {
        tab.style.display = 'none';
        tab.style.flexDirection = '';
      }
    }


    this.#syncVisibleFormControls();
    this.#applyFinalizedLayout();

    for (const nav of root.querySelectorAll('.sheet-tabs [data-tab]')) {
      const isActive = nav.dataset.tab === active;
      nav.classList.toggle('active', isActive);
      nav.setAttribute('aria-selected', isActive ? 'true' : 'false');
      nav.onclick = ev => {
        ev.preventDefault();
        this.tabGroups.primary = ev.currentTarget.dataset.tab;
        this.#activateTabs();
        this.#syncVisibleFormControls();
        this.#applyFinalizedLayout();
      };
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

    on(".cric-activate-owned-item", async ev => {
      const itemId = ev.currentTarget.dataset.itemId;
      const item = this.actor.items.get(itemId || '');
      if (!item?.activate) return;
      await item.activate({ actor: this.actor });
      this.render();
    });


    on('.cric-clear-cover', async () => { await this.actor.clearDodgeCover?.(); this.render(); });
    on('.cric-advance-condition-clocks', async () => { await this.actor.advanceConditionClocks?.(); this.render(); });
    on('.cric-resolve-condition-clock', async ev => { await this.actor.resolveConditionClock?.(ev.currentTarget.dataset.clockId || ''); this.render(); });
    on('.cric-end-concentration', async () => { await this.actor.endConcentration?.(); this.render(); });
    on('.cric-add-gem-slot', async ev => { await this.actor.addGemSlot?.(ev.currentTarget.dataset.itemId || '', 'universal'); this.render(); });
    on('.cric-repair-gem', async ev => { await this.actor.repairGem?.(ev.currentTarget.dataset.itemId || '', 1); this.render(); });
    on('.cric-combine-tiny-gems', async () => { await this.actor.combineTinyGems?.(); this.render(); });
    on('.cric-install-mount-module', async ev => { await this.actor.installMountModule?.(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on('.cric-install-synapse-rail', async ev => { await this.actor.installSynapseRailComponent?.(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on('.cric-install-spellbrand', async ev => { await this.actor.installSpellbrand?.(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on('.cric-use-print-plate', async ev => { await this.actor.usePrintPlate?.(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on('.cric-bond-synapsearm', async ev => { await this.actor.bondSynapsearm?.(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on('.cric-toggle-conditional-effect', async ev => { await this.actor.setConditionalBuildToggle?.(ev.currentTarget.dataset.toggleKey || '', ev.currentTarget.dataset.active !== 'true'); this.render(); });
    on('.cric-reset-toiler-uses', async ev => { await this.actor.resetToilerAffinityUses?.(ev.currentTarget.dataset.itemId || ''); this.render(); });

    on(".cric-open-creation-wizard", async ev => {
      ev.preventDefault();
      await this.actor.setFlag?.('crichtonis', 'creationWorkflow', 'wizard');
      openCrichtonisCreationWizard(this.actor, { force: true });
      window.setTimeout(() => {
        try { if (this.rendered) this.close({ force: true }); }
        catch (err) { console.warn('Crichtonis | Could not close creation fallback sheet', err); }
      }, 50);
    });

    on(".cric-apply-creation", async () => {
      await this.actor.applyCreationSelections({
        species: root.querySelector('[name="system.species"]')?.value ?? "",
        society: root.querySelector('[name="system.society"]')?.value ?? "",
        background: root.querySelector('[name="system.background"]')?.value ?? "",
        occupation: root.querySelector('[name="system.occupation"]')?.value ?? "",
        reset: true
      });
      await this.#resolvePendingChoicesFlow();
      this.render();
    });

    on(".cric-init-character", async () => { await this.actor.initializeNewCharacter(); this.render(); });
    on(".cric-clear-kits", async () => { await this.actor.clearKitItems(); this.render(); });
    on(".cric-finalize-creation", async () => {
      if (actorSheetOutstandingChoices(this.actor).length) {
        ui.notifications.warn('Resolve all pending non-stat Crichtonis kit selections before finalizing.');
        await this.#resolvePendingChoicesFlow();
        if (actorSheetOutstandingChoices(this.actor).length) {
          this.render();
          return;
        }
      }
      const workflow = String(this.actor.getFlag?.('crichtonis', 'creationWorkflow') || '');
      if (workflow === 'manual') {
        const confirm = await CricDialogV2.confirm({
          window: { title: 'Finalize Manual Character?' },
          content: '<p>Finalize this manually built character now? Non-GM and non-Assistant GM users will treat the sheet as sealed for normal play after finalization.</p>',
          modal: true,
          rejectClose: false
        });
        if (!confirm) return;
      }
      const finalized = await this.actor.finalizeCreation();
      if (!finalized) {
        this.render();
        return;
      }
      this.tabGroups.primary = 'character-sheet';
      closeCrichtonisCreationGuide(this.actor);
      this.render();
    });
    on(".cric-reopen-creation", async () => {
      if(!game.user?.isGM){
        const recipients=Array.from(game.users).filter(u=>u.isGM).map(u=>u.id);
        if(!recipients.length)return ui.notifications.warn('No WasteMaster account available.');
        await ChatMessage.create({whisper:recipients,content:'<p>Request to review reopening: '+foundry.utils.escapeHTML(this.actor.name)+' ('+foundry.utils.escapeHTML(this.actor.uuid)+'). No change made.</p>',speaker:ChatMessage.getSpeaker({actor:this.actor})});return;
      }
      if(!await confirmCricDialog({title:'Review reopening',content:'<p>Origin revision requires a source-grant difference review and individual approvals. Reopening a sealed sheet is not yet enabled by the private migration workflow; keep existing grants and injuries intact.</p>',yes:()=>true,no:()=>false}))return;
      return ui.notifications.warn('Source-grant difference review must be completed before reopening.');

    });
    on(".cric-recover-ammo", async ev => { await this.actor.recoverAmmo(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on(".cric-spend-free-stat", async ev => { await this.actor.spendFreeStat(ev.currentTarget.dataset.attribute, 1); this.render(); });
    on(".cric-resolve-choice", async ev => { await this.actor.resolvePendingChoice(Number(ev.currentTarget.dataset.choiceIndex)); this.render(); });
    on(".cric-apply-pending-choices", async () => { await this.#resolvePendingChoicesFlow(); this.render(); });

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

    on('.cric-set-power-corruption', async () => {
      const power = Number(root.querySelector('[name="cric-power-select"]')?.value ?? this.actor.system.resources?.dynamicPower ?? 0);
      const corruption = Number(root.querySelector('[name="cric-corruption-select"]')?.value ?? this.actor.system.resources?.corruption ?? 0);
      await this.actor.update({
        'system.resources.dynamicPower': Number.isFinite(power) ? power : 0,
        'system.resources.corruption': Number.isFinite(corruption) ? corruption : 0
      });
      this.render();
    });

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
    on(".cric-restore-health", async ev => {
      const limb = ev.currentTarget.dataset.limb || null;
      if (limb) await this.actor.restoreLimbHealth(limb);
      else await this.actor.restoreAllLimbHealth();
      this.render();
    });
    on(".cric-roll-craft", async () => { await this.actor.rollCraftCheck(); });
    on(".cric-set-travel-asset", async ev => { await this.actor.setTravelAsset(ev.currentTarget.dataset.itemId); this.render(); });
    on(".cric-clear-travel-asset", async () => { await this.actor.clearTravelAsset?.(); this.render(); });
    on(".cric-refresh-gems", async ev => { await this.actor.refreshGemSockets?.(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on(".cric-socket-gem", async ev => {
      const hostId = ev.currentTarget.dataset.itemId || '';
      const select = Array.from(root.querySelectorAll('.cric-socket-gem-select')).find(el => el.dataset.hostId === hostId);
      const gemId = select?.value || '';
      if (!hostId || !gemId) return ui.notifications.warn('Choose a gem to socket.');
      await this.actor.socketGem?.(hostId, gemId);
      this.render();
    });
    on(".cric-unsocket-gem", async ev => {
      await this.actor.unsocketGem?.(ev.currentTarget.dataset.itemId || '', ev.currentTarget.dataset.gemId || '');
      this.render();
    });
    on(".cric-travel-action", async ev => { await this.actor.rollTravelAction(ev.currentTarget.dataset.itemId, ev.currentTarget.dataset.mode || "maneuver"); });
    on(".cric-advance-toiler-affinity", async ev => { await this.actor.advanceToilerAffinity?.(ev.currentTarget.dataset.itemId || ''); this.render(); });
    on(".cric-refresh-toiler-affinity", async ev => { const item = this.actor.items.get(ev.currentTarget.dataset.itemId || ''); if (item) await this.actor.applyToilerAffinityPackage?.(item); this.render(); });
    on(".cric-apply-progression-package", async ev => { const item = this.actor.items.get(ev.currentTarget.dataset.itemId || ''); if (item) await this.actor.applyProgressionItemPackage?.(item); this.render(); });
    on(".cric-advance-progression-item", async ev => { await this.actor.advanceProgressionItem?.(ev.currentTarget.dataset.itemId || ''); this.render(); });

    for (const el of root.querySelectorAll('.cric-container-field')) {
      el.addEventListener('change', async ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        const requested = String(ev.currentTarget.value || '').trim();
        const containerItem = requested ? findContainerItem(this.actor, { name: requested }) : null;
        if (requested && containerItem) {
          const ok = await moveActorItemToContainer(this.actor, item, containerItem);
          if (!ok) ev.currentTarget.value = item.system?.container || '';
        } else {
          await item.update({ 'system.container': requested, 'system.containerId': '' });
          await this.actor.syncDerivedMovement?.();
        }
        this.render();
      });
    }

    for (const el of root.querySelectorAll('.cric-item-name-field')) {
      el.addEventListener('change', async ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        const nextName = String(ev.currentTarget.value || '').trim() || item.name;
        await item.update({ name: nextName });
        await this.actor.syncDerivedMovement?.();
        this.render();
      });
    }

    for (const el of root.querySelectorAll('.cric-item-qty-field')) {
      el.addEventListener('change', async ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        await item.update({ 'system.quantity': Math.max(0, Number(ev.currentTarget.value || 0)) || 0 });
        await this.actor.syncDerivedMovement?.();
        this.render();
      });
    }

    for (const el of root.querySelectorAll('.cric-split-item-stack')) {
      el.addEventListener('click', async ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        const max = Math.max(1, Number(item.system?.quantity || 1) - 1);
        const result = await CricDialogV2.input({
          window: { title: `Split ${item.name}` },
          content: `<form class="cric-dialog"><p>Choose how many units to split into a separate stack for trade, storage, or transfer.</p><label>Quantity <input type="number" name="quantity" min="1" max="${max}" value="1" /></label></form>`,
          ok: { label: 'Split Stack' },
          rejectClose: false
        });
        if (!result) return;
        await this.actor.splitItemStack?.(itemId, Number(result.quantity || 1));
        await this.actor.syncDerivedMovement?.();
        this.render();
      });
    }

    for (const el of root.querySelectorAll('.cric-item-weight-field')) {
      el.addEventListener('change', async ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        await item.update({ 'system.weight': String(ev.currentTarget.value || '').trim() });
        await this.actor.syncDerivedMovement?.();
        this.render();
      });
    }

    for (const el of root.querySelectorAll('.cric-item-max-weight-field')) {
      el.addEventListener('change', async ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        await item.update({ 'system.maxWeight': String(ev.currentTarget.value || '').trim() });
        await this.actor.syncDerivedMovement?.();
        this.render();
      });
    }


    for (const el of root.querySelectorAll('.cric-item-sort-field')) {
      el.addEventListener('change', async ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        await item.update({ 'system.storageSort': Math.trunc(Number(ev.currentTarget.value || 0)) || 0 });
        this.render();
      });
    }

    for (const el of root.querySelectorAll('.cric-inventory-draggable')) {
      el.setAttribute('draggable', 'true');
      el.addEventListener('dragstart', ev => {
        const itemId = ev.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!item) return;
        const payload = item.toDragData ? item.toDragData() : { type: 'Item', uuid: item.uuid };
        ev.dataTransfer?.setData('text/plain', JSON.stringify(payload));
      });
    }

    for (const el of root.querySelectorAll('.cric-container-drop, .cric-inventory-clear-drop')) {
      el.addEventListener('dragover', ev => {
        ev.preventDefault();
        ev.currentTarget.classList.add('is-drop-target');
      });
      el.addEventListener('dragleave', ev => {
        ev.currentTarget.classList.remove('is-drop-target');
      });
      el.addEventListener('drop', ev => {
        ev.currentTarget.classList.remove('is-drop-target');
      });
    }



    on('.cric-open-controlled-asset', async ev => {
      const item = this.actor.items.get(ev.currentTarget.dataset.itemId || '');
      if (!item) return;
      await CrichtonisControlledAssetService.openControlledActorForItem(this.actor, item);
      this.render(false);
    });

    on('.cric-create-controlled-asset', async ev => {
      const item = this.actor.items.get(ev.currentTarget.dataset.itemId || '');
      if (!item) return;
      await CrichtonisControlledAssetService.ensureControlledActorForItem(this.actor, item, { skipPrompt: false, forceCreate: CrichtonisControlledAssetService.canManageControlledAssets(game.user) });
      this.render(false);
    });

    on('.cric-sync-controlled-assets', async () => {
      await CrichtonisControlledAssetService.ensureControlledActorsForOwner(this.actor, { skipPrompt: true, forceCreate: CrichtonisControlledAssetService.canManageControlledAssets(game.user) });
      this.render(false);
    });

    on('.cric-repair-controlled-assets', async () => {
      await CrichtonisControlledAssetService.repairControlledAssetRegistry(this.actor, { notify: true });
      this.render(false);
    });

    on('.cric-open-owner-actor', async () => {
      const owner = await fromUuid(this.actor.system?.asset?.ownerActorUuid || '').catch(() => null);
      owner?.sheet?.render?.(true);
    });

    on('.cric-vehicle-action-card', async ev => {
      await CrichtonisVehicleCombatService.postVehicleActionCard(this.actor, ev.currentTarget.dataset.actionId || 'movement');
    });

    on('.cric-link-vendor-settlement', async () => {
      const journalUuid = String(root.querySelector('[name="system.vendor.settlementJournalUuid"]')?.value || '').trim();
      if (!journalUuid) return ui.notifications?.warn?.('Enter a settlement journal UUID first.');
      const journal = await fromUuid(journalUuid).catch(() => null);
      if (!journal?.setFlag) return ui.notifications?.warn?.('Settlement journal could not be found.');
      await CrichtonisSettlementVendorService.addVendor(journal, this.actor, { vendorType: this.actor.system.vendor?.vendorType || 'general-goods' });
      await CrichtonisSettlementVendorService.syncVendorActorToSettlement(this.actor, journal, { vendorType: this.actor.system.vendor?.vendorType || 'general-goods' });
    });

    on('.cric-mark-vendor-actor', async () => {
      await this.actor.update({
        'system.vendor.enabled': true,
        'system.vendor.vendorType': this.actor.system.vendor?.vendorType || 'general-goods',
        'system.vendor.currenciesAccepted': this.actor.system.vendor?.currenciesAccepted?.length ? this.actor.system.vendor.currenciesAccepted : ['TC','water','rations','barter']
      });
      this.render();
    });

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
      const type = ev.currentTarget.dataset.type;
      const defaultWeights = { gear: '1', weapon: '3', armor: '8', ammo: '0.1', trinket: '0.25', gem: '0.05', mount: '0', vehicle: '0', consumable: '0.25', material: '1', tool: '1', container: '2', mountModule: '5', kit: '0', language: '0', skill: '0', action: '0', armorMod: '1', reference: '0', mutation: '0', augmentation: '1', psypower: '0', feat: '0', toilerAffinity: '0', condition: '0' };
      const containerDefaults = { mount: '80', vehicle: '250', gear: '20', container: '20', trinket: '', armor: '' };
      const controlledDefaults = ['mount','vehicle'].includes(type) ? { controlledAsset: { enabled: true, kind: type === 'vehicle' ? 'vehicle' : 'companion', required: true, cargoSyncMode: 'bidirectional', actorTemplate: { type: type === 'vehicle' ? 'vehicle' : 'companion', cargoSyncMode: 'bidirectional' } } } : {};
      const [created] = await this.actor.createEmbeddedDocuments("Item", [{ name: `New ${type}`, type, system: { quantity: 1, weight: defaultWeights[type] ?? '', maxWeight: containerDefaults[type] ?? '', ...controlledDefaults } }]);
      if (created && CrichtonisControlledAssetService.isControlledAssetItem(created)) await CrichtonisControlledAssetService.ensureControlledActorForItem(this.actor, created, { skipPrompt: false, forceCreate: CrichtonisControlledAssetService.canManageControlledAssets(game.user) });
      await this.actor.syncDerivedMovement?.();
      this.render();
    });
    on(".cric-item-delete", async ev => {
      await this.actor.deleteEmbeddedDocuments("Item", [ev.currentTarget.dataset.itemId]);
      await this.actor.syncDerivedMovement?.();
      this.render();
    });
  }

  async _onDropItem(event, data) {
    const socketTarget = event?.target?.closest?.('.cric-gem-socket-drop');
    if (socketTarget && data?.uuid) {
      const hostId = socketTarget.dataset.gemHostId || socketTarget.dataset.itemId || '';
      const dropped = await fromUuid(data.uuid).catch(() => null);
      if (dropped?.type === 'gem') {
        let gem = dropped?.parent?.id === this.actor.id ? dropped : null;
        if (!gem) {
          const gemData = dropped.toObject ? dropped.toObject() : foundry.utils.deepClone(dropped);
          delete gemData._id;
          [gem] = await this.actor.createEmbeddedDocuments('Item', [gemData]);
        }
        if (gem) {
          await this.actor.socketGem?.(hostId, gem.id);
          this.render(false);
          return gem;
        }
      }
    }

    const target = event?.target?.closest?.('.cric-container-drop, .cric-inventory-clear-drop');
    const targetContainer = target ? containerTargetFromElement(this.actor, target) : null;
    if (target && data?.uuid) {
      const dropped = await fromUuid(data.uuid).catch(() => null);
      const actorItem = dropped?.parent?.id === this.actor.id ? dropped : null;
      if (actorItem) {
        const ok = await moveActorItemToContainer(this.actor, actorItem, targetContainer);
        if (ok) this.render();
        return actorItem;
      }
    }

    const itemDocumentClass = CONFIG.Item?.documentClass ?? getDocumentClass("Item");
    const itemData = await (itemDocumentClass.fromDropData?.(data) ?? Item.implementation.fromDropData(data));
    if (!itemData) return super._onDropItem(event, data);

    const plain = itemData.toObject ? itemData.toObject() : foundry.utils.deepClone(itemData);
    if (plain.type === 'skill') {
      const skill = await this.actor.addSkillFromItemData?.(plain);
      this.render(false);
      return skill;
    }
    if (target) {
      plain.system ??= {};
      const check = canStoreInContainer(this.actor, plain, targetContainer);
      if (!check.ok) return ui.notifications.warn(check.reason);
      plain.system.container = targetContainer?.name || '';
      plain.system.containerId = targetContainer?.id || '';
    }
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

    const created = await this.actor.createEmbeddedDocuments("Item", [plain]);
    for (const item of created ?? []) {
      if (item.system?.applyOnDrop !== false) await this.actor.applyEmbeddedItemPackage?.(item);
      if (CrichtonisControlledAssetService.isControlledAssetItem(item)) await CrichtonisControlledAssetService.ensureControlledActorForItem(this.actor, item, { skipPrompt: true, forceCreate: CrichtonisControlledAssetService.canManageControlledAssets(game.user) });
    }
    await this.actor.syncDerivedMovement?.();
    this.render(false);
    ui.notifications.info(`${this.actor.name}: added ${plain.type} ${plain.name}.`);
    return created;
  }

  async #resolvePendingChoicesFlow() {
    let safety = 0;
    while (actorSheetOutstandingChoices(this.actor).length && safety < 25) {
      safety += 1;
      const choices = this.actor.system.creation?.pendingChoices ?? [];
      const nextIndex = choices.findIndex(isActorSheetOutstandingChoice);
      if (nextIndex < 0) break;
      const before = actorSheetOutstandingChoices(this.actor).length;
      const outcome = await this.actor.resolvePendingChoice(nextIndex);
      const after = actorSheetOutstandingChoices(this.actor).length;
      if (outcome !== 'resolved' && after >= before) break;
    }
    if (actorSheetOutstandingChoices(this.actor).length) {
      ui.notifications.info('Remaining non-stat kit selections are still listed under Pending Kit Choices.');
    }
  }

}


export class CrichtonisNpcSheet extends CrichtonisActorSheet {
  getSheetTabs(state = {}) {
    const tabs = [
      { id: 'character-sheet', label: state.vendorEnabled ? 'Vendor Overview' : 'Core' },
      { id: 'gear-body', label: state.vendorEnabled ? 'Stock & Gear' : 'Gear & Body' },
      { id: 'inventory', label: state.vendorEnabled ? 'Inventory / Stock' : 'Inventory' }
    ];
    if (state.hasPsyPowers) tabs.push({ id: 'psy', label: 'Psy' });
    if (state.hasMutations) tabs.push({ id: 'mutations', label: 'Mutations' });
    if (state.hasAugments) tabs.push({ id: 'augments', label: 'Augments' });
    if (state.hasGemsOrSockets) tabs.push({ id: 'gems', label: 'Gems & Sockets' });
    if (state.hasCompanionsOrVehicles) tabs.push({ id: 'companions-vehicles', label: 'Controlled Assets' });
    tabs.push({ id: 'combat', label: 'Actions & Combat' });
    if (state.vendorEnabled) tabs.push({ id: 'vendor', label: 'Vendor Services' });
    tabs.push({ id: 'notes', label: 'Notes' });
    return tabs;
  }

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ["crichtonis", "sheet", "actor", "npc", "adversary"],
    position: { width: 1180, height: 860 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false }
  });

  static PARTS = {
    form: {
      template: "systems/crichtonis/templates/actor/npc-sheet.hbs",
      root: true,
      scrollable: []
    }
  };
}


export class CrichtonisCompanionSheet extends CrichtonisActorSheet {
  getSheetTabs() {
    return [
      { id: 'character-sheet', label: 'Overview' },
      { id: 'subtype-template', label: 'Subtype' },
      { id: 'cargo', label: 'Cargo' },
      { id: 'token', label: 'Scene / Token' },
      { id: 'gems', label: 'Gems / Bond' },
      { id: 'damage', label: 'Damage / Conditions' },
      { id: 'combat', label: 'Actions' },
      { id: 'notes', label: 'Notes' }
    ];
  }

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ["crichtonis", "sheet", "actor", "companion"],
    position: { width: 1180, height: 900 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false }
  });

  static PARTS = {
    form: {
      template: "systems/crichtonis/templates/actor/companion-sheet.hbs",
      root: true,
      scrollable: []
    }
  };
}

export class CrichtonisVehicleSheet extends CrichtonisActorSheet {
  getSheetTabs() {
    return [
      { id: 'character-sheet', label: 'Overview' },
      { id: 'crew-handling', label: 'Crew & Handling' },
      { id: 'cargo', label: 'Cargo' },
      { id: 'token', label: 'Scene / Token' },
      { id: 'systems', label: 'Systems / Fuel / Gem Core' },
      { id: 'modules', label: 'Modules & Hardpoints' },
      { id: 'vehicle-combat', label: 'Actions / Combat' },
      { id: 'damage', label: 'Damage / Conditions' },
      { id: 'notes', label: 'Notes' }
    ];
  }

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ["crichtonis", "sheet", "actor", "vehicle"],
    position: { width: 1220, height: 920 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false }
  });

  static PARTS = {
    form: {
      template: "systems/crichtonis/templates/actor/vehicle-sheet.hbs",
      root: true,
      scrollable: []
    }
  };
}


export class CrichtonisVendorSheet extends CrichtonisNpcSheet {
  getSheetTabs() {
    return [
      { id: 'character-sheet', label: 'Vendor Overview' },
      { id: 'inventory', label: 'Stock' },
      { id: 'vendor', label: 'Services / Trade' },
      { id: 'gear-body', label: 'Gear & Body' },
      { id: 'combat', label: 'Security / Actions' },
      { id: 'notes', label: 'Notes' }
    ];
  }

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(CrichtonisNpcSheet.DEFAULT_OPTIONS, {
    classes: ["crichtonis", "sheet", "actor", "npc", "vendor"],
    position: { width: 1220, height: 900 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false }
  });

  static PARTS = {
    form: {
      template: "systems/crichtonis/templates/actor/vendor-sheet.hbs",
      root: true,
      scrollable: []
    }
  };
}
