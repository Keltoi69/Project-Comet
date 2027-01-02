import {normalizeActorLanguages} from './comet-actor-languages.mjs';
import {sourceSkillRows} from './comet-skill-examples.mjs';
const fields = foundry.data.fields;

function toInt(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clampInt(value, minimum = 0, maximum = Infinity) {
  return Math.min(Math.max(toInt(value, minimum), minimum), maximum);
}

function normalizeStringArray(value) {
  if (Array.isArray(value)) return value.map(v => String(v ?? '').trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,;|]+/).map(v => v.trim()).filter(Boolean);
  return [];
}

function normalizeBooleanish(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (value == null || value === '') return fallback;
  const text = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on'].includes(text)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(text)) return false;
  return fallback;
}

const normalizeBoolean = normalizeBooleanish;

function cleanString(value) {
  const text = String(value ?? '').trim();
  return /^(?:n\/?a|none|null|false|no|0|-)?$/i.test(text) ? '' : text;
}

function normalizeCsvishArray(value) {
  if (Array.isArray(value)) return value.map(v => String(v ?? '').trim()).filter(Boolean);
  return String(value ?? '').split(/[,;|]+/).map(v => v.trim()).filter(Boolean);
}


function normalizeControlledAssetData(value = {}) {
  const raw = value && typeof value === 'object' ? value : {};
  return {
    enabled: normalizeBooleanish(raw.enabled, false),
    kind: cleanString(raw.kind) || '',
    actorUuid: cleanString(raw.actorUuid || raw.controlledActorUuid),
    actorType: cleanString(raw.actorType),
    ownerActorUuid: cleanString(raw.ownerActorUuid),
    ownerActorName: cleanString(raw.ownerActorName),
    sourceItemUuid: cleanString(raw.sourceItemUuid),
    sourceItemId: cleanString(raw.sourceItemId),
    sourceItemName: cleanString(raw.sourceItemName),
    required: normalizeBooleanish(raw.required, false),
    autoCreated: normalizeBooleanish(raw.autoCreated, false),
    actorTemplate: raw.actorTemplate && typeof raw.actorTemplate === 'object' ? raw.actorTemplate : {},
    cargoSyncMode: cleanString(raw.cargoSyncMode) || 'bidirectional',
    registryStatus: cleanString(raw.registryStatus),
    lastSyncSummary: cleanString(raw.lastSyncSummary),
    notes: cleanString(raw.notes)
  };
}

function normalizeAssetSheetData(value = {}, fallbackKind = '') {
  const raw = value && typeof value === 'object' ? value : {};
  return {
    kind: cleanString(raw.kind) || fallbackKind,
    role: cleanString(raw.role),
    subtype: cleanString(raw.subtype),
    ownerActorUuid: cleanString(raw.ownerActorUuid),
    ownerActorName: cleanString(raw.ownerActorName),
    sourceItemUuid: cleanString(raw.sourceItemUuid),
    sourceItemName: cleanString(raw.sourceItemName),
    controlMode: cleanString(raw.controlMode) || 'player-and-wm',
    tokenRole: cleanString(raw.tokenRole) || 'linked-scene-actor',
    linkedInventoryItemUuid: cleanString(raw.linkedInventoryItemUuid),
    linkedInventoryItemName: cleanString(raw.linkedInventoryItemName),
    handlingNotes: cleanString(raw.handlingNotes),
    commandNotes: cleanString(raw.commandNotes),
    carryingNotes: cleanString(raw.carryingNotes),
    cargoSyncMode: cleanString(raw.cargoSyncMode) || 'bidirectional',
    registryStatus: cleanString(raw.registryStatus),
    lastSyncSummary: cleanString(raw.lastSyncSummary),
    cargoSyncLog: Array.isArray(raw.cargoSyncLog) ? raw.cargoSyncLog : [],
    orphanStatus: cleanString(raw.orphanStatus),
    componentProfile: cleanString(raw.componentProfile),
    gemContext: cleanString(raw.gemContext)
  };
}

function defineAssetActorSchema(kind = '') {
  return new fields.SchemaField({
    kind: new fields.StringField({ initial: kind }),
    role: new fields.StringField({ initial: '' }),
    subtype: new fields.StringField({ initial: '' }),
    ownerActorUuid: new fields.StringField({ initial: '' }),
    ownerActorName: new fields.StringField({ initial: '' }),
    sourceItemUuid: new fields.StringField({ initial: '' }),
    sourceItemName: new fields.StringField({ initial: '' }),
    controlMode: new fields.StringField({ initial: 'player-and-wm' }),
    tokenRole: new fields.StringField({ initial: 'linked-scene-actor' }),
    linkedInventoryItemUuid: new fields.StringField({ initial: '' }),
    linkedInventoryItemName: new fields.StringField({ initial: '' }),
    handlingNotes: new fields.StringField({ initial: '' }),
    commandNotes: new fields.StringField({ initial: '' }),
    carryingNotes: new fields.StringField({ initial: '' }),
    cargoSyncMode: new fields.StringField({ initial: 'asset-authoritative' }),
    registryStatus: new fields.StringField({ initial: '' }),
    lastSyncSummary: new fields.StringField({ initial: '' }),
    cargoSyncLog: new fields.ArrayField(new fields.ObjectField({ initial: {} })),
    orphanStatus: new fields.StringField({ initial: '' }),
    componentProfile: new fields.StringField({ initial: '' }),
    gemContext: new fields.StringField({ initial: '' })
  });
}

function defineControlledAssetItemSchema() {
  return new fields.SchemaField({
    enabled: new fields.BooleanField({ initial: false }),
    kind: new fields.StringField({ initial: '' }),
    actorUuid: new fields.StringField({ initial: '' }),
    actorType: new fields.StringField({ initial: '' }),
    ownerActorUuid: new fields.StringField({ initial: '' }),
    ownerActorName: new fields.StringField({ initial: '' }),
    sourceItemUuid: new fields.StringField({ initial: '' }),
    sourceItemId: new fields.StringField({ initial: '' }),
    sourceItemName: new fields.StringField({ initial: '' }),
    required: new fields.BooleanField({ initial: false }),
    autoCreated: new fields.BooleanField({ initial: false }),
    actorTemplate: new fields.ObjectField({ initial: {} }),
    cargoSyncMode: new fields.StringField({ initial: 'asset-authoritative' }),
    registryStatus: new fields.StringField({ initial: '' }),
    lastSyncSummary: new fields.StringField({ initial: '' }),
    notes: new fields.StringField({ initial: '' })
  });
}

function normalizeVendorData(value = {}) {
  const raw = value && typeof value === 'object' ? value : {};
  return {
    enabled: normalizeBooleanish(raw.enabled, false),
    vendorType: cleanString(raw.vendorType) || 'general-goods',
    buyModifier: Math.max(0, toNumber(raw.buyModifier, 1)),
    sellModifier: Math.max(0, toNumber(raw.sellModifier, 1)),
    scarcityTags: normalizeCsvishArray(raw.scarcityTags),
    stockRefresh: cleanString(raw.stockRefresh),
    servicesText: cleanString(raw.servicesText ?? raw.services),
    repairServicesText: cleanString(raw.repairServicesText ?? raw.repairServices),
    craftingServicesText: cleanString(raw.craftingServicesText ?? raw.craftingServices),
    factionReputationNotes: cleanString(raw.factionReputationNotes),
    tradeRestrictions: cleanString(raw.tradeRestrictions),
    currenciesAccepted: normalizeCsvishArray(raw.currenciesAccepted).length ? normalizeCsvishArray(raw.currenciesAccepted) : ['TC', 'water', 'rations', 'barter'],
    settlementJournalUuid: cleanString(raw.settlementJournalUuid),
    canonicalVendor: normalizeBooleanish(raw.canonicalVendor, false),
    notes: cleanString(raw.notes)
  };
}


const SIZE_ECONOMY_DEFAULTS = {
  tiny: { weight: '0.05 lb', itemHealth: 1, craftDifficulty: 'simple', value: '0.25 TC' },
  small: { weight: '1 lb', itemHealth: 3, craftDifficulty: 'simple', value: '1 TC' },
  reg: { weight: '3 lb', itemHealth: 6, craftDifficulty: 'basic', value: '3 TC' },
  regular: { weight: '3 lb', itemHealth: 6, craftDifficulty: 'basic', value: '3 TC' },
  big: { weight: '8 lb', itemHealth: 10, craftDifficulty: 'advanced', value: '10 TC' },
  large: { weight: '8 lb', itemHealth: 10, craftDifficulty: 'advanced', value: '10 TC' },
  massive: { weight: '25 lb', itemHealth: 18, craftDifficulty: 'specialist', value: '30 TC' },
  gargantuan: { weight: '60 lb', itemHealth: 30, craftDifficulty: 'specialist', value: '75 TC' }
};

const QUALITY_ECONOMY_MULTIPLIERS = {
  poor: 0.5,
  common: 1,
  standard: 1,
  fine: 2,
  excellent: 4,
  masterwork: 6,
  relic: 8,
  reference: 1
};

function parseNumeric(value) {
  const match = String(value ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function applyEconomyDefaults(source = {}) {
  const sizeKey = cleanString(source.size || source.workbookFields?.Size).toLowerCase() || 'reg';
  const qualityKey = cleanString(source.quality || source.workbookFields?.Quality).toLowerCase() || 'common';
  const defaults = SIZE_ECONOMY_DEFAULTS[sizeKey] ?? SIZE_ECONOMY_DEFAULTS.reg;
  const multiplier = QUALITY_ECONOMY_MULTIPLIERS[qualityKey] ?? 1;
  if (!cleanString(source.weight)) source.weight = defaults.weight;
  if (!cleanString(source.value)) {
    const baseValue = parseNumeric(defaults.value);
    source.value = `${Math.max(0.01, baseValue * multiplier)} TC`;
  }
  if (source.itemHealth == null || source.itemHealth === '') source.itemHealth = defaults.itemHealth; // Explicit 0 HP remains destroyed, including during transfers.
  if (normalizeBooleanish(source.craftable, false) && !cleanString(source.craftDifficulty)) source.craftDifficulty = defaults.craftDifficulty;
  source.economy ??= {};
  source.economy.sizeDefaultApplied = !cleanString(source.workbookFields?.Weight) || !cleanString(source.workbookFields?.Value);
  source.economy.qualityMultiplier = multiplier;
  source.economy.craftingDifficultyBasis = source.craftDifficulty || defaults.craftDifficulty;
}

function normalizeCombatProfile(value = {}, source = {}) {
  const raw = value && typeof value === 'object' ? value : {};
  const auto = source?.automation && typeof source.automation === 'object' ? source.automation : {};
  const wf = source?.workbookFields && typeof source.workbookFields === 'object' ? source.workbookFields : {};
  const weaponClass = cleanString(source.weaponClass ?? wf['Weapon Class'] ?? wf['Attack Type']);
  const damageText = cleanString(raw.damage ?? auto.attackDamage ?? auto.damage ?? source.damage ?? wf['Attack Damage'] ?? wf['Damage']);
  const damageType = cleanString(raw.damageType ?? auto.attackDamageType ?? auto.damageType ?? source.damageType ?? wf['Attack Damage Type'] ?? wf['Damage Type']);
  const conditionName = cleanString(raw.conditionName ?? auto.conditionName ?? auto.condition ?? wf['Condition Name'] ?? wf['condition_applies'] ?? wf['Condition Application']);
  const allowed = normalizeStringArray(raw.allowedLimbs ?? wf['Body Part (Gear Is Attached To for Health)']);
  const damageTypes = Array.from(new Set([...normalizeStringArray(raw.damageTypes), ...normalizeStringArray(damageType)]));
  const targetClass = cleanString(raw.targetClass ?? auto.targetClass ?? wf['Target Class']);
  const profile = {
    enabled: normalizeBooleanish(raw.enabled, false) || !!(weaponClass || damageText || damageType || targetClass || conditionName || auto.attackType || auto.enabled),
    attackType: cleanString(raw.attackType ?? auto.attackType ?? weaponClass),
    attackProfileName: cleanString(raw.attackProfileName ?? auto.attackProfileName ?? wf['Attack Profile Name']),
    damage: damageText,
    damageType,
    damageTypes,
    targetClass,
    targetDisposition: cleanString(raw.targetDisposition ?? wf['Target Disposition']) || 'enemy',
    targetTags: normalizeStringArray(raw.targetTags ?? wf['Target Tags']),
    targetLimb: cleanString(raw.targetLimb ?? wf['Target Limb']) || 'torso',
    allowedLimbs: allowed,
    allowCalledShots: normalizeBooleanish(raw.allowCalledShots, !!(weaponClass || damageText)),
    calledShotMultiplier: Math.max(1, toNumber(raw.calledShotMultiplier ?? wf['Called Shot Multiplier'], 2)),
    calledShotDifficultyBonus: Math.max(0, toNumber(raw.calledShotDifficultyBonus ?? wf['Called Shot Difficulty Bonus'], 0)),
    defenseInteraction: cleanString(raw.defenseInteraction ?? auto.defenseInteraction ?? wf['Defense Interaction']),
    conditionApplication: cleanString(raw.conditionApplication ?? auto.conditionApplication ?? wf['Condition Application'] ?? wf['Condition Interaction'] ?? wf['condition_applies']),
    appliesCondition: normalizeBooleanish(raw.appliesCondition ?? auto.appliesCondition ?? wf['Applies Condition'], !!conditionName),
    conditionName,
    conditionDuration: cleanString(raw.conditionDuration ?? wf['Condition Duration / Trigger'] ?? wf['Duration / Trigger'] ?? wf['Duration']),
    requiresConcentration: normalizeBooleanish(raw.requiresConcentration ?? auto.requiresConcentration ?? wf['Requires Concentration'], false),
    saveResistType: cleanString(raw.saveResistType ?? auto.saveResistType ?? wf['Save / Resist Type']),
    templateShape: cleanString(raw.templateShape ?? auto.templateShape ?? wf['Template Shape']),
    rangeTemplate: cleanString(raw.rangeTemplate ?? auto.rangeTemplate ?? wf['Range Template'] ?? source.range ?? wf['Range']),
    maxTargets: Math.max(0, toInt(raw.maxTargets ?? auto.maxTargets ?? wf['Max Targets'] ?? wf['Targets'], 0)),
    templateDistance: Math.max(0, toNumber(raw.templateDistance ?? auto.templateDistance ?? wf['Template Distance'], 0)),
    templateWidth: Math.max(0, toNumber(raw.templateWidth ?? auto.templateWidth ?? wf['Template Width'], 0)),
    templateAngle: Math.max(0, toNumber(raw.templateAngle ?? auto.templateAngle ?? wf['Template Angle'], 0)),
    templateColor: cleanString(raw.templateColor ?? auto.templateColor ?? wf['Template Color']),
    templatePlaceable: normalizeBooleanish(raw.templatePlaceable ?? auto.templatePlaceable ?? wf['Template Placeable'], false),
    areaAffectsAllies: normalizeBooleanish(raw.areaAffectsAllies ?? auto.areaAffectsAllies ?? wf['Area Affects Allies'], false),
    areaAffectsEnemies: normalizeBooleanish(raw.areaAffectsEnemies ?? auto.areaAffectsEnemies ?? wf['Area Affects Enemies'], true),
    resolutionModel: cleanString(raw.resolutionModel ?? auto.resolutionModel ?? wf['Resolution Model']),
    linkedSkill: cleanString(raw.linkedSkill ?? auto.linkedSkill ?? wf['Linked Skill']),
    linkedAttribute: cleanString(raw.linkedAttribute ?? auto.linkedAttribute ?? wf['Linked Attribute']),
    opposedSkill: cleanString(raw.opposedSkill ?? auto.opposedSkill ?? wf['Opposed Skill']),
    opposedAttribute: cleanString(raw.opposedAttribute ?? auto.opposedAttribute ?? wf['Opposed Attribute']),
    sheetImpactType: cleanString(raw.sheetImpactType ?? auto.sheetImpactType ?? wf['Sheet Impact Type']),
    activationMode: cleanString(raw.activationMode ?? auto.activationMode ?? wf['Activation Mode'] ?? wf['activation_mode']),
    resourceCost: cleanString(raw.resourceCost ?? auto.resourceCost ?? wf['Resource Cost'] ?? wf['Activation Cost']),
    duration: cleanString(raw.duration ?? auto.duration ?? wf['Duration / Sustain'] ?? wf['Duration']),
    sustain: cleanString(raw.sustain ?? auto.sustain ?? wf['Sustain']),
    macroSlug: cleanString(raw.macroSlug ?? auto.macroSlug ?? wf['Effect ID / Macro Slug'] ?? wf['linked_effect_or_macro'])
  };
  return profile;
}

function normalizeNumberObject(value = {}, keys = [], fallback = 0) {
  const raw = value && typeof value === 'object' ? value : {};
  return Object.fromEntries(keys.map(key => [key, toInt(raw[key], fallback)]));
}

const ATTRIBUTES = ['mind', 'precision', 'tact', 'power', 'resistance'];

const LIMB_DEFAULTS = {
  head: 5,
  leftArm: 6,
  rightArm: 6,
  torso: 10,
  leftLeg: 6,
  rightLeg: 6,
  handsFeet: 3, leftHand: 3, rightHand: 3, leftFoot: 3, rightFoot: 3
};

function normalizeCurrency(resources = {}) {
  const currency = resources.currency && typeof resources.currency === 'object' ? resources.currency : {};
  const tc = Math.max(0, toInt(currency.tc ?? resources.tc, 0));
  return {
    tc,
    plumes: Math.max(0, toInt(currency.plumes, 0)),
    nibs: Math.max(0, toInt(currency.nibs, 0))
  };
}

function normalizePendingChoices(value) {
  if (!Array.isArray(value)) return [];
  return value.map(choice => {
    if (typeof choice === 'string') return { category: 'item', text: choice, quantity: 1, source: '', sourceKey: '', kitSourceId: '', kitSourceKey: '', choiceKey: '', originKey: '', uuid: '', type: '', minTier: 0, maxTier: 0, allowManual: false, grantMode: '', preventDuplicateWithinSource: false, localLanguagePrompt: false };
    const raw = choice ?? {};
    return {
      category: String(raw.category ?? 'item'),
      text: String(raw.text ?? raw.name ?? ''),
      quantity: Math.max(1, toInt(raw.quantity, 1)),
      source: String(raw.source ?? ''),
      sourceKey: String(raw.sourceKey ?? ''),
      kitSourceId: String(raw.kitSourceId ?? ''),
      kitSourceKey: String(raw.kitSourceKey ?? ''),
      choiceKey: String(raw.choiceKey ?? raw.kitChoiceKey ?? ''),
      originKey: String(raw.originKey ?? ''),
      uuid: String(raw.uuid ?? ''),
      type: String(raw.type ?? ''),
      minTier: Math.max(0, toInt(raw.minTier ?? raw.filter?.minTier, 0)),
      maxTier: Math.max(0, toInt(raw.maxTier ?? raw.filter?.maxTier, 0)),
      allowManual: !!raw.allowManual,
      filter: raw.filter && typeof raw.filter === 'object' ? raw.filter : {},
      options: normalizeStringArray(raw.options),
      allowedTypes: normalizeStringArray(raw.allowedTypes),
      requiredTags: normalizeStringArray(raw.requiredTags),
      preferredTags: normalizeStringArray(raw.preferredTags),
      excludedTags: normalizeStringArray(raw.excludedTags),
      orGroup: String(raw.orGroup ?? ''),
      grantMode: String(raw.grantMode ?? raw.languageGrantMode ?? ''),
      preventDuplicateWithinSource: normalizeBooleanish(raw.preventDuplicateWithinSource, false),
      localLanguagePrompt: normalizeBooleanish(raw.localLanguagePrompt, false)
    };
  }).filter(choice => choice.text || choice.uuid);
}


function normalizeGrantLanguage(value) {
  if (value && typeof value === 'object') {
    return {
      name: String(value.name ?? value.language ?? value.text ?? '').trim(),
      grantMode: String(value.grantMode ?? value.mode ?? 'full').trim() || 'full',
      spoken: value.spoken == null ? null : normalizeBooleanish(value.spoken, false),
      read: value.read == null ? null : normalizeBooleanish(value.read, false),
      write: value.write == null ? null : normalizeBooleanish(value.write, false),
      notes: String(value.notes ?? '')
    };
  }
  return { name: String(value ?? '').trim(), grantMode: 'full', spoken: null, read: null, write: null, notes: '' };
}

function normalizeGrantItem(value) {
  const raw = value ?? {};
  return {
    uuid: String(raw.uuid ?? ''),
    name: String(raw.name ?? ''),
    type: String(raw.type ?? 'gear'),
    quantity: Math.max(1, toInt(raw.quantity, 1)),
    system: raw.system && typeof raw.system === 'object' ? raw.system : {},
    notes: String(raw.notes ?? '')
  };
}

function normalizeGrants(grants = {}) {
  const raw = grants && typeof grants === 'object' ? grants : {};
  return {
    items: Array.isArray(raw.items) ? raw.items.map(normalizeGrantItem).filter(i => i.uuid || i.name) : [],
    languages: Array.isArray(raw.languages) ? raw.languages.map(normalizeGrantLanguage).filter(l => l.name) : normalizeStringArray(raw.languages).map(name => ({ name, grantMode: 'full', spoken: null, read: null, write: null, notes: '' })),
    stats: normalizeNumberObject(raw.stats, ATTRIBUTES, 0),
    freeStatPoints: Math.max(0, toInt(raw.freeStatPoints, 0)),
    attributeCaps: normalizeNumberObject(raw.attributeCaps, ATTRIBUTES, -1),
    attributeLocks: normalizeNumberObject(raw.attributeLocks, ATTRIBUTES, -1),
    choices: normalizePendingChoices(raw.choices),
    resources: {
      currency: normalizeCurrency(raw.resources ?? {}),
      rations: Math.max(0, toInt(raw.resources?.rations, 0)),
      water: Math.max(0, toInt(raw.resources?.water, 0)),
      corruption: Math.max(0, toNumber(raw.resources?.corruption, 0)),
      dynamicPower: Math.max(0, toNumber(raw.resources?.dynamicPower ?? raw.resources?.power, 0))
    },
    conditions: normalizeStringArray(raw.conditions),
    effects: Array.isArray(raw.effects) ? raw.effects.filter(e => e && typeof e === 'object') : []
  };
}

function defineCurrencySchema() {
  return new fields.SchemaField({
    tc: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    plumes: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    nibs: new fields.NumberField({ integer: true, initial: 0, min: 0 })
  });
}

function defineStatsSchema(initial = 0) {
  return new fields.SchemaField({
    mind: new fields.NumberField({ integer: true, initial }),
    precision: new fields.NumberField({ integer: true, initial }),
    tact: new fields.NumberField({ integer: true, initial }),
    power: new fields.NumberField({ integer: true, initial }),
    resistance: new fields.NumberField({ integer: true, initial })
  });
}

function defineChoiceSchema() {
  return new fields.SchemaField({
    category: new fields.StringField({ initial: 'item' }),
    text: new fields.StringField({ initial: '' }),
    quantity: new fields.NumberField({ integer: true, initial: 1, min: 1 }),
    source: new fields.StringField({ initial: '' }),
    sourceKey: new fields.StringField({ initial: '' }),
    kitSourceId: new fields.StringField({ initial: '' }),
    kitSourceKey: new fields.StringField({ initial: '' }),
    choiceKey: new fields.StringField({ initial: '' }),
    originKey: new fields.StringField({ initial: '' }),
    uuid: new fields.StringField({ initial: '' }),
    type: new fields.StringField({ initial: '' }),
    minTier: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    maxTier: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    allowManual: new fields.BooleanField({ initial: false }),
    filter: new fields.ObjectField({ initial: {} }),
    options: new fields.ArrayField(new fields.StringField({ initial: '' })),
    allowedTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
    requiredTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
    preferredTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
    excludedTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
    orGroup: new fields.StringField({ initial: '' }),
    grantMode: new fields.StringField({ initial: '' }),
    preventDuplicateWithinSource: new fields.BooleanField({ initial: false }),
    localLanguagePrompt: new fields.BooleanField({ initial: false })
  });
}

function defineGrantsSchema() {
  return new fields.SchemaField({
    items: new fields.ArrayField(new fields.SchemaField({
      uuid: new fields.StringField({ initial: '' }),
      name: new fields.StringField({ initial: '' }),
      type: new fields.StringField({ initial: 'gear' }),
      quantity: new fields.NumberField({ integer: true, initial: 1, min: 1 }),
      system: new fields.ObjectField({ initial: {} }),
      notes: new fields.StringField({ initial: '' })
    })),
    languages: new fields.ArrayField(new fields.SchemaField({
      name: new fields.StringField({ initial: '' }),
      grantMode: new fields.StringField({ initial: 'full' }),
      spoken: new fields.BooleanField({ nullable: true, initial: null }),
      read: new fields.BooleanField({ nullable: true, initial: null }),
      write: new fields.BooleanField({ nullable: true, initial: null }),
      notes: new fields.StringField({ initial: '' })
    })),
    stats: defineStatsSchema(0),
    freeStatPoints: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    attributeCaps: defineStatsSchema(-1),
    attributeLocks: defineStatsSchema(-1),
    choices: new fields.ArrayField(defineChoiceSchema()),
    resources: new fields.SchemaField({
      currency: defineCurrencySchema(),
      rations: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      water: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      corruption: new fields.NumberField({ initial: 0, min: 0 }),
      dynamicPower: new fields.NumberField({ initial: 0, min: 0 })
    }),
    conditions: new fields.ArrayField(new fields.StringField({ initial: '' })),
    effects: new fields.ArrayField(new fields.ObjectField({ initial: {} }))
  });
}


function defineFaithSchema() {
  return new fields.SchemaField({
    religion: new fields.StringField({ initial: '' }),
    deity: new fields.StringField({ initial: '' }),
    electronicGod: new fields.StringField({ initial: '' }),
    divineExpressionNotes: new fields.StringField({ initial: '' })
  });
}

function defineCorruptionStateSchema() {
  return new fields.SchemaField({
    tier: new fields.NumberField({ integer: true, initial: 0, min: 0, max: 7 }),
    physicalManifestation: new fields.StringField({ initial: '' }),
    mentalManifestation: new fields.StringField({ initial: '' }),
    tactPenalty: new fields.NumberField({ integer: true, initial: 0 }),
    powerOutputBonus: new fields.NumberField({ integer: true, initial: 0 }),
    thresholdWarning: new fields.StringField({ initial: '' }),
    sourcePageRef: new fields.StringField({ initial: '' }),
    gmOverride: new fields.BooleanField({ initial: false }),
    overrideNotes: new fields.StringField({ initial: '' })
  });
}


function normalizeConditionClocks(value) {
  if (!Array.isArray(value)) return [];
  return value.map(clock => {
    const raw = clock && typeof clock === 'object' ? clock : {};
    return {
      id: String(raw.id || foundry.utils.randomID?.() || Math.random().toString(36).slice(2)),
      statusId: String(raw.statusId || ''),
      name: String(raw.name || raw.statusId || 'Condition Clock'),
      source: String(raw.source || ''),
      clockType: String(raw.clockType || 'manual'),
      lastEvent: String(raw.lastEvent || ''),
      limb: String(raw.limb || ''),
      current: Math.max(0, toInt(raw.current, 0)),
      max: Math.max(1, toInt(raw.max, 3)),
      severity: Math.max(0, toInt(raw.severity, 1)),
      nextEffect: String(raw.nextEffect || ''),
      notes: String(raw.notes || ''),
      active: raw.active !== false,
      resolved: !!raw.resolved
    };
  }).filter(clock => clock.statusId || clock.name);
}

function defineConditionClockSchema() {
  return new fields.SchemaField({
    id: new fields.StringField({ initial: '' }),
    statusId: new fields.StringField({ initial: '' }),
    name: new fields.StringField({ initial: '' }),
    source: new fields.StringField({ initial: '' }),
    clockType: new fields.StringField({ initial: 'manual' }),
    lastEvent: new fields.StringField({ initial: '' }),
    limb: new fields.StringField({ initial: '' }),
    current: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    max: new fields.NumberField({ integer: true, initial: 3, min: 1 }),
    severity: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
    nextEffect: new fields.StringField({ initial: '' }),
    notes: new fields.StringField({ initial: '' }),
    active: new fields.BooleanField({ initial: true }),
    resolved: new fields.BooleanField({ initial: false })
  });
}

class CrichtonisCommonActorData extends foundry.abstract.TypeDataModel {
  static migrateData(source, options = {}) {
    // V14 migrates partial update payloads too. Never populate absent fields in a patch.
    if (options.partial) { if(source&&Object.hasOwn(source,"skills"))source.skills=sourceSkillRows(source.skills);if(source&&Object.hasOwn(source,"languages"))source.languages=normalizeActorLanguages(source.languages);return super.migrateData(source, options); }
    source ??= {};
    source.languages = normalizeActorLanguages(source.languages);
    source.skills = sourceSkillRows(source.skills);
    source.creation ??= {};
    source.creation.furthestStep ??= source.creation.step || 'identity';
    source.creation.pendingChoices = normalizePendingChoices(source.creation.pendingChoices);
    source.creation.resolvedKitSources = normalizeStringArray(source.creation.resolvedKitSources);
    source.creation.resolvedKitChoiceKeys = normalizeStringArray(source.creation.resolvedKitChoiceKeys);
    source.creation.appliedKitGrantSummary = normalizeStringArray(source.creation.appliedKitGrantSummary);
    source.creation.resolvedKitChoiceSummary = normalizeStringArray(source.creation.resolvedKitChoiceSummary);
    source.creation.freeStatPoints = Math.max(0, toInt(source.creation.freeStatPoints, 0));
    source.creation.earnedFreeStatPoints = Math.max(0, toInt(source.creation.earnedFreeStatPoints, source.creation.freeStatPoints));
    source.creation.spentStatPoints = normalizeNumberObject(source.creation.spentStatPoints, ATTRIBUTES, 0);
    source.creation.grantedStatPoints = normalizeNumberObject(source.creation.grantedStatPoints, ATTRIBUTES, 0);
    source.creation.spentGrantedStatPoints = normalizeNumberObject(source.creation.spentGrantedStatPoints, ATTRIBUTES, 0);
    source.creation.packageStatMods = normalizeNumberObject(source.creation.packageStatMods, ATTRIBUTES, 0);
    source.creation.finalAttributes = normalizeNumberObject(source.creation.finalAttributes, ATTRIBUTES, 3);
    source.creation.kitResolutionComplete = normalizeBoolean(source.creation.kitResolutionComplete, false);
    source.creation.kitResolutionSelectionKey = String(source.creation.kitResolutionSelectionKey ?? '');
    source.creation.attributeCaps = normalizeNumberObject(source.creation.attributeCaps, ATTRIBUTES, -1);
    source.creation.attributeLocks = normalizeNumberObject(source.creation.attributeLocks, ATTRIBUTES, -1);

    source.attributes ??= {};
    for (const key of ATTRIBUTES) source.attributes[key] = Math.max(0, toInt(source.attributes[key], 3));

    source.movement ??= {};
    source.movement.speed = Math.max(0, toInt(source.movement.speed, 60));
    source.movement.effectiveSpeed = Math.max(0, toInt(source.movement.effectiveSpeed, source.movement.speed));
    source.movement.travelSpeed = Math.max(0, toInt(source.movement.travelSpeed, source.movement.effectiveSpeed));
    source.movement.dodgeDistance = Math.max(0, toInt(source.movement.dodgeDistance, Math.floor(source.movement.effectiveSpeed / 2)));

    source.faith ??= {};
    for (const key of ['religion', 'deity', 'electronicGod', 'divineExpressionNotes']) source.faith[key] = String(source.faith[key] ?? '');
    source.corruptionState ??= {};
    for (const key of ['physicalManifestation', 'mentalManifestation', 'thresholdWarning', 'sourcePageRef', 'overrideNotes']) source.corruptionState[key] = String(source.corruptionState[key] ?? '');
    source.conditionClocks = normalizeConditionClocks(source.conditionClocks);
    source.vendor = normalizeVendorData(source.vendor);
    source.asset = normalizeAssetSheetData(source.asset, source.asset?.kind || '');
    source.physical ??= {};
    source.physical.height = cleanString(source.physical.height);
    source.physical.weight = cleanString(source.physical.weight);
    source.physical.carriedPassengerWeight = Math.max(0, toNumber(source.physical.carriedPassengerWeight, 0));
    source.physical.sizeCategory = cleanString(source.physical.sizeCategory) || 'medium';
    source.communication ??= { knownLanguages: [], commandLanguage: '', understandsSpeech: false, speaks: false, reads: false, telepathicLink: false, personality: '' };
    if (!Array.isArray(source.communication.knownLanguages)) source.communication.knownLanguages = normalizeStringArray(source.communication.knownLanguages);
    source.assetSystems ??= { componentProfile: '', components: [], coreGemUuid: '', fuelGemUuid: '', gemContext: '', exhaustContext: '', moduleHardpoints: [], combatActions: [] };

    source.resources ??= {};
    source.resources.currency = normalizeCurrency(source.resources);
    source.resources.tc = source.resources.currency.tc; // legacy shim for old actor data and old sheet fields
    source.resources.corruption = Math.max(0, toNumber(source.resources.corruption, 0));
    source.resources.dynamicPower = Math.max(0, toNumber(source.resources.dynamicPower ?? source.resources.power, 0));
    for (const key of ['rations', 'water']) source.resources[key] = Math.max(0, toInt(source.resources[key], 0));

    source.encumbrance ??= {};
    source.encumbrance.carriedWeight = Math.max(0, toNumber(source.encumbrance.carriedWeight, 0));
    source.encumbrance.capacity = Math.max(0, toNumber(source.encumbrance.capacity, 0));
    source.encumbrance.penalty = Math.max(0, toInt(source.encumbrance.penalty, 0));
    source.encumbrance.overburdened = !!source.encumbrance.overburdened;
    source.encumbrance.mountVehicleCapacity = Math.max(0, toNumber(source.encumbrance.mountVehicleCapacity, 0));

    source.limbs ??= {};
    if (source.legacyExtremityPending === undefined && source.limbs.handsFeet && !source.limbs.leftHand) source.legacyExtremityPending = source.limbs.handsFeet.hp !== source.limbs.handsFeet.max || !!source.limbs.handsFeet.wounded || source.limbs.handsFeet.max !== 3;
    for (const [limb, defaultMax] of Object.entries(LIMB_DEFAULTS)) {
      const raw = source.limbs[limb] ??= {};
      const rawMax = toInt(raw.max, defaultMax);
      const rawHp = toInt(raw.hp, rawMax);
      const recoveredFromBrokenZero = rawMax <= 0 && rawHp <= 0;
      raw.max = Math.max(0, recoveredFromBrokenZero ? defaultMax : rawMax);
      raw.hp = clampInt(recoveredFromBrokenZero ? raw.max : rawHp, 0, raw.max || Infinity);
      raw.wounded = raw.hp * 2 < raw.max;
    }
    return super.migrateData(source, options);
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    this.languages = normalizeActorLanguages(this.languages);
    this.creation.pendingChoices = normalizePendingChoices(this.creation.pendingChoices);
    this.creation.freeStatPoints = Math.max(0, toInt(this.creation.freeStatPoints, 0));
    this.creation.earnedFreeStatPoints = Math.max(0, toInt(this.creation.earnedFreeStatPoints, this.creation.freeStatPoints));
    this.creation.spentStatPoints = normalizeNumberObject(this.creation.spentStatPoints, ATTRIBUTES, 0);
    this.creation.grantedStatPoints = normalizeNumberObject(this.creation.grantedStatPoints, ATTRIBUTES, 0);
    this.creation.spentGrantedStatPoints = normalizeNumberObject(this.creation.spentGrantedStatPoints, ATTRIBUTES, 0);
    this.creation.packageStatMods = normalizeNumberObject(this.creation.packageStatMods, ATTRIBUTES, 0);
    this.creation.finalAttributes = normalizeNumberObject(this.creation.finalAttributes, ATTRIBUTES, 3);
    this.creation.kitResolutionComplete = normalizeBoolean(this.creation.kitResolutionComplete, false);
    this.creation.kitResolutionSelectionKey = String(this.creation.kitResolutionSelectionKey ?? '');
    this.faith ??= {};
    for (const key of ['religion', 'deity', 'electronicGod', 'divineExpressionNotes']) this.faith[key] = String(this.faith[key] ?? '');
    this.corruptionState ??= {};
    for (const key of ['physicalManifestation', 'mentalManifestation', 'thresholdWarning', 'sourcePageRef', 'overrideNotes']) this.corruptionState[key] = String(this.corruptionState[key] ?? '');
    this.conditionClocks = normalizeConditionClocks(this.conditionClocks);
    this.vendor = normalizeVendorData(this.vendor);
    this.asset = normalizeAssetSheetData(this.asset, this.asset?.kind || '');
    this.physical ??= {};
    this.physical.height = cleanString(this.physical.height);
    this.physical.weight = cleanString(this.physical.weight);
    this.physical.heightValue = Math.max(0, toNumber(this.physical.heightValue, toNumber(String(this.physical.height).match(/\d+(?:\.\d+)?/)?.[0], 0)));
    this.physical.heightUnit = cleanString(this.physical.heightUnit) || 'ft';
    this.physical.weightValue = Math.max(0, toNumber(this.physical.weightValue, toNumber(String(this.physical.weight).match(/\d+(?:\.\d+)?/)?.[0], 0)));
    this.physical.weightUnit = cleanString(this.physical.weightUnit) || 'lb';
    this.physical.carriedPassengerWeight = Math.max(0, toNumber(this.physical.carriedPassengerWeight, 0));
    this.physical.passengers = Array.isArray(this.physical.passengers) ? this.physical.passengers : [];
    this.physical.sizeCategory = cleanString(this.physical.sizeCategory) || 'medium';
    this.communication ??= { knownLanguages: [], commandLanguage: '', understandsSpeech: false, speaks: false, reads: false, telepathicLink: false, personality: '' };
    if (!Array.isArray(this.communication.knownLanguages)) this.communication.knownLanguages = normalizeStringArray(this.communication.knownLanguages);
    this.assetSystems ??= { componentProfile: '', components: [], coreGemUuid: '', fuelGemUuid: '', gemContext: '', exhaustContext: '', moduleHardpoints: [], combatActions: [] };
    this.resources.currency = normalizeCurrency(this.resources);
    this.resources.tc = this.resources.currency.tc;
    this.resources.corruption = Math.max(0, toNumber(this.resources.corruption, 0));
    this.resources.dynamicPower = Math.max(0, toNumber(this.resources.dynamicPower ?? this.resources.power, 0));
    for (const key of ['rations', 'water']) this.resources[key] = Math.max(0, toInt(this.resources[key], 0));
    this.movement.speed = Math.max(0, toInt(this.movement.speed, 60));
    this.movement.effectiveSpeed = Math.max(0, toInt(this.movement.effectiveSpeed, this.movement.speed));
    this.movement.travelSpeed = Math.max(0, toInt(this.movement.travelSpeed, this.movement.effectiveSpeed));
    this.movement.dodgeDistance = Math.max(0, toInt(this.movement.dodgeDistance, Math.floor(this.movement.effectiveSpeed / 2)));
    for (const key of ATTRIBUTES) this.attributes[key] = Math.max(0, toInt(this.attributes[key], 0));
    for (const [limbKey, defaultMax] of Object.entries(LIMB_DEFAULTS)) {
      const limb = this.limbs[limbKey] ??= {};
      const brokenZero = toInt(limb.max, defaultMax) <= 0 && toInt(limb.hp, defaultMax) <= 0;
      limb.max = Math.max(0, brokenZero ? defaultMax : toInt(limb.max, defaultMax));
      limb.hp = clampInt(brokenZero ? limb.max : limb.hp, 0, limb.max || Infinity);
      limb.wounded = limb.hp * 2 < limb.max;
    }
  }

  static defineSchema() {
    return {
      // Source-backed optional metadata and mechanical fields (0.12.5).
      activation: new fields.ObjectField({initial:{}}),
      allowedLimbTargets: new fields.ArrayField(new fields.StringField()),
      attackDamage: new fields.StringField({initial:''}),
      attackDamageType: new fields.StringField({initial:''}),
      attackProfileName: new fields.StringField({initial:''}),
      attackTypes: new fields.ArrayField(new fields.StringField()),
      automation: new fields.ObjectField({initial:{}}),
      calledShotEligible: new fields.BooleanField({initial:false}),
      combatProfile: new fields.ObjectField({initial:{}}),
      conditionApplication: new fields.StringField({initial:''}),
      conditionNames: new fields.ArrayField(new fields.StringField()),
      creationSearchable: new fields.BooleanField({initial:false}),
      creationSearchableScope: new fields.StringField({initial:''}),
      damageTypes: new fields.ArrayField(new fields.StringField()),
      defaultLimbTarget: new fields.StringField({initial:''}),
      defenseInteraction: new fields.StringField({initial:''}),
      economy: new fields.ObjectField({initial:{}}),
      hardpointTypes: new fields.ArrayField(new fields.StringField()),
      limbCoverage: new fields.ArrayField(new fields.StringField()),
      links: new fields.ObjectField({initial:{}}),
      movementMode: new fields.StringField({initial:''}),
      rangeTemplate: new fields.StringField({initial:''}),
      recordRole: new fields.StringField({initial:''}),
      referenceOnly: new fields.BooleanField({initial:false}),
      saveResistType: new fields.StringField({initial:''}),
      targetClass: new fields.StringField({initial:''}),
      templateShape: new fields.StringField({initial:''}),
      traversalTags: new fields.ArrayField(new fields.StringField()),
      workbookFields: new fields.ObjectField({initial:{}}),
      biography: new fields.HTMLField({ initial: '' }),
      player: new fields.StringField({ initial: '' }),
      faction: new fields.StringField({ initial: '' }),
      society: new fields.StringField({ initial: '' }),
      species: new fields.StringField({ initial: '' }),
      occupation: new fields.StringField({ initial: '' }),
      background: new fields.StringField({ initial: '' }),
      communityWork: new fields.StringField({ initial: '' }),
      physical: new fields.SchemaField({
        height: new fields.StringField({ initial: '' }),
        heightValue: new fields.NumberField({ initial: 0, min: 0 }),
        heightUnit: new fields.StringField({ initial: 'ft' }),
        weight: new fields.StringField({ initial: '' }),
        weightValue: new fields.NumberField({ initial: 0, min: 0 }),
        weightUnit: new fields.StringField({ initial: 'lb' }),
        carriedPassengerWeight: new fields.NumberField({ initial: 0, min: 0 }),
        passengers: new fields.ArrayField(new fields.ObjectField({ initial: {} })),
        sizeCategory: new fields.StringField({ initial: 'medium' })
      }),
      communication: new fields.ObjectField({ initial: { knownLanguages: [], commandLanguage: '', understandsSpeech: false, speaks: false, reads: false, telepathicLink: false, personality: '' } }),
      assetSystems: new fields.ObjectField({ initial: { componentProfile: '', components: [], coreGemUuid: '', fuelGemUuid: '', gemContext: '', exhaustContext: '', moduleHardpoints: [], combatActions: [] } }),
      languages: new fields.ArrayField(new fields.SchemaField({
      name: new fields.StringField({ initial: '' }),
      grantMode: new fields.StringField({ initial: 'legacyUnknown' }),
      spoken: new fields.BooleanField({ nullable: true, initial: null }),
      read: new fields.BooleanField({ nullable: true, initial: null }),
      write: new fields.BooleanField({ nullable: true, initial: null }),
      notes: new fields.StringField({ initial: '' })
    })),
      conditionClocks: new fields.ArrayField(defineConditionClockSchema()),
      vendor: new fields.ObjectField({ initial: { enabled: false, vendorType: 'general-goods', buyModifier: 1, sellModifier: 1, scarcityTags: [], stockRefresh: '', servicesText: '', repairServicesText: '', craftingServicesText: '', factionReputationNotes: '', tradeRestrictions: '', currenciesAccepted: ['TC', 'water', 'rations', 'barter'], settlementJournalUuid: '', canonicalVendor: false, notes: '' } }),
      asset: defineAssetActorSchema(''),
      creation: new fields.SchemaField({
        finalized: new fields.BooleanField({ initial: false }),
        step: new fields.StringField({ initial: 'identity' }),
        furthestStep: new fields.StringField({ initial: 'identity' }),
        freeStatPoints: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        earnedFreeStatPoints: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        spentStatPoints: defineStatsSchema(0),
        grantedStatPoints: defineStatsSchema(0),
        spentGrantedStatPoints: defineStatsSchema(0),
        packageStatMods: defineStatsSchema(0),
        finalAttributes: defineStatsSchema(3),
        pendingChoices: new fields.ArrayField(defineChoiceSchema()),
        resolvedKitSources: new fields.ArrayField(new fields.StringField({ initial: '' })),
        resolvedKitChoiceKeys: new fields.ArrayField(new fields.StringField({ initial: '' })),
        appliedKitGrantSummary: new fields.ArrayField(new fields.StringField({ initial: '' })),
        resolvedKitChoiceSummary: new fields.ArrayField(new fields.StringField({ initial: '' })),
        attributeCaps: defineStatsSchema(-1),
        attributeLocks: defineStatsSchema(-1),
        kitResolutionComplete: new fields.BooleanField({ initial: false }),
        kitResolutionSelectionKey: new fields.StringField({ initial: '' })
      }),
      attributes: new fields.SchemaField({
        mind: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
        precision: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
        tact: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
        power: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
        resistance: new fields.NumberField({ integer: true, initial: 3, min: 0 })
      }),
      movement: new fields.SchemaField({
        speed: new fields.NumberField({ integer: true, initial: 60, min: 0 }),
        effectiveSpeed: new fields.NumberField({ integer: true, initial: 60, min: 0 }),
        travelSpeed: new fields.NumberField({ integer: true, initial: 60, min: 0 }),
        dodgeDistance: new fields.NumberField({ integer: true, initial: 30, min: 0 }),
        conditionPenalty: new fields.NumberField({ integer: true, initial: 0, min: 0 })
      }),
      resources: new fields.SchemaField({
        dynamicPower: new fields.NumberField({ initial: 0, min: 0 }),
        corruption: new fields.NumberField({ initial: 0, min: 0 }),
        tc: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        currency: defineCurrencySchema(),
        rations: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        water: new fields.NumberField({ integer: true, initial: 0, min: 0 })
      }),
      encumbrance: new fields.SchemaField({
        carriedWeight: new fields.NumberField({ initial: 0, min: 0 }),
        capacity: new fields.NumberField({ initial: 0, min: 0 }),
        penalty: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        overburdened: new fields.BooleanField({ initial: false }),
        mountVehicleCapacity: new fields.NumberField({ initial: 0, min: 0 })
      }),
      combat: new fields.SchemaField({
        cover: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        skipNextTurn: new fields.BooleanField({ initial: false }),
        actionLockedUntilTurn: new fields.StringField({ initial: '' }),
        dying: new fields.BooleanField({ initial: false })
      }),
      survival: new fields.SchemaField({
        daysWithoutFood: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        daysWithoutWater: new fields.NumberField({ integer: true, initial: 0, min: 0 })
      }),
      travel: new fields.SchemaField({
        activeMountVehicleId: new fields.StringField({ initial: '' }),
        activeMountVehicleName: new fields.StringField({ initial: '' })
      }),
      faith: defineFaithSchema(),
      corruptionState: defineCorruptionStateSchema(),
      legacyExtremityPending: new fields.BooleanField({ initial: false }),
      limbs: new fields.SchemaField({
        head: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 5, min: 0 }), max: new fields.NumberField({ integer: true, initial: 5, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        leftArm: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 6, min: 0 }), max: new fields.NumberField({ integer: true, initial: 6, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        rightArm: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 6, min: 0 }), max: new fields.NumberField({ integer: true, initial: 6, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        torso: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 10, min: 0 }), max: new fields.NumberField({ integer: true, initial: 10, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        leftLeg: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 6, min: 0 }), max: new fields.NumberField({ integer: true, initial: 6, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        rightLeg: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 6, min: 0 }), max: new fields.NumberField({ integer: true, initial: 6, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        handsFeet: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 3, min: 0 }), max: new fields.NumberField({ integer: true, initial: 3, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        leftHand: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 3, min: 0 }), max: new fields.NumberField({ integer: true, initial: 3, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        rightHand: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 3, min: 0 }), max: new fields.NumberField({ integer: true, initial: 3, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        leftFoot: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 3, min: 0 }), max: new fields.NumberField({ integer: true, initial: 3, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        rightFoot: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 3, min: 0 }), max: new fields.NumberField({ integer: true, initial: 3, min: 0 }), wounded: new fields.BooleanField({ initial: false }) })
      }),
      skills: new fields.ArrayField(new fields.SchemaField({
        name: new fields.StringField({ required: true, initial: '' }),
        attribute: new fields.StringField({ initial: 'mind' }),
        rank: new fields.NumberField({ integer: true, initial: 0, min: 0, max: 3 }),
        confirmed: new fields.BooleanField({initial:true})
      })),
      freeformFeatures: new fields.ArrayField(new fields.StringField({ initial: '' })),
      notes: new fields.HTMLField({ initial: '' }),
      wastemasterNotes: new fields.HTMLField({ initial: '' })
    };
  }
}

export class CrichtonisCharacterData extends CrichtonisCommonActorData {}
export class CrichtonisNpcData extends CrichtonisCommonActorData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      archetype: new fields.StringField({ initial: '' }),
      role: new fields.StringField({ initial: '' }),
      threat: new fields.StringField({ initial: '' }),
      tactics: new fields.HTMLField({ initial: '' }),
      importSuggestions: new fields.ObjectField({ initial: {} }),
      sourcePageRef: new fields.StringField({ initial: '' })
    };
  }
}

export class CrichtonisCompanionData extends CrichtonisCommonActorData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      archetype: new fields.StringField({ initial: 'companion' }),
      role: new fields.StringField({ initial: '' }),
      threat: new fields.StringField({ initial: '' }),
      tactics: new fields.HTMLField({ initial: '' }),
      companionType: new fields.StringField({ initial: 'animal' }),
      bond: new fields.StringField({ initial: '' }),
      commandMode: new fields.StringField({ initial: '' }),
      carryingRole: new fields.StringField({ initial: '' }),
      importSuggestions: new fields.ObjectField({ initial: {} }),
      sourcePageRef: new fields.StringField({ initial: '' })
    };
  }
}

export class CrichtonisVehicleActorData extends CrichtonisCommonActorData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      archetype: new fields.StringField({ initial: 'vehicle' }),
      role: new fields.StringField({ initial: '' }),
      threat: new fields.StringField({ initial: '' }),
      tactics: new fields.HTMLField({ initial: '' }),
      vehicle: new fields.ObjectField({ initial: { vehicleType: '', crew: '', capacity: '', handling: '', terrain: '', fuel: '', cargoNotes: '', moduleNotes: '', conditionNotes: '' } }),
      importSuggestions: new fields.ObjectField({ initial: {} }),
      sourcePageRef: new fields.StringField({ initial: '' })
    };
  }
}

class CrichtonisCommonItemData extends foundry.abstract.TypeDataModel {
  static migrateData(source, options = {}) {
    // V14 migrates partial update payloads too. Never populate absent fields in a patch.
    if (options.partial) return super.migrateData(source, options);
    source ??= {};
    // Missing or null legacy approval is neutral; preserve explicit approvals and denials.
    if (source.approvalStatus == null) source.approvalStatus = "";
    applyEconomyDefaults(source);
    source.choiceTags = normalizeStringArray(source.choiceTags);
    source.creationPromptTypes = normalizeStringArray(source.creationPromptTypes);
    source.creationSearchable = normalizeBoolean(source.creationSearchable, true);
    source.creationSearchableScope = cleanString(source.creationSearchableScope) || (source.creationSearchable === false ? 'gmReferenceOnly' : 'generalChoice');
    source.referenceOnly = normalizeBoolean(source.referenceOnly, false);
    if (source.referenceOnly) source.creationSearchable = false;
    source.applyOnDrop = normalizeBoolean(source.applyOnDrop, true);
    source.controlledAsset = normalizeControlledAssetData(source.controlledAsset);
    source.gemSlotTypes = normalizeStringArray(source.gemSlotTypes);
    source.embeddedGems = normalizeStringArray(source.embeddedGems);
    source.socketedGemEffects = normalizeStringArray(source.socketedGemEffects);
    source.installedModules = normalizeStringArray(source.installedModules);
    for (const path of ['attackTypes', 'damageTypes', 'conditionNames', 'allowedLimbTargets', 'limbCoverage', 'targetTags', 'traversalTags', 'hardpointTypes']) {
      source[path] = normalizeStringArray(source[path]);
    }
    source.calledShotEligible = normalizeBoolean(source.calledShotEligible, false);
    if (source.module) {
      source.module.compatibleMounts = normalizeStringArray(source.module.compatibleMounts);
      source.module.actionGrants = normalizeStringArray(source.module.actionGrants);
    }
    source.combatProfile = normalizeCombatProfile(source.combatProfile, source);
    if (source.consumableData) {
      source.consumableData.conditionCures = normalizeStringArray(source.consumableData.conditionCures);
      source.consumableData.conditionApplies = normalizeStringArray(source.consumableData.conditionApplies);
      source.consumableData.ingredientTags = normalizeStringArray(source.consumableData.ingredientTags);
    }
    source.resistDamageTypes = normalizeStringArray(source.resistDamageTypes);
    source.vulnerableDamageTypes = normalizeStringArray(source.vulnerableDamageTypes);
    source.quantity = Math.max(0, toInt(source.quantity, 1));
    source.spent = Math.max(0, toInt(source.spent, 0));
    source.itemHealth = Math.max(0, toInt(source.itemHealth, 0));
    source.grants = normalizeGrants(source.grants);
    if (source.affinity && typeof source.affinity === 'object') {
      source.affinity.grantedAbilities = normalizeStringArray(source.affinity.grantedAbilities);
      source.affinity.progressionHistory = Array.isArray(source.affinity.progressionHistory) ? source.affinity.progressionHistory.filter(e => e && typeof e === 'object') : [];
    }
    source.progression ??= {};
    source.progression.grantedAbilities = normalizeStringArray(source.progression.grantedAbilities);
    source.progression.linkedItemIds = normalizeStringArray(source.progression.linkedItemIds);
    source.progression.linkedActionIds = normalizeStringArray(source.progression.linkedActionIds);
    source.progression.progressionHistory = Array.isArray(source.progression.progressionHistory) ? source.progression.progressionHistory.filter(e => e && typeof e === 'object') : [];
    source.progression.currentTier = clampInt(source.progression.currentTier ?? source.tier ?? 0, 0, 12);
    source.progression.maxTier = clampInt(source.progression.maxTier ?? source.progression.currentTier ?? 0, 0, 12);
    source.progression.packageEnabled = source.progression.packageEnabled !== false;
    source.progression.canAdvance = !!source.progression.canAdvance;
    source.grantedAbilities = normalizeStringArray(source.grantedAbilities);
    source.compatibleSlots = normalizeStringArray(source.compatibleSlots);
    return super.migrateData(source, options);
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    this.choiceTags = normalizeStringArray(this.choiceTags);
    this.creationPromptTypes = normalizeStringArray(this.creationPromptTypes);
    this.referenceOnly = this.referenceOnly === true;
    this.creationSearchableScope = cleanString(this.creationSearchableScope) || (this.creationSearchable === false || this.referenceOnly ? 'gmReferenceOnly' : 'generalChoice');
    this.creationSearchable = this.referenceOnly ? false : this.creationSearchable !== false;
    this.applyOnDrop = this.applyOnDrop !== false;
    this.controlledAsset = normalizeControlledAssetData(this.controlledAsset);
    this.gemSlotTypes = normalizeStringArray(this.gemSlotTypes);
    this.embeddedGems = normalizeStringArray(this.embeddedGems);
    this.socketedGemEffects = normalizeStringArray(this.socketedGemEffects);
    this.attackTypes = normalizeStringArray(this.attackTypes);
    this.damageTypes = normalizeStringArray(this.damageTypes);
    this.conditionNames = normalizeStringArray(this.conditionNames);
    this.allowedLimbTargets = normalizeStringArray(this.allowedLimbTargets);
    this.limbCoverage = normalizeStringArray(this.limbCoverage);
    this.targetTags = normalizeStringArray(this.targetTags);
    this.traversalTags = normalizeStringArray(this.traversalTags);
    this.hardpointTypes = normalizeStringArray(this.hardpointTypes);
    if (this.installedModules) this.installedModules = normalizeStringArray(this.installedModules);
    if (this.module) {
      this.module.compatibleMounts = normalizeStringArray(this.module.compatibleMounts);
      this.module.actionGrants = normalizeStringArray(this.module.actionGrants);
    }
    this.combatProfile = normalizeCombatProfile(this.combatProfile, this);
    if (this.consumableData) {
      this.consumableData.conditionCures = normalizeStringArray(this.consumableData.conditionCures);
      this.consumableData.conditionApplies = normalizeStringArray(this.consumableData.conditionApplies);
      this.consumableData.ingredientTags = normalizeStringArray(this.consumableData.ingredientTags);
    }
    if (this.resistDamageTypes) this.resistDamageTypes = normalizeStringArray(this.resistDamageTypes);
    if (this.vulnerableDamageTypes) this.vulnerableDamageTypes = normalizeStringArray(this.vulnerableDamageTypes);
    if (this.affinity) {
      this.affinity.grantedAbilities = normalizeStringArray(this.affinity.grantedAbilities);
      this.affinity.progressionHistory = Array.isArray(this.affinity.progressionHistory) ? this.affinity.progressionHistory : [];
    }
    if (this.progression) {
      this.progression.grantedAbilities = normalizeStringArray(this.progression.grantedAbilities);
      this.progression.linkedItemIds = normalizeStringArray(this.progression.linkedItemIds);
      this.progression.linkedActionIds = normalizeStringArray(this.progression.linkedActionIds);
      this.progression.progressionHistory = Array.isArray(this.progression.progressionHistory) ? this.progression.progressionHistory : [];
      this.progression.currentTier = clampInt(this.progression.currentTier ?? this.tier ?? 0, 0, 12);
      this.progression.maxTier = clampInt(this.progression.maxTier ?? this.progression.currentTier ?? 0, 0, 12);
      this.progression.packageEnabled = this.progression.packageEnabled !== false;
      this.progression.canAdvance = !!this.progression.canAdvance;
    }
    if (this.grantedAbilities) this.grantedAbilities = normalizeStringArray(this.grantedAbilities);
    if (this.compatibleSlots) this.compatibleSlots = normalizeStringArray(this.compatibleSlots);
    this.quantity = Math.max(0, toInt(this.quantity, 1));
    this.spent = Math.max(0, toInt(this.spent, 0));
    this.itemHealth = Math.max(0, toInt(this.itemHealth, 0));
  }

  static defineSchema() {
    return {
      // Source-backed optional metadata and mechanical fields (0.12.5).
      active: new fields.BooleanField({initial:true}),
      affinitySourceLabel: new fields.StringField({initial:''}),
      armorMod: new fields.ObjectField({initial:{}}),
      aspect: new fields.StringField({initial:''}),
      assetAccessory: new fields.ObjectField({initial:{}}),
      attackType: new fields.StringField({initial:''}),
      audit: new fields.ObjectField({initial:{}}),
      automationMode: new fields.StringField({initial:''}),
      bookAuditNotes: new fields.StringField({initial:''}),
      cargoCapacity: new fields.ObjectField({initial:{}}),
      chatCipher: new fields.StringField({initial:''}),
      chatDisplayNotes: new fields.StringField({initial:''}),
      chatFont: new fields.StringField({initial:''}),
      cipher: new fields.StringField({initial:''}),
      conditionalCaps: new fields.ArrayField(new fields.ObjectField()),
      conditionalEffects: new fields.ArrayField(new fields.ObjectField()),
      consumesAmmo: new fields.BooleanField({initial:false}),
      containerData: new fields.ObjectField({initial:{}}),
      corruption: new fields.NumberField({initial:null,nullable:true,required:false}),
      craftingPromptFields: new fields.ArrayField(new fields.StringField()),
      creationUse: new fields.StringField({initial:''}),
      disabled: new fields.BooleanField({initial:false}),
      equipped: new fields.BooleanField({initial:false}),
      finalizationActivationDefault: new fields.StringField({initial:''}),
      finalizationActivationPrompt: new fields.BooleanField({initial:false}),
      folderHint: new fields.StringField({initial:''}),
      font: new fields.StringField({initial:''}),
      fontAssignableByWM: new fields.BooleanField({initial:false}),
      futureAuditNotes: new fields.ArrayField(new fields.StringField()),
      gemEffectAutomationReviewed: new fields.BooleanField({initial:false}),
      gemHost: new fields.SchemaField({contexts:new fields.ArrayField(new fields.StringField()),socketCapacity:new fields.NumberField({initial:null,nullable:true,required:false,min:0}),acceptedGemSizes:new fields.ArrayField(new fields.StringField()),socketNotes:new fields.StringField({initial:''})}),
      gemSize: new fields.StringField({initial:''}),
      gemSlots: new fields.NumberField({initial:null,nullable:true,required:false}),
      gemType: new fields.StringField({initial:''}),
      generatedFromCanonicalGem: new fields.BooleanField({initial:false}),
      gmApprovalRequired: new fields.BooleanField({initial:false}),
      gmApprovedPsyPowerSupport: new fields.BooleanField({initial:false}),
      gmCreateItemPrompt: new fields.BooleanField({initial:false}),
      grantCount: new fields.StringField({initial:''}),
      grantMode: new fields.StringField({initial:''}),
      grantType: new fields.StringField({initial:''}),
      grantedAbilities: new fields.ArrayField(new fields.StringField()),
      humanReviewApproved: new fields.BooleanField({initial:false}),
      humanReviewNeeded: new fields.BooleanField({initial:false}),
      installLimit: new fields.NumberField({initial:null,nullable:true,required:false}),
      installSlots: new fields.ArrayField(new fields.StringField()),
      installed: new fields.BooleanField({initial:false}),
      languageCrossLink: new fields.StringField({initial:''}),
      languageRoot: new fields.StringField({initial:''}),
      legacyAttributeReferences: new fields.ObjectField({initial:{}}),
      linkedLanguage: new fields.StringField({initial:''}),
      linkedLanguageReference: new fields.StringField({initial:''}),
      linkedLanguageUuid: new fields.StringField({initial:''}),
      loaderFrameUpgradeEligible: new fields.BooleanField({initial:false}),
      localLanguageTemplate: new fields.BooleanField({initial:false}),
      mantledOneGemSuit: new fields.BooleanField({initial:false}),
      maxTier: new fields.NumberField({initial:null,nullable:true,required:false}),
      movement: new fields.ObjectField({initial:{}}),
      optionalLanguage: new fields.BooleanField({initial:false}),
      oracleManifestationWorkflow: new fields.StringField({initial:''}),
      placeholderDataRemoved: new fields.BooleanField({initial:false}),
      powerLevel: new fields.NumberField({initial:null,nullable:true,required:false}),
      prerequisites: new fields.StringField({initial:''}),
      progressionFamily: new fields.StringField({initial:''}),
      progressionTier: new fields.NumberField({initial:null,nullable:true,required:false}),
      psyCard: new fields.ObjectField({initial:{}}),
      psyCardSchemaVersion: new fields.StringField({initial:''}),
      psychicRollCard: new (fields.AnyField??fields.ObjectField)({initial:null,nullable:true,required:false,serializable:true}),
      randomEffects: new fields.ArrayField(new fields.StringField()),
      rareGemIntegrationNotes: new fields.StringField({initial:''}),
      recordRole: new fields.StringField({initial:''}),
      resolvedTargetTab: new fields.StringField({initial:''}),
      reviewStatus: new fields.StringField({initial:''}),
      rules: new fields.ArrayField(new fields.StringField()),
      script: new fields.StringField({initial:''}),
      selectableInCreationDropdowns: new fields.BooleanField({initial:false}),
      service: new fields.BooleanField({initial:false}),
      socketedGemInstallNote: new fields.StringField({initial:''}),
      sourceAliases: new fields.ObjectField({initial:{}}),
      sourceFile: new fields.StringField({initial:''}),
      sourceGemName: new fields.StringField({initial:''}),
      sourceGemUuid: new fields.StringField({initial:''}),
      sourceRaw: new fields.ObjectField({initial:{}}),
      sourceStatus: new fields.StringField({initial:''}),
      statsText: new fields.StringField({initial:''}),
      structuredCargo: new fields.ObjectField({initial:{}}),
      structuredSpeed: new fields.ObjectField({initial:{}}),
      toolData: new fields.ObjectField({initial:{}}),
      upgradeMode: new fields.StringField({initial:''}),
      validation: new fields.ObjectField({initial:{}}),
      wizardReady: new fields.BooleanField({initial:false}),
      workflowButtons: new fields.ArrayField(new fields.ObjectField()),
      written: new fields.BooleanField({initial:false}),
      approvalStatus: new fields.StringField({initial:'',blank:true,nullable:false,choices:['','pending','approved','rejected']}),
      creationPendingApproval: new fields.BooleanField({initial:false}),
      maxItemHealth: new fields.NumberField({initial:null,nullable:true,required:false,min:0}),
      itemHealthMax: new fields.NumberField({initial:null,nullable:true,required:false,min:0}),
      tacticalSpeed: new fields.NumberField({initial:null,nullable:true,required:false,min:0}),
      block: new fields.NumberField({initial:null,nullable:true,required:false,min:0}),
      blockRating: new fields.NumberField({initial:null,nullable:true,required:false,min:0}),
      fromOrigin: new fields.BooleanField({initial:false}),
      oracleManifestation: new fields.BooleanField({initial:false}),
      oracleSacredSiteAmplification: new fields.BooleanField({initial:false}),
      oracleSacredSiteNotes: new fields.StringField({initial:''}),
      description: new fields.HTMLField({ initial: '' }),
      category: new fields.StringField({ initial: '' }),
      subtype: new fields.StringField({ initial: '' }),
      selectionGroup: new fields.StringField({ initial: '' }),
      creationSearchable: new fields.BooleanField({ initial: true }),
      creationSearchableScope: new fields.StringField({ initial: 'generalChoice' }),
      referenceOnly: new fields.BooleanField({ initial: false }),
      applyOnDrop: new fields.BooleanField({ initial: true }),
      controlledAsset: defineControlledAssetItemSchema(),
      creationLabel: new fields.StringField({ initial: '' }),
      creationPromptTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
      choiceTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
      itemClass: new fields.StringField({ initial: '' }),
      tier: new fields.StringField({ initial: '' }),
      size: new fields.StringField({ initial: '' }),
      quality: new fields.StringField({ initial: 'common' }),
      weight: new fields.StringField({ initial: '' }),
      value: new fields.StringField({ initial: '' }),
      rarity: new fields.StringField({ initial: '' }),
      craftable: new fields.BooleanField({ initial: false }),
      craftDifficulty: new fields.StringField({ initial: '' }),
      itemHealth: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      quantity: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
      spent: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      consumable: new fields.BooleanField({ initial: false }),
      fromKit: new fields.BooleanField({ initial: false }),
      container: new fields.StringField({ initial: '' }),
      containerId: new fields.StringField({ initial: '' }),
      storageSort: new fields.NumberField({ integer: true, initial: 0 }),
      maxWeight: new fields.StringField({ initial: '' }),
      notes: new fields.StringField({ initial: '' }),
      gemSlotTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
      embeddedGems: new fields.ArrayField(new fields.StringField({ initial: '' })),
      gemPowerSource: new fields.StringField({ initial: '' }),
      socketedGemSummary: new fields.StringField({ initial: '' }),
      socketedGemEffects: new fields.ArrayField(new fields.StringField({ initial: '' })),
      socketedGemDetails: new fields.ArrayField(new fields.ObjectField({ initial: {} })),
      gemEffectSummary: new fields.StringField({ initial: '' }),
      contextualGemEffects: new fields.ObjectField({ initial: {} }),
      linkedContextualEffectTable: new fields.StringField({ initial: '' }),
      installedUpgrades: new fields.ArrayField(new fields.ObjectField({ initial: {} })),
      installedIn: new fields.StringField({ initial: '' }),
      inventoryState: new fields.StringField({ initial: '' }),
      activeSocketedEffects: new fields.BooleanField({ initial: false }),
      bodyIntegrated: new fields.BooleanField({ initial: false }),
      contributesCorruptionWhenOwned: new fields.BooleanField({ initial: false }),
      requiresActiveUseForCorruption: new fields.BooleanField({ initial: true }),
      rareGemIntegration: new fields.BooleanField({ initial: false }),
      installedUpgradeCapacity: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      installedUpgradeCapacityOverrideRole: new fields.StringField({ initial: '' }),
      railSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      engravingSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      embeddedSpellbrands: new fields.ArrayField(new fields.ObjectField({ initial: {} })),
      economy: new fields.ObjectField({ initial: {} }),
      rulesModifiers: new fields.ObjectField({ initial: {} }),
      passiveEffects: new fields.ObjectField({ initial: {} }),
      activationEffects: new fields.ObjectField({ initial: {} }),
      effectAutomationMode: new fields.StringField({ initial: '' }),
      bonuses: new fields.StringField({ initial: '' }),
      drawbacks: new fields.StringField({ initial: '' }),
      sourcePageRef: new fields.StringField({ initial: '' }),
      combatProfile: defineCombatProfileSchema(),
      attackTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
      damageTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
      attackProfileName: new fields.StringField({ initial: '' }),
      attackDamage: new fields.StringField({ initial: '' }),
      attackDamageType: new fields.StringField({ initial: '' }),
      targetClass: new fields.StringField({ initial: '' }),
      targetTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
      rangeTemplate: new fields.StringField({ initial: '' }),
      templateShape: new fields.StringField({ initial: '' }),
      calledShotEligible: new fields.BooleanField({ initial: false }),
      defaultLimbTarget: new fields.StringField({ initial: 'torso' }),
      allowedLimbTargets: new fields.ArrayField(new fields.StringField({ initial: '' })),
      limbCoverage: new fields.ArrayField(new fields.StringField({ initial: '' })),
      defenseInteraction: new fields.StringField({ initial: '' }),
      conditionApplication: new fields.StringField({ initial: '' }),
      conditionNames: new fields.ArrayField(new fields.StringField({ initial: '' })),
      saveResistType: new fields.StringField({ initial: '' }),
      movementMode: new fields.StringField({ initial: '' }),
      traversalTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
      hardpointTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
      activation: defineActivationSchema(),
      automation: defineAutomationSchema(),
      functionalStatus: new fields.StringField({ initial: '' }),
      actionClassification: new fields.StringField({ initial: '' }),
      humanReviewNotes: new fields.StringField({ initial: '' }),
      workbookFields: new fields.ObjectField({ initial: {} }),
      links: new fields.ObjectField({ initial: {} }),
      requirements: new fields.ObjectField({ initial: {} }),
      progression: defineProgressionSchema(),
      linkedAbility: new fields.ObjectField({ initial: {} }),
      sheetImpact: new fields.ObjectField({ initial: {} }),
      install: new fields.ObjectField({ initial: {} }),
      vehicleSystems: new fields.ObjectField({ initial: {} }),
      grants: defineGrantsSchema()
    };
  }
}

export class CrichtonisWeaponData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      weaponClass: new fields.StringField({ initial: 'ranged' }),
      trained: new fields.BooleanField({ initial: false }),
      equipped: new fields.BooleanField({ initial: true }),
      range: new fields.StringField({ initial: '' }),
      damage: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
      damageType: new fields.StringField({ initial: 'stabbing' }),
      reload: new fields.StringField({ initial: '' }),
      speed: new fields.StringField({ initial: '' }),
      gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      consumesAmmo: new fields.BooleanField({ initial: false }),
      linkedAmmoItemId: new fields.StringField({ initial: '' }),
      ammoItemName: new fields.StringField({ initial: '' }),
      ammoKind: new fields.StringField({ initial: '' }),
      shotsPerUse: new fields.NumberField({ integer: true, initial: 1, min: 1 }),
      recoverableAmmo: new fields.BooleanField({ initial: true })
    };
  }
}

export class CrichtonisArmorData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      armorBonus: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      equipped: new fields.BooleanField({ initial: true }),
      slot: new fields.StringField({ initial: 'body' }),
      bodyPart: new fields.StringField({ initial: '' }),
      coverage: new fields.StringField({ initial: '' }),
      damageReduction: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      resistDamageTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
      vulnerableDamageTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
      gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 })
    };
  }
}

export class CrichtonisGearData extends CrichtonisCommonItemData {
  static defineSchema() { return { ...super.defineSchema(), equipped: new fields.BooleanField({ initial: false }), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }) }; }
}


export class CrichtonisServiceData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      serviceCategory: new fields.StringField({ initial: 'service' }),
      serviceNotes: new fields.StringField({ initial: '' }),
      noPhysicalWeight: new fields.BooleanField({ initial: true })
    };
  }
}

export class CrichtonisAmmoData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      ammoKind: new fields.StringField({ initial: 'generic' }),
      damageType: new fields.StringField({ initial: '' }),
      recoverable: new fields.BooleanField({ initial: true }),
      quantity: new fields.NumberField({ integer: true, initial: 20, min: 0 }),
      spent: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      consumable: new fields.BooleanField({ initial: true })
    };
  }
}

function defineActivationSchema() {
  return new fields.SchemaField({
    actionType: new fields.StringField({ initial: '' }),
    cost: new fields.StringField({ initial: '' }),
    range: new fields.StringField({ initial: '' }),
    target: new fields.StringField({ initial: '' }),
    duration: new fields.StringField({ initial: '' }),
    trigger: new fields.StringField({ initial: '' }),
    requirements: new fields.StringField({ initial: '' })
  });
}

function defineAutomationSchema() {
  return new fields.SchemaField({
    enabled: new fields.BooleanField({ initial: false }),
    rollAttribute: new fields.StringField({ initial: '' }),
    difficulty: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
    bonus: new fields.NumberField({ integer: true, initial: 0 }),
    output: new fields.StringField({ initial: '' }),
    effect: new fields.StringField({ initial: '' }),
    condition: new fields.StringField({ initial: '' }),
    damage: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    damageType: new fields.StringField({ initial: '' }),
    attackType: new fields.StringField({ initial: '' }),
    saveAttribute: new fields.StringField({ initial: '' }),
    consumesQuantity: new fields.BooleanField({ initial: false }),
    resolutionModel: new fields.StringField({ initial: '' }),
    linkedSkill: new fields.StringField({ initial: '' }),
    linkedAttribute: new fields.StringField({ initial: '' }),
    opposedSkill: new fields.StringField({ initial: '' }),
    opposedAttribute: new fields.StringField({ initial: '' }),
    sheetImpactType: new fields.StringField({ initial: '' }),
    attackProfileName: new fields.StringField({ initial: '' }),
    attackDamage: new fields.StringField({ initial: '' }),
    attackDamageType: new fields.StringField({ initial: '' }),
    defenseInteraction: new fields.StringField({ initial: '' }),
    appliesCondition: new fields.BooleanField({ initial: false }),
    conditionName: new fields.StringField({ initial: '' }),
    requiresConcentration: new fields.BooleanField({ initial: false }),
    targetClass: new fields.StringField({ initial: '' }),
    rangeTemplate: new fields.StringField({ initial: '' }),
    createsLinkedItem: new fields.BooleanField({ initial: false }),
    linkedActionEffectId: new fields.StringField({ initial: '' }),
    linkedActionEffectType: new fields.StringField({ initial: '' }),
    linkedActionEffectName: new fields.StringField({ initial: '' }),
    activationMode: new fields.StringField({ initial: '' }),
    resourceCost: new fields.StringField({ initial: '' }),
    duration: new fields.StringField({ initial: '' }),
    sustain: new fields.StringField({ initial: '' }),
    saveResistType: new fields.StringField({ initial: '' }),
    templateShape: new fields.StringField({ initial: '' }),
    maxTargets: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    templateDistance: new fields.NumberField({ initial: 0, min: 0 }),
    templateWidth: new fields.NumberField({ initial: 0, min: 0 }),
    templateAngle: new fields.NumberField({ initial: 0, min: 0 }),
    templateColor: new fields.StringField({ initial: '' }),
    templatePlaceable: new fields.BooleanField({ initial: false }),
    areaAffectsAllies: new fields.BooleanField({ initial: false }),
    areaAffectsEnemies: new fields.BooleanField({ initial: true }),
    stackingRule: new fields.StringField({ initial: '' }),
    conditionApplication: new fields.StringField({ initial: '' }),
    macroSlug: new fields.StringField({ initial: '' })
  });
}

function defineCombatProfileSchema() {
  return new fields.SchemaField({
    enabled: new fields.BooleanField({ initial: false }),
    attackType: new fields.StringField({ initial: '' }),
    attackProfileName: new fields.StringField({ initial: '' }),
    damage: new fields.StringField({ initial: '' }),
    damageType: new fields.StringField({ initial: '' }),
    damageTypes: new fields.ArrayField(new fields.StringField({ initial: '' })),
    targetClass: new fields.StringField({ initial: '' }),
    targetDisposition: new fields.StringField({ initial: 'enemy' }),
    targetTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
    targetLimb: new fields.StringField({ initial: 'torso' }),
    allowedLimbs: new fields.ArrayField(new fields.StringField({ initial: '' })),
    allowCalledShots: new fields.BooleanField({ initial: true }),
    calledShotMultiplier: new fields.NumberField({ initial: 2, min: 1 }),
    calledShotDifficultyBonus: new fields.NumberField({ initial: 0, min: 0 }),
    defenseInteraction: new fields.StringField({ initial: '' }),
    conditionApplication: new fields.StringField({ initial: '' }),
    appliesCondition: new fields.BooleanField({ initial: false }),
    conditionName: new fields.StringField({ initial: '' }),
    conditionDuration: new fields.StringField({ initial: '' }),
    requiresConcentration: new fields.BooleanField({ initial: false }),
    saveResistType: new fields.StringField({ initial: '' }),
    templateShape: new fields.StringField({ initial: '' }),
    rangeTemplate: new fields.StringField({ initial: '' }),
    maxTargets: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    templateDistance: new fields.NumberField({ initial: 0, min: 0 }),
    templateWidth: new fields.NumberField({ initial: 0, min: 0 }),
    templateAngle: new fields.NumberField({ initial: 0, min: 0 }),
    templateColor: new fields.StringField({ initial: '' }),
    templatePlaceable: new fields.BooleanField({ initial: false }),
    areaAffectsAllies: new fields.BooleanField({ initial: false }),
    areaAffectsEnemies: new fields.BooleanField({ initial: true }),
    resolutionModel: new fields.StringField({ initial: '' }),
    linkedSkill: new fields.StringField({ initial: '' }),
    linkedAttribute: new fields.StringField({ initial: '' }),
    opposedSkill: new fields.StringField({ initial: '' }),
    opposedAttribute: new fields.StringField({ initial: '' }),
    sheetImpactType: new fields.StringField({ initial: '' }),
    activationMode: new fields.StringField({ initial: '' }),
    resourceCost: new fields.StringField({ initial: '' }),
    duration: new fields.StringField({ initial: '' }),
    sustain: new fields.StringField({ initial: '' }),
    macroSlug: new fields.StringField({ initial: '' })
  });
}

function defineMountModuleSchema() {
  return new fields.SchemaField({
    mountSlot: new fields.StringField({ initial: '' }),
    compatibleMounts: new fields.ArrayField(new fields.StringField({ initial: '' })),
    requiredPower: new fields.StringField({ initial: '' }),
    capacityBonus: new fields.StringField({ initial: '' }),
    speedBonus: new fields.StringField({ initial: '' }),
    hardpointFamily: new fields.StringField({ initial: '' }),
    componentHp: new fields.StringField({ initial: '' }),
    componentHpBonus: new fields.StringField({ initial: '' }),
    hardpointCost: new fields.StringField({ initial: '' }),
    actionGrants: new fields.ArrayField(new fields.StringField({ initial: '' })),
    requiredTraining: new fields.StringField({ initial: '' })
  });
}

function defineConsumableSchema() {
  return new fields.SchemaField({
    uses: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
    maxUses: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
    useAction: new fields.StringField({ initial: '' }),
    effect: new fields.StringField({ initial: '' }),
    duration: new fields.StringField({ initial: '' }),
    spoilage: new fields.StringField({ initial: '' }),
    curativeScope: new fields.StringField({ initial: '' }),
    conditionCures: new fields.ArrayField(new fields.StringField({ initial: '' })),
    conditionApplies: new fields.ArrayField(new fields.StringField({ initial: '' })),
    stackingRule: new fields.StringField({ initial: '' }),
    linkedEffectOrMacro: new fields.StringField({ initial: '' }),
    ingredientTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
    stackable: new fields.BooleanField({ initial: true })
  });
}


function defineProgressionSchema() {
  return new fields.SchemaField({
    packageEnabled: new fields.BooleanField({ initial: true }),
    familyKey: new fields.StringField({ initial: '' }),
    stableId: new fields.StringField({ initial: '' }),
    currentTier: new fields.NumberField({ integer: true, initial: 0, min: 0, max: 12 }),
    maxTier: new fields.NumberField({ integer: true, initial: 0, min: 0, max: 12 }),
    tierLabel: new fields.StringField({ initial: '' }),
    canAdvance: new fields.BooleanField({ initial: false }),
    advancementMode: new fields.StringField({ initial: 'wastemaster' }),
    advancementNotes: new fields.StringField({ initial: '' }),
    sourcePack: new fields.StringField({ initial: '' }),
    sourceSheet: new fields.StringField({ initial: '' }),
    grantedAbilities: new fields.ArrayField(new fields.StringField({ initial: '' })),
    linkedItemIds: new fields.ArrayField(new fields.StringField({ initial: '' })),
    linkedActionIds: new fields.ArrayField(new fields.StringField({ initial: '' })),
    successorIds: new fields.ArrayField(new fields.StringField({ initial: '' })),
    predecessorIds: new fields.ArrayField(new fields.StringField({ initial: '' })),
    progressionHistory: new fields.ArrayField(new fields.ObjectField({ initial: {} }))
  });
}

export class CrichtonisFeatData extends CrichtonisCommonItemData {
  static defineSchema() { return { ...super.defineSchema(), prerequisites: new fields.StringField({ initial: '' }), activation: defineActivationSchema(), automation: defineAutomationSchema() }; }
}
export class CrichtonisPsyPowerData extends CrichtonisCommonItemData {
  static defineSchema() { return { ...super.defineSchema(), tier: new fields.NumberField({ integer: true, initial: 1, min: 1, max: 3 }), activation: defineActivationSchema(), automation: defineAutomationSchema(), corruptionCost: new fields.NumberField({ initial: 0, min: 0 }), drawback: new fields.StringField({ initial: '' }), severity: new fields.StringField({ initial: '' }) }; }
}
export class CrichtonisMutationData extends CrichtonisCommonItemData {
  static defineSchema() { return { ...super.defineSchema(), tier: new fields.NumberField({ integer: true, initial: 1, min: 1, max: 3 }), activation: defineActivationSchema(), automation: defineAutomationSchema(), drawback: new fields.StringField({ initial: '' }), biologicalTag: new fields.StringField({ initial: '' }) }; }
}
export class CrichtonisAugmentationData extends CrichtonisCommonItemData {
  static defineSchema() { return { ...super.defineSchema(), output: new fields.StringField({ initial: '' }), installed: new fields.BooleanField({ initial: false }), bodySlot: new fields.StringField({ initial: '' }), powerSource: new fields.StringField({ initial: '' }), strain: new fields.NumberField({ integer: true, initial: 0, min: 0 }), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }), activation: defineActivationSchema(), automation: defineAutomationSchema() }; }
}
export class CrichtonisMountData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), speed: new fields.StringField({ initial: '' }), terrain: new fields.StringField({ initial: '' }), capacity: new fields.StringField({ initial: '' }), handling: new fields.StringField({ initial: '' }), bonuses: new fields.StringField({ initial: '' }), drawbacks: new fields.StringField({ initial: '' }), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }), moduleSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }), installedModules: new fields.ArrayField(new fields.StringField({ initial: '' })), automation: defineAutomationSchema() }; } }
export class CrichtonisVehicleData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), speed: new fields.StringField({ initial: '' }), terrain: new fields.StringField({ initial: '' }), capacity: new fields.StringField({ initial: '' }), handling: new fields.StringField({ initial: '' }), crew: new fields.StringField({ initial: '' }), fuel: new fields.StringField({ initial: '' }), bonuses: new fields.StringField({ initial: '' }), drawbacks: new fields.StringField({ initial: '' }), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }), moduleSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }), installedModules: new fields.ArrayField(new fields.StringField({ initial: '' })), automation: defineAutomationSchema() }; } }
export class CrichtonisTrinketData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }), activation: defineActivationSchema(), automation: defineAutomationSchema() }; } }
export class CrichtonisConsumableData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), consumable: new fields.BooleanField({ initial: true }), consumableData: defineConsumableSchema(), activation: defineActivationSchema(), automation: defineAutomationSchema() }; } }
export class CrichtonisMaterialData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), materialType: new fields.StringField({ initial: '' }), grade: new fields.StringField({ initial: '' }), craftUses: new fields.StringField({ initial: '' }), automation: defineAutomationSchema() }; } }
export class CrichtonisToolData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), equipped: new fields.BooleanField({ initial: false }), toolUse: new fields.StringField({ initial: '' }), bonuses: new fields.StringField({ initial: '' }), drawbacks: new fields.StringField({ initial: '' }), activation: defineActivationSchema(), automation: defineAutomationSchema() }; } }
export class CrichtonisContainerData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), container: new fields.StringField({ initial: 'container' }), maxWeight: new fields.StringField({ initial: '' }), carriedWeight: new fields.StringField({ initial: '' }), access: new fields.StringField({ initial: '' }) }; } }
export class CrichtonisMountModuleData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), module: defineMountModuleSchema(), activation: defineActivationSchema(), automation: defineAutomationSchema(), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }) }; } }
export class CrichtonisKitData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), grantType: new fields.StringField({ initial: '' }), grantCount: new fields.StringField({ initial: '' }), creationUse: new fields.StringField({ initial: '' }), resolvedTargetTab: new fields.StringField({ initial: '' }), wizardReady: new fields.BooleanField({ initial: false }), automation: defineAutomationSchema() }; } }
export class CrichtonisLanguageData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), spoken: new fields.BooleanField({ initial: true }), read: new fields.BooleanField({ initial: false }), write: new fields.BooleanField({ initial: false }), assignAsSkill: new fields.BooleanField({ initial: false }), creationPrompt: new fields.StringField({ initial: '' }), skillGrantNotes: new fields.StringField({ initial: '' }) }; } }
export class CrichtonisActionData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), activation: defineActivationSchema(), automation: defineAutomationSchema() }; } }
export class CrichtonisSkillData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      attribute: new fields.StringField({ initial: 'mind' }),
      rank: new fields.NumberField({ integer: true, initial: 0, min: 0, max: 3 }),
      maxRank: new fields.NumberField({ integer: true, initial: 3, min: 0, max: 3 }),
      skillGroup: new fields.StringField({ initial: 'general' }),
      skillUse: new fields.StringField({ initial: '' }),
      coreSkill: new fields.BooleanField({ initial: false }),
      usableByActors: new fields.BooleanField({ initial: true }),
      usableByNpcs: new fields.BooleanField({ initial: true }),
      relatedSkills: new fields.ArrayField(new fields.StringField({ initial: '' }))
    };
  }
}
export class CrichtonisArmorModData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), compatibleSlots: new fields.ArrayField(new fields.StringField({ initial: '' })), armorBonus: new fields.NumberField({ integer: true, initial: 0, min: 0 }), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }), automation: defineAutomationSchema() }; } }

function defineSpellbrandSchema() {
  return new fields.SchemaField({
    slotType: new fields.StringField({ initial: 'grip' }),
    installedHostId: new fields.StringField({ initial: '' }),
    installedHostName: new fields.StringField({ initial: '' }),
    triggerMode: new fields.StringField({ initial: '' }),
    singleUse: new fields.BooleanField({ initial: false }),
    consumed: new fields.BooleanField({ initial: false }),
    printPlateRequired: new fields.BooleanField({ initial: false }),
    installed: new fields.BooleanField({ initial: false })
  });
}

function definePrintPlateSchema() {
  return new fields.SchemaField({
    linkedSpellbrandName: new fields.StringField({ initial: '' }),
    triggerPlate: new fields.BooleanField({ initial: true }),
    uses: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
    maxUses: new fields.NumberField({ integer: true, initial: 1, min: 1 }),
    singleUse: new fields.BooleanField({ initial: true }),
    consumed: new fields.BooleanField({ initial: false })
  });
}

function defineSynapsearmSchema() {
  return new fields.SchemaField({
    mkVersion: new fields.StringField({ initial: 'MK1' }),
    bondedActorId: new fields.StringField({ initial: '' }),
    bondedActorName: new fields.StringField({ initial: '' }),
    bondedActorUuid: new fields.StringField({ initial: '' }),
    intelligence: new fields.StringField({ initial: '' }),
    personality: new fields.StringField({ initial: '' }),
    railSlots: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
    installedRailComponents: new fields.ArrayField(new fields.ObjectField({ initial: {} })),
    bodyReplacement: new fields.BooleanField({ initial: false }),
    replacementLimb: new fields.StringField({ initial: '' }),
    powerSource: new fields.StringField({ initial: '' }),
    moduleSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    rareGemIntegration: new fields.BooleanField({ initial: false })
  });
}

export class CrichtonisSpellbrandData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), spellbrand: defineSpellbrandSchema(), activation: defineActivationSchema(), automation: defineAutomationSchema(), combatProfile: defineCombatProfileSchema() }; } }
export class CrichtonisPrintPlateData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), printPlate: definePrintPlateSchema(), activation: defineActivationSchema(), automation: defineAutomationSchema(), combatProfile: defineCombatProfileSchema() }; } }
export class CrichtonisSynapsearmData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), synapsearm: defineSynapsearmSchema(), equipped: new fields.BooleanField({ initial: true }), weaponClass: new fields.StringField({ initial: 'synapsearm' }), damage: new fields.NumberField({ integer: true, initial: 1, min: 0 }), damageType: new fields.StringField({ initial: '' }), range: new fields.StringField({ initial: '' }), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }), activation: defineActivationSchema(), automation: defineAutomationSchema(), combatProfile: defineCombatProfileSchema() }; } }

export class CrichtonisReferenceData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), referenceType: new fields.StringField({ initial: '' }), referenceSlug: new fields.StringField({ initial: '' }), creationWizardUse: new fields.StringField({ initial: '' }) }; } }

function defineToilerAffinitySchema() {
  return new fields.SchemaField({
    baseName: new fields.StringField({ initial: '' }),
    element: new fields.StringField({ initial: '' }),
    currentTier: new fields.NumberField({ integer: true, initial: 1, min: 0, max: 3 }),
    maxTier: new fields.NumberField({ integer: true, initial: 3, min: 1, max: 3 }),
    usesPerDay: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
    usesSpent: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
    advancementMode: new fields.StringField({ initial: 'wastemaster' }),
    advancementNotes: new fields.StringField({ initial: '' }),
    linkedGemName: new fields.StringField({ initial: 'Body-Grown Toiler Shard' }),
    linkedGemItemId: new fields.StringField({ initial: '' }),
    linkedEmbeddedItemHook: new fields.StringField({ initial: '' }),
    stableAffinityId: new fields.StringField({ initial: '' }),
    familyKey: new fields.StringField({ initial: '' }),
    manifestation: new fields.StringField({ initial: '' }),
    parentRecord: new fields.BooleanField({ initial: false }),
    lastResetDay: new fields.StringField({ initial: '' }),
    sourceEffect: new fields.StringField({ initial: '' }),
    sourceDrawback: new fields.StringField({ initial: '' }),
    modeProfiles: new fields.ObjectField({ initial: {} }),
    limits: new fields.ObjectField({ initial: {} }),
    gemType: new fields.StringField({ initial: '' }),
    gemSize: new fields.StringField({ initial: 'Small' }),
    slotSize: new fields.StringField({ initial: 'Small' }),
    powerLevel: new fields.NumberField({ initial: 1, min: 0 }),
    corruption: new fields.NumberField({ initial: 1, min: 0 }),
    grantedAbilities: new fields.ArrayField(new fields.StringField({ initial: '' })),
    progressionHistory: new fields.ArrayField(new fields.ObjectField({ initial: {} }))
  });
}

export class CrichtonisToilerAffinityData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      affinity: defineToilerAffinitySchema(),
      gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      compatibleSlots: new fields.ArrayField(new fields.StringField({ initial: '' })),
      grantedAbilities: new fields.ArrayField(new fields.StringField({ initial: '' })),
      activation: defineActivationSchema(),
      automation: defineAutomationSchema()
    };
  }
}
export class CrichtonisGemData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), encapsulated: new fields.BooleanField({initial:false}), gemType: new fields.StringField({ initial: '' }), gemSize: new fields.StringField({ initial: 'tiny' }), slotSize: new fields.NumberField({ integer: true, initial: 1, min: 0 }), compatibleSlots: new fields.ArrayField(new fields.StringField({ initial: '' })), grantedAbilities: new fields.ArrayField(new fields.StringField({ initial: '' })), powerLevel: new fields.NumberField({ initial: 0, min: 0 }), corruption: new fields.NumberField({ initial: 0, min: 0 }), activation: defineActivationSchema(), automation: defineAutomationSchema() }; } }
export class CrichtonisConditionData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), statusId: new fields.StringField({ initial: '' }), severity: new fields.NumberField({ integer: true, initial: 1, min: 0 }), duration: new fields.StringField({ initial: '' }), curable: new fields.StringField({ initial: '' }), modifiers: new fields.ObjectField({ initial: {} }), damageTypes: new fields.ArrayField(new fields.StringField({ initial: '' })) }; } }
export class CrichtonisOriginData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      kitText: new fields.StringField({ initial: '' }),
      statsText: new fields.StringField({ initial: '' }),
      commonSociety: new fields.StringField({ initial: '' }),
      limitations: new fields.StringField({ initial: '' }),
      family: new fields.StringField({ initial: '' }),
      variant: new fields.StringField({ initial: '' }),
      keyAttributes: new fields.StringField({ initial: '' }),
      statMods: defineStatsSchema(0),
      grants: defineGrantsSchema()
    };
  }
}
