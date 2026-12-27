import { showCricDialog, confirmCricDialog, CricDialogV2 } from '../utils/dialog-v14.mjs';
import { D65_GUIDANCE } from '../services/comet-mutation-service.mjs';
import { flipCoins, requiredSuccesses } from '../dice/coin-roller.mjs';
import { showCoinFlips3D } from '../dice/dice-so-nice-compat.mjs';
import { CrichtonisCompendiumSourceRegistry } from '../utils/compendium-source-registry.mjs';
import { CrichtonisCombatService } from '../services/combat-service.mjs';
import { CrichtonisConditionEngine } from '../services/condition-engine.mjs';
import { CrichtonisMovementService } from '../services/movement-service.mjs';
import { CrichtonisGemSocketManager } from '../services/gem-socket-manager.mjs';
import { CrichtonisGemWorkbenchService } from '../services/gem-workbench-service.mjs';
import { CrichtonisCorruptionService } from '../services/corruption-service.mjs';
import { CrichtonisWoundService } from '../services/wound-service.mjs';
import { CrichtonisApprovalService } from '../services/approval-service.mjs';
import {
  creationChoiceEffectiveType,
  creationChoiceKey,
  choiceSourceKey,
  creationChoiceSourceKey,
  normalizeChoiceKeyPart,
  normalizeHierarchicalChoiceKey
} from '../utils/creation-choice-normalizer.mjs';
import {
  deriveResourceChanges,
  makePlaceholderItem,
  parseAttributeLimits,
  parseChoiceObjects,
  parseFreeStatPoints,
  parseLanguageSignals,
  parseStatMods,
  tokenizeKitText
} from '../utils/kit-parser.mjs';

function limbDifficulty(limb) {
  return { torso: 2, leftArm: 3, rightArm: 3, leftLeg: 3, rightLeg: 3, head: 4, handsFeet: 4 }[limb] ?? 1;
}

function formatFlips(flips) {
  return flips.map(f => (f ? 'Heads' : 'Tails')).join(', ') || 'None';
}

function societyVariantForSelection(society) {
  return {
    'The Lost': 'The Lost',
    'The Degenerates': 'The Degenerates',
    'The Survivalists': 'The Middleway',
    'The Prime Ones': 'The Middleway',
    'The Wild Ones': 'The Middleway'
  }[society] ?? '';
}

function clone(obj) {
  return foundry.utils.deepClone(obj);
}

const CREATION_STAT_KEYS = ['mind', 'precision', 'tact', 'power', 'resistance'];
const CREATION_LIMB_DEFAULTS = {
  head: 5,
  leftArm: 6,
  rightArm: 6,
  torso: 10,
  leftLeg: 6,
  rightLeg: 6,
  handsFeet: 3, leftHand: 3, rightHand: 3, leftFoot: 3, rightFoot: 3
};


function canApproveCrichtonisCreationOverride(user = game.user) {
  const roles = CONST?.USER_ROLES ?? {};
  const assistantRole = Number(roles.ASSISTANT ?? roles.ASSISTANT_GAMEMASTER ?? 3);
  return !!user?.isGM || Number(user?.role ?? 0) >= assistantRole;
}


function isPendingOrDisabledItem(item) {
  const system = item?.system ?? {};
  return system.disabled === true || system.creationPendingApproval === true || String(system.approvalStatus || '').toLowerCase() === 'pending';
}
async function postPersistentCrichtonisApprovalRequest(actor, payload = {}) {
  return CrichtonisApprovalService.post(actor, payload, { whisper: true, createChat: true });
}

function isOverridableCreationBlocker(message = '') {
  return /^GM\/Assistant override required:/i.test(String(message || '').trim());
}

function creationOverrideSelectionKeyForActor(actor) {
  const sys = actor?.system ?? {};
  return ['species', 'society', 'background', 'occupation'].map(k => `${k}:${String(sys[k] || '').trim().toLowerCase()}`).join('|');
}

function isCreationOverrideApprovedForCurrentSelection(actor) {
  const approval = actor?.getFlag?.('crichtonis', 'creationOverrideApproval') ?? {};
  return approval && approval.key === creationOverrideSelectionKeyForActor(actor);
}

function creationSkillPointTotal(skills = []) {
  return (Array.isArray(skills) ? skills : []).reduce((n, skill) => n + Math.max(0, Math.min(3, Number(skill?.rank || 0))), 0);
}

function actorHasNamedItem(actor, pattern) {
  const rx = pattern instanceof RegExp ? pattern : new RegExp(String(pattern || ''), 'i');
  return actor?.items?.some?.(i => rx.test(String(i.name || '')) || rx.test(String(i.type || ''))) ?? false;
}

function unsetPathFromObject(object, path) {
  const parts = String(path || '').split('.').filter(Boolean);
  if (!parts.length) return;
  let target = object;
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (!target || typeof target !== 'object' || !(parts[i] in target)) return;
    target = target[parts[i]];
  }
  if (target && typeof target === 'object') delete target[parts[parts.length - 1]];
}

function stripFinalizedProtectedUpdateData(changed) {
  for (const path of [
    'name', 'img', 'system.species', 'system.society', 'system.background', 'system.occupation',
    'system.attributes', 'system.creation', 'system.languages', 'system.skills', 'system.freeformFeatures'
  ]) unsetPathFromObject(changed, path);
  return changed;
}

function compactObjectIsEmpty(value) {
  if (!value || typeof value !== 'object') return true;
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object') {
      if (!compactObjectIsEmpty(child)) return false;
    } else if (child !== undefined) return false;
  }
  return true;
}

function inferSkillAttributeFromName(name = '') {
  const text = String(name || '').toLowerCase();
  if (/marksmanship|ranged|stealth|evasion|infiltration|agility|flight|climb|ride|swim|escape|burrow/.test(text)) return 'precision';
  if (/athletics|melee|brawl|grappl|might|body|claw|bite|breath|hunting/.test(text)) return 'power';
  if (/resistance|restraint|guard|disease|mutation control/.test(text)) return 'resistance';
  if (/deception|presence|leadership|intimidation|negotiation|empathy|animal|tact|ambush|music|culinary/.test(text)) return 'tact';
  return 'mind';
}

function getPackByName(name) {
  const wanted = String(name || '').trim();
  if (!wanted) return null;
  const direct = game.packs.get(`crichtonis.${wanted}`) || game.packs.get(`world.${wanted}`) || game.packs.get(wanted);
  if (direct) return direct;
  return Array.from(game.packs).find(p => {
    const metadata = p.metadata ?? {};
    const candidates = [
      p.collection, metadata.id, metadata.name, metadata.label, metadata.path,
      metadata.packageName && metadata.name ? `${metadata.packageName}.${metadata.name}` : '',
      metadata.package && metadata.name ? `${metadata.package}.${metadata.name}` : '',
      metadata.packageName && wanted ? `${metadata.packageName}.${wanted}` : '',
      metadata.package && wanted ? `${metadata.package}.${wanted}` : ''
    ].filter(Boolean).map(v => String(v));
    return candidates.some(v => v === wanted || v === `crichtonis.${wanted}` || v === `world.${wanted}` || v.endsWith(`.${wanted}`) || v.endsWith(`/${wanted}.db`) || v.endsWith(`/${wanted}`));
  }) || null;
}


function normalizeChoiceText(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function languageRootForName(value) {
  const text = normalizeChoiceText(value).replace(/^(ancient|modern)\s+/, '').trim();
  if (/\bkings?\b/.test(text)) return 'kings';
  if (/trade\s+talk/.test(text)) return 'trade talk';
  if (/local\s+language/.test(text)) return 'local language';
  return text;
}


function normalizeChoiceTag(value) {
  return String(value ?? '').toLowerCase().replaceAll('_', '-').replace(/\s+/g, '-').trim();
}


function choiceTagArray(value) {
  if (Array.isArray(value)) return value.map(normalizeChoiceTag).filter(Boolean);
  if (value == null) return [];
  return String(value).split(/[,;/|]+/).map(normalizeChoiceTag).filter(Boolean);
}

function normalizeDocumentType(value) {
  const compact = String(value || '').toLowerCase().replace(/\s+/g, '');
  if (compact === 'toileraffinity') return 'toileraffinity';
  if (compact === 'psypower') return 'psypower';
  if (compact === 'mountmodule') return 'mountmodule';
  if (compact === 'armormod') return 'armormod';
  return compact;
}

function compendiumDocumentUuid(pack, doc) {
  const uuid = String(doc?.uuid || '').trim();
  if (uuid && uuid !== 'null' && uuid !== 'undefined') return uuid;
  const id = String(doc?.id || doc?._id || '').trim();
  const collection = String(pack?.collection || '').trim();
  if (id && collection) return `Compendium.${collection}.${id}`;
  return '';
}

function choiceMatchTagsForDoc(doc) {
  const system = doc.system ?? {};
  const tags = new Set([
    ...choiceTagArray(system.choiceTags),
    ...choiceTagArray(system.tags),
    ...choiceTagArray(system.keywords),
    ...choiceTagArray(system.creationPromptTypes),
    system.category, system.subtype, system.itemClass, system.quality,
    system.selectionGroup, system.gemSize, system.weaponClass, system.slot,
    system.progression?.familyKey, system.progression?.tierLabel,
    system.creationLabel, system.applyOnDrop ? 'apply-on-drop' : '',
    system.automation?.resolutionModel
  ].filter(Boolean).map(normalizeChoiceTag));
  const type = normalizeDocumentType(doc.type);
  if (type) tags.add(type);
  return tags;
}

function tierNumberForChoiceDoc(doc, tags = null) {
  const system = doc.system ?? {};
  const source = [
    system.tier, system.level, system.progression?.currentTier, system.progression?.tierLabel,
    ...(tags ? Array.from(tags) : choiceTagArray(system.choiceTags))
  ].filter(v => v !== undefined && v !== null).join(' ');
  const direct = Number(system.tier || system.level || system.progression?.currentTier || 0);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const match = String(source).match(/(?:tier[-\s]*)?(\d+)/i);
  return match ? Number(match[1]) : 0;
}

function choiceDocFamilyKey(doc) {
  const system = doc?.system ?? {};
  const explicit = system.progression?.familyKey || system.familyKey || system.chainKey || system.subtype || system.selectionGroup || '';
  const normalized = normalizeChoiceTag(explicit);
  if (normalized && normalized !== 'mutation' && normalized !== 'augmentation') return normalized;
  const tags = choiceTagArray(system.choiceTags);
  const chainTag = tags.find(tag => /-chain$/.test(tag)) || tags.find(tag => tag && !/^tier-?\d+$/.test(tag) && !['mutation','augmentation','progression-package','auto-stat-grant','common'].includes(tag));
  return normalizeChoiceTag(chainTag || system.category || doc?.type || doc?.name || '');
}

function choiceOptionLabelForDoc(doc) {
  const tier = tierNumberForChoiceDoc(doc);
  const baseName = String(doc?.system?.creationLabel || doc?.name || '').trim() || 'Unnamed';
  const type = String(doc?.type || '').trim();
  if (['mutation', 'augmentation'].includes(type) && tier > 0) return `${baseName} (${tier}) (${type})`;
  return `${baseName} (${type})`;
}

function isTierTwoMutationChoice(choice) {
  const raw = `${choice?.category ?? ''} ${choice?.type ?? ''} ${choice?.text ?? ''} ${(choice?.allowedTypes ?? []).join(' ')} ${(choice?.preferredTags ?? []).join(' ')}`.toLowerCase();
  const maxTier = Number(choice?.maxTier || choice?.filter?.maxTier || 0);
  const allowed = (choice?.allowedTypes ?? []).map(v => String(v || '').toLowerCase().replace(/\s+/g, ''));
  return (String(choice?.category || '').toLowerCase() === 'mutation' || allowed.includes('mutation') || /mutation/.test(raw))
    && (maxTier === 2 || /tier\s*<=\s*2|tier<=2|tier2_with_lower|level\s*2|up to(?: the)? tier\s*2|up to(?: the)? 2 tier/.test(raw));
}

function isTierOneToThreeMutationChoice(choice) {
  const raw = `${choice?.category ?? ''} ${choice?.type ?? ''} ${choice?.text ?? ''} ${(choice?.allowedTypes ?? []).join(' ')} ${(choice?.preferredTags ?? []).join(' ')}`.toLowerCase();
  const maxTier = Number(choice?.maxTier || choice?.filter?.maxTier || 0);
  const allowed = (choice?.allowedTypes ?? []).map(v => String(v || '').toLowerCase().replace(/\s+/g, ''));
  return (String(choice?.category || '').toLowerCase() === 'mutation' || allowed.includes('mutation') || /mutation/.test(raw))
    && (maxTier === 3 || /tier1-3|tier\s*1\s*[-–—]?\s*3|full sequence|one tier 1 mutation, one tier 2 mutation, and one tier 3 mutation/.test(raw));
}

function sameChoiceOptionType(option, type) {
  return normalizeDocumentType(option?.type) === normalizeDocumentType(type);
}

function mutationTierOptions(options, tier) {
  return (options ?? []).filter(option => sameChoiceOptionType(option, 'mutation') && Number(option.tier || 0) === Number(tier));
}

function mutationChainForTarget(targetOption, options) {
  if (!targetOption || !sameChoiceOptionType(targetOption, 'mutation')) return null;
  const targetTier = Number(targetOption.tier || 0);
  if (targetTier <= 0) return null;
  const chain = [targetOption];
  let current = targetOption;
  for (let tier = targetTier - 1; tier >= 1; tier--) {
    const predecessor = precedingTierOption(current, options);
    if (!predecessor || Number(predecessor.tier || 0) !== tier) return null;
    chain.unshift(predecessor);
    current = predecessor;
  }
  return chain;
}

function mutationChainPackages(options, targetTier = 2) {
  return mutationTierOptions(options, targetTier)
    .map(option => mutationChainForTarget(option, options))
    .filter(chain => Array.isArray(chain) && chain.length === Number(targetTier))
    .map(chain => ({
      kind: `mutation-tier-${targetTier}-chain`,
      uuids: chain.map(option => option.uuid),
      label: chain.map(option => option.label || option.name || option.uuid).join(' -> '),
      options: chain
    }));
}

function packedChoiceValue(uuids = []) {
  return uuids.map(uuid => String(uuid || '').trim()).filter(Boolean).join('|');
}

function parsePackedChoiceValue(value = '') {
  return String(value || '').split('|').map(part => part.trim()).filter(Boolean);
}

function optionMarkupForPackages(packages = [], { placeholder = '' } = {}) {
  const prefix = placeholder ? `<option value="">${escapeHtml(placeholder)}</option>` : '';
  return prefix + packages.map(pkg => `<option value="${escapeHtml(packedChoiceValue(pkg.uuids))}">${escapeHtml(pkg.label || packedChoiceValue(pkg.uuids))}</option>`).join('');
}

function strictDocumentTypesForChoiceFilter(category, allowedTypes) {
  const strictBase = new Set(['mutation', 'augmentation', 'feat', 'language', 'skill', 'psypower', 'toileraffinity']);
  const allowed = Array.from(allowedTypes ?? []).map(normalizeAllowedTypeName).filter(Boolean);
  const normalizedCategory = normalizeAllowedTypeName(category);
  if (strictBase.has(normalizedCategory)) return new Set([normalizedCategory]);
  const strictAllowed = allowed.filter(type => strictBase.has(type));
  if (strictAllowed.length && strictAllowed.length === allowed.length) return new Set(strictAllowed);
  return new Set();
}

function selectedOptionForUuid(options, uuid) {
  const normalized = String(uuid || '').trim();
  return options.find(option => String(option?.uuid || '').trim() === normalized) ?? null;
}

function normalizedStackName(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isStackableItemData(data = {}) {
  const system = data.system ?? {};
  const type = String(data.type || '').toLowerCase();
  const tags = Array.isArray(system.choiceTags) ? system.choiceTags.map(t => String(t).toLowerCase()) : [];
  const marker = [data.name, type, system.category, system.subtype, system.selectionGroup, system.itemClass, ...tags].filter(Boolean).join(' ').toLowerCase();
  return type === 'consumable'
    || type === 'material'
    || type === 'ammo'
    || system.consumable === true
    || system.consumableData?.stackable === true
    || /\b(ration|rations|water|ammo|ammunition|rounds|fuel|dose|material|supply|supplies)\b/.test(marker);
}

function isStackableGrantDescriptor(grant = {}) {
  return isStackableItemData({ name: grant.name || grant.text || '', type: grant.type || grant.category || '', system: grant.system ?? {} });
}

async function mergeStackableOwnedItem(actor, data, quantity = 1) {
  if (!actor || !isStackableItemData(data)) return null;
  const name = normalizedStackName(data.name);
  const type = String(data.type || '').toLowerCase();
  const existing = actor.items?.find?.(item => String(item.type || '').toLowerCase() === type && normalizedStackName(item.name) === name);
  if (!existing) return null;
  const currentQty = Number(existing.system?.quantity || 0);
  const addQty = Math.max(1, Number(quantity || data.system?.quantity || 1));
  const notes = [existing.system?.notes || '', data.system?.notes || ''].filter(Boolean);
  const uniqueNotes = Array.from(new Set(notes.join('\n').split(/\n+/).map(n => n.trim()).filter(Boolean))).join('\n');
  await existing.update({ 'system.quantity': currentQty + addQty, ...(uniqueNotes ? { 'system.notes': uniqueNotes } : {}) });
  return existing;
}

async function findLanguageCompendiumDocument(languageName = '') {
  const target = normalizeChoiceText(languageName);
  if (!target) return null;
  const pack = getPackByName('crichtonis-languages-reference');
  if (!pack) return null;
  const documents = await pack.getDocuments();
  return documents.find(doc => normalizeChoiceText(doc.name) === target) ?? null;
}

function normalizeLanguageGrantEntry(entry = {}) {
  if (entry && typeof entry === 'object') {
    return {
      name: String(entry.name ?? entry.language ?? entry.text ?? '').trim(),
      grantMode: String(entry.grantMode ?? entry.mode ?? 'full').trim() || 'full',
      spoken: entry.spoken,
      read: entry.read,
      write: entry.write,
      notes: String(entry.notes ?? '')
    };
  }
  return { name: String(entry ?? '').trim(), grantMode: 'full', spoken: null, read: null, write: null, notes: '' };
}

function languageSystemForGrantMode(mode = 'full', explicit = {}) {
  const key = String(mode || 'full').replace(/[^a-z0-9]+/gi, '').toLowerCase();
  const byMode = {
    spokenonly: { spoken: true, read: false, write: false },
    speakonly: { spoken: true, read: false, write: false },
    spoken: { spoken: true, read: false, write: false },
    speakread: { spoken: true, read: true, write: false },
    readwrite: { spoken: false, read: true, write: true },
    written: { spoken: false, read: true, write: true },
    broken: { spoken: true, read: false, write: false, broken: true },
    speakreadwrite: { spoken: true, read: true, write: true },
    full: { spoken: true, read: true, write: true }
  };
  const base = byMode[key] ?? byMode.full;
  const system = { ...base, grantMode: mode || 'full' };
  for (const prop of ['spoken', 'read', 'write']) if (explicit[prop] !== undefined && explicit[prop] !== null) system[prop] = !!explicit[prop];
  if (system.broken) system.notes = 'Broken or limited language capability.';
  return system;
}

async function promptForLocalLanguageName(defaultName = '') {
  const fallback = String(defaultName || 'Local Language').trim();
  if (!foundry?.applications?.api?.DialogV2?.input) return fallback;
  const content = `<form class="cric-dialog"><p>Enter the settlement, enclave, or community language name.</p><div class="form-group"><label>Local language name</label><input type="text" name="languageName" value="${foundry.utils.escapeHTML(fallback.replace(/\s*\(WM Generated\)$/i, ''))}" placeholder="Deepski Local Language" /></div></form>`;
  const result = await CricDialogV2.input({ window: { title: 'Name Local Language' }, content, ok: { label: 'Use Language Name' }, rejectClose: false });
  const value = String(result?.languageName || '').trim();
  if (!value) return fallback;
  return /language$/i.test(value) ? value : `${value} Local Language`;
}

async function ensureOwnedLanguageItem(actor, languageName = '', overrides = {}) {
  const normalizedEntry = normalizeLanguageGrantEntry(typeof languageName === 'object' ? languageName : { name: languageName, grantMode: overrides.grantMode, ...(overrides.system ?? {}) });
  const name = String(overrides.nameOverride || normalizedEntry.name || '').trim();
  if (!actor || !name) return null;
  const modeSystem = languageSystemForGrantMode(overrides.grantMode || normalizedEntry.grantMode, normalizedEntry);
  const systemOverrides = { ...modeSystem, ...(overrides.system ?? {}) };
  const existing = actor.items?.find?.(item => item.type === 'language' && normalizeChoiceText(item.name) === normalizeChoiceText(name));
  if (existing) {
    await existing.update(Object.fromEntries(Object.entries(systemOverrides).map(([k, v]) => [`system.${k}`, v])));
    return existing;
  }
  const source = await findLanguageCompendiumDocument(name);
  const data = source?.toObject ? source.toObject() : (source ? foundry.utils.deepClone(source) : {
    name,
    type: 'language',
    img: 'icons/svg/book.svg',
    system: { description: `Custom or WasteMaster-generated language: ${name}.`, category: 'language', subtype: 'local', selectionGroup: 'language', choiceTags: ['language', 'local', 'custom', 'wm-generated'], quantity: 1 }
  });
  delete data._id;
  data.name = name;
  data.flags = { ...(data.flags ?? {}), crichtonis: { ...(data.flags?.crichtonis ?? {}), fromKit: !!overrides.fromKit, languageMirror: true, derived: !!overrides.derived } };
  data.system = { ...(data.system ?? {}), ...systemOverrides, quantity: 1, fromKit: !!overrides.fromKit, notes: overrides.notes || normalizedEntry.notes || data.system?.notes || (overrides.source ? `Granted by ${overrides.source}.` : 'Granted as a Crichtonis language.') };
  const [created] = await actor.createEmbeddedDocuments('Item', [data]);
  return created ?? data;
}

function ownedLanguageNamesForActor(actor, { includeMirrorFallback = true } = {}) {
  const owned = Array.from(actor?.items ?? [])
    .filter(item => item.type === 'language')
    .map(item => String(item.name || '').trim())
    .filter(Boolean);
  if (owned.length || !includeMirrorFallback) return Array.from(new Set(owned)).sort();
  return Array.from(new Set(actor?.system?.languages ?? [])).filter(Boolean).sort();
}


function precedingTierOption(selectedOption, options) {
  if (!selectedOption || Number(selectedOption.tier || 0) <= 1) return null;
  const family = String(selectedOption.familyKey || '').trim();
  return options.find(option => String(option.type || '').toLowerCase() === String(selectedOption.type || '').toLowerCase()
    && Number(option.tier || 0) === Number(selectedOption.tier || 0) - 1
    && (!family || String(option.familyKey || '') === family)) ?? null;
}

function isCreationPackageReferenceDoc(doc, tags = null) {
  const system = doc.system ?? {};
  const allTags = tags ?? choiceMatchTagsForDoc(doc);
  const type = String(doc.type || '').toLowerCase();
  const marker = `${doc.name ?? ''} ${type} ${system.category ?? ''} ${system.subtype ?? ''} ${system.itemClass ?? ''} ${system.quality ?? ''} ${Array.from(allTags).join(' ')}`.toLowerCase();
  return (type === 'kit' || type === 'reference')
    && /\b(creation|origin|species|society|background|occupation|kit-reference)\b/.test(marker)
    && /\b(species|society|background|occupation)\b/.test(marker);
}

function creationSearchableScopeForDoc(doc) {
  const system = doc?.system ?? {};
  return String(system.creationSearchableScope || (system.referenceOnly ? 'gmReferenceOnly' : system.creationSearchable === false ? 'gmReferenceOnly' : 'generalChoice')).trim() || 'generalChoice';
}

function creationScopeAllowedForChoice(doc, filter) {
  const scope = creationSearchableScopeForDoc(doc);
  if (scope === 'generalChoice') return true;
  if (scope === 'fixedGrantOnly' || scope === 'gmReferenceOnly') return false;
  if (scope === 'kitTargetOnly') {
    const names = (filter?.options ?? []).map(o => normalizeChoiceText(o));
    const docName = normalizeChoiceText(doc?.name);
    return !!(filter?.allowKitTargetOnly || names.includes(docName) || filter?.requiredTags?.has?.('kit-target') || filter?.requiredTags?.has?.('creation-kit-target'));
  }
  return false;
}

function isReferenceOnlyChoiceDoc(doc, tags = null) {
  const system = doc.system ?? {};
  const allTags = tags ?? choiceMatchTagsForDoc(doc);
  const marker = `${doc.name ?? ''} ${doc.type ?? ''} ${system.category ?? ''} ${system.subtype ?? ''} ${system.itemClass ?? ''} ${system.quality ?? ''} ${Array.from(allTags).join(' ')}`.toLowerCase();
  const type = String(doc.type || '').toLowerCase();
  return system.referenceOnly === true
    || system.creationSearchable === false
    || creationSearchableScopeForDoc(doc) === 'gmReferenceOnly'
    || creationSearchableScopeForDoc(doc) === 'fixedGrantOnly'
    || type === 'reference'
    || (type === 'kit' && /\b(kit-reference|reference|creation)\b/.test(marker))
    || isCreationPackageReferenceDoc(doc, allTags)
    || /\b(reference-template|template|placeholder|reference-only)\b/.test(marker);
}


function splitChoiceTokens(value) {
  return String(value ?? '')
    .toLowerCase()
    .replaceAll('_', ' ')
    .split(/[,;/|]+|\bor\b|\band\b/)
    .map(t => t.replace(/^(item|items|feat|feats|mutation|mutations|augmentation|augmentations|language|languages):/i, '').trim())
    .filter(Boolean);
}

function addPacksForAllowedTypes(packNames, allowedTypes) {
  const types = Array.from(allowedTypes ?? []).map(t => String(t).toLowerCase());
  const registryPacks = CrichtonisCompendiumSourceRegistry.packNamesForItemTypes?.(types) ?? [];
  for (const packName of registryPacks) packNames.push(packName);
  if (!types.length) {
    for (const packName of CrichtonisCompendiumSourceRegistry.packNamesForRoles?.(['equipment','creation'], { documentName: 'Item' }) ?? []) packNames.push(packName);
  }
}

function applySelectorHints(choice, allowedTypes, requiredTags, preferredTags, excludedTags) {
  const raw = `${choice?.type ?? ''} ${choice?.text ?? ''} ${(choice?.options ?? []).join(' ')} ${(choice?.allowedTypes ?? []).join(' ')} ${(choice?.requiredTags ?? []).join(' ')} ${(choice?.preferredTags ?? []).join(' ')}`.toLowerCase();
  for (const t of choice?.allowedTypes ?? []) if (t) allowedTypes.add(String(t).toLowerCase());
  for (const t of choice?.filter?.types ?? []) if (t) allowedTypes.add(String(t).toLowerCase());
  for (const t of choice?.requiredTags ?? []) if (t) requiredTags.add(String(t).toLowerCase());
  for (const t of choice?.filter?.requiredTags ?? []) if (t) requiredTags.add(String(t).toLowerCase());
  for (const t of choice?.filter?.tags ?? []) if (t) requiredTags.add(String(t).toLowerCase());
  for (const t of choice?.preferredTags ?? []) if (t) preferredTags.add(String(t).toLowerCase());
  for (const t of choice?.filter?.preferredTags ?? []) if (t) preferredTags.add(String(t).toLowerCase());
  for (const t of choice?.excludedTags ?? []) if (t) excludedTags.add(String(t).toLowerCase());
  for (const t of choice?.filter?.excludedTags ?? []) if (t) excludedTags.add(String(t).toLowerCase());

  const tokens = splitChoiceTokens(raw);
  const typeHints = new Set(['weapon','armor','gear','trinket','gem','tool','container','consumable','material','feat','language','skill','augmentation','mutation','psypower','mount','vehicle','mountmodule','armormod','kit','reference','action']);
  for (const token of tokens) {
    const compact = token.replace(/\s+/g, '');
    if (typeHints.has(compact)) allowedTypes.add(compact === 'mountmodule' ? 'mountModule'.toLowerCase() : compact === 'armormod' ? 'armorMod'.toLowerCase() : compact);
  }
  const tags = ['simple','ranged','melee','small','tiny','minor','arcane','magic','magical','tech','technology','survival','kit','gear','relic','trinket','implant','cybernetic','tier1','tier2','tier3','tier-1','tier-2','tier-3','lance','basic','trained','improvised','medical','clothing','gem','specialized','companion','mount','animal','natural','body','body-grown'];
  for (const token of tokens) {
    const tag = token.replace(/\s+/g, '-').replace(/^tier(\d)$/,'tier-$1');
    if (tags.includes(token) || tags.includes(tag)) preferredTags.add(tag === 'magical' ? 'magic' : tag === 'technology' ? 'tech' : tag);
  }
  if (/tool\s+or\s+weapon|tool_or_weapon/.test(raw)) { allowedTypes.add('tool'); allowedTypes.add('weapon'); preferredTags.add('simple'); }
  if (/weapon_or_augmentation_or_gear/.test(raw)) { allowedTypes.add('weapon'); allowedTypes.add('augmentation'); allowedTypes.add('gear'); }
  if (/tech-relic|tech relic|small tech or magic relic|tech or magic relic|relic_or_gear|relic or gear/.test(raw)) { allowedTypes.add('trinket'); allowedTypes.add('gear'); preferredTags.add('tech'); preferredTags.add('relic'); }
  if (/lance_or_ranged|lance or ranged/.test(raw)) { allowedTypes.add('weapon'); preferredTags.add('lance'); preferredTags.add('ranged'); }
  if (/gear-kit|gear kit/.test(raw)) { allowedTypes.add('gear'); requiredTags.add('kit'); }
  if (/tier\s*<=\s*2|tier<=2|tier2_with_lower|level\s*2/.test(raw)) { allowedTypes.add('mutation'); preferredTags.add('tier-2'); preferredTags.add('tier-1'); }
  if (/tier1-3|tier\s*1\s*3|full sequence/.test(raw)) { allowedTypes.add('mutation'); preferredTags.add('tier-1'); preferredTags.add('tier-2'); preferredTags.add('tier-3'); }
  if (/tier1_or_implant|tier\s*1|first-tier|first tier|implant/.test(raw) && /augment|agument|implant/.test(raw)) { allowedTypes.add('augmentation'); preferredTags.add('tier-1'); preferredTags.add('implant'); }
  if (/settlement-language|settlement language|additional language|written language/.test(raw)) allowedTypes.add('language');
  if (/natural weapon|natural-weapon|body weapon|body-grown weapon/.test(raw)) { allowedTypes.add('weapon'); requiredTags.add('natural'); preferredTags.add('natural-weapon'); preferredTags.add('weapon'); }
}


function primaryAllowedTypesForChoice(choice, category = '', text = '') {
  const raw = `${choice?.category ?? ''} ${choice?.type ?? ''} ${choice?.text ?? ''} ${(choice?.allowedTypes ?? []).join(' ')} ${(choice?.preferredTags ?? []).join(' ')} ${(choice?.requiredTags ?? []).join(' ')}`.toLowerCase();
  const types = new Set();
  const add = (...values) => values.filter(Boolean).forEach(v => types.add(String(v).toLowerCase().replace(/\s+/g, '')));
  const normalizedCategory = String(category || '').toLowerCase().replace(/\s+/g, '');
  if (['feat','mutation','augmentation','psypower','language','skill','toileraffinity','weapon','armor','gear','tool','container','trinket','gem','mount','vehicle','consumable','material','kit','mountmodule','armormod'].includes(normalizedCategory)) add(normalizedCategory);
  if (/feat/.test(raw)) add('feat');
  if (/mutation|tier2_with_lower|tier<=2|tier1-3|full sequence/.test(raw)) add('mutation');
  if (/augment|agument|implant|cybernetic/.test(raw)) add('augmentation');
  if (/psy\s*power|psypower|psychic power/.test(raw)) add('psypower');
  if (/language|settlement-language|settlement language/.test(raw)) add('language');
  if (/toiler.*affinity|toileraffinity/.test(raw)) add('toileraffinity');
  if (/weapon|sword|dagger|gun|handgun|bow|lance|staff|wand|natural/.test(raw)) add('weapon');
  if (/armor|armour|clothing|clothes|suit/.test(raw)) add('armor');
  if (/gear[-\s]?kit/.test(raw)) add('gear', 'kit');
  else if (/gear items?|equipment|survival gear|tech relic or gear/.test(raw)) add('gear');
  if (/tool|tools/.test(raw)) add('tool');
  if (/container|satchel|backpack|pouch|bag/.test(raw)) add('container');
  if (/trinket|relic|token|keepsake|old[-\s]?world/.test(raw)) add('trinket', 'gear');
  if (/gem|crystal|shard/.test(raw)) add('gem');
  if (/beast|companion|animal|mount|burden|thunderhorse/.test(raw)) add('mount');
  if (/vehicle|glider|mechsuit|loader frame/.test(raw)) add('vehicle', 'mount');
  if (/consumable|ration|water|food|drink|tablet|medicine|dose|salve/.test(raw)) add('consumable');
  if (/material|scrap|component|crichtonium|lead plate/.test(raw)) add('material');
  if (/mount module|saddle|harness|hardpoint|barding/.test(raw)) add('mountmodule');
  return types;
}

function normalizeAllowedTypeName(type) {
  const compact = String(type || '').toLowerCase().replace(/\s+/g, '');
  if (compact === 'toileraffinity') return 'toileraffinity';
  if (compact === 'psypower') return 'psypower';
  if (compact === 'mountmodule') return 'mountmodule';
  if (compact === 'armormod') return 'armormod';
  return compact;
}

function buildChoiceFilter(choice) {
  let category = String(choice?.category || choice?.type || 'item').toLowerCase();
  if (category === 'toiler affinity') category = 'toileraffinity';
  if (category === 'psy power') category = 'psypower';
  if (category === 'mount module') category = 'mountmodule';
  if (category === 'armor mod') category = 'armormod';
  if (category === 'items') category = 'item';
  if (category === 'settlement-language' || category === 'settlement language') category = 'language';
  if (category === 'natural-weapon' || category === 'natural weapon') category = 'weapon';
  if (category === 'relic' || category === 'tech-relic' || category === 'tech relic') category = 'trinket';
  const text = normalizeChoiceText(choice?.text || '');
  const packNames = [];
  const explicitAllowedTypes = new Set((choice?.allowedTypes ?? []).map(t => String(t).toLowerCase()).filter(Boolean));
  const allowedTypes = new Set();
  const requiredTags = new Set();
  const preferredTags = new Set();
  const excludedTags = new Set(['choice']);

  const addPack = (packName, types = []) => {
    packNames.push(packName);
    for (const t of types) allowedTypes.add(String(t).toLowerCase());
  };
  const require = (...tags) => tags.filter(Boolean).forEach(t => requiredTags.add(String(t).toLowerCase()));
  const prefer = (...tags) => tags.filter(Boolean).forEach(t => preferredTags.add(String(t).toLowerCase()));

  switch (category) {
    case 'toileraffinity': addPack('crichtonis-toiler-affinities', ['toileraffinity']); require('toiler', 'affinity'); require('tier-1'); prefer('creation'); break;
    case 'feat': addPack('crichtonis-feats', ['feat']); require('feat'); break;
    case 'mutation': addPack('crichtonis-mutations', ['mutation']); require('mutation'); break;
    case 'augmentation': addPack('crichtonis-augmentations', ['augmentation']); require('augmentation'); break;
    case 'psypower': addPack('crichtonis-psy-powers', ['psypower']); require('psypower'); break;
    case 'language': addPack('crichtonis-languages-reference', ['language']); require('language'); break;
    case 'skill': addPack('crichtonis-skills-reference', ['skill']); require('skill'); break;
    case 'trinket': addPack('crichtonis-core-equipment', ['trinket']); prefer('relic'); break;
    case 'gem': addPack('crichtonis-gems', ['gem']); require('gem'); break;
    case 'armor': addPack('crichtonis-core-equipment', ['armor']); require('armor'); break;
    case 'weapon': addPack('crichtonis-core-equipment', ['weapon']); require('weapon'); break;
    case 'consumable': addPack('crichtonis-consumables-materials', ['consumable']); require('consumable'); break;
    case 'material': addPack('crichtonis-consumables-materials', ['material']); require('material'); break;
    case 'tool': addPack('crichtonis-consumables-materials', ['tool']); addPack('crichtonis-core-equipment', ['tool','gear']); prefer('tool'); break;
    case 'container': addPack('crichtonis-core-equipment', ['container','gear']); addPack('crichtonis-consumables-materials', ['container']); prefer('container'); break;
    case 'mountmodule': addPack('crichtonis-mount-modules', ['mountmodule']); require('module'); break;
    case 'armormod': addPack('crichtonis-core-equipment', ['armormod']); require('armor', 'mod'); break;
    case 'synapsearm': addPack('crichtonis-core-equipment', ['synapsearm']); require('synapsearm'); break;
    case 'action': addPack('crichtonis-actions', ['action']); addPack('crichtonis-core-equipment', ['action']); addPack('crichtonis-psy-powers', ['action','psypower']); addPack('crichtonis-mutations', ['action','mutation']); addPack('crichtonis-augmentations', ['action','augmentation']); addPack('crichtonis-toiler-affinities', ['action','toileraffinity']); break;
    case 'condition': addPack('crichtonis-conditions', ['condition']); require('condition'); break;
    case 'kit': addPack('crichtonis-kit-reference', ['kit']); require('kit'); break;
    case 'reference': addPack('crichtonis-species-society-reference', ['reference']); addPack('crichtonis-species-society-relationships', ['reference']); addPack('crichtonis-kit-reference', ['reference','kit']); break;
    case 'mount': addPack('crichtonis-mounts-vehicles', ['mount']); require('mount'); break;
    case 'vehicle': addPack('crichtonis-mounts-vehicles', ['vehicle']); require('vehicle'); break;
    case 'either':
    case 'item':
    case 'gear':
    case 'equipment':
      addPack('crichtonis-core-equipment', ['gear','weapon','armor','trinket','tool','container','material','consumable','kit']); addPack('crichtonis-gems', ['gem']);
      addPack('crichtonis-consumables-materials', ['consumable','material','tool','container']);
      addPack('crichtonis-feats', ['feat']);
      addPack('crichtonis-augmentations', ['augmentation']);
      addPack('crichtonis-mutations', ['mutation']);
      addPack('crichtonis-languages-reference', ['language']);
      addPack('crichtonis-skills-reference', ['skill']);
      addPack('crichtonis-mounts-vehicles', ['mount','vehicle']);
      break;
    default:
      addPack('crichtonis-core-equipment', ['gear','weapon','armor','trinket','tool','container']); addPack('crichtonis-gems', ['gem']);
      addPack('crichtonis-consumables-materials', ['consumable','material','tool','container']);
      break;
  }

  applySelectorHints(choice, allowedTypes, requiredTags, preferredTags, excludedTags);
  const primaryAllowedTypes = primaryAllowedTypesForChoice(choice, category, text);
  if (explicitAllowedTypes.size) {
    allowedTypes.clear();
    for (const type of explicitAllowedTypes) allowedTypes.add(normalizeAllowedTypeName(type));
  } else if (primaryAllowedTypes.size) {
    const broadCategory = ['item', 'gear', 'equipment', 'either'].includes(category);
    const rawSelector = `${choice?.type ?? ''} ${choice?.text ?? ''} ${choice?.category ?? ''}`.toLowerCase();
    const shouldNarrow = broadCategory || /of your choice|choose|select|pick|gear-kit|gear kit|weapon|armor|armour|trinket|relic|gem|mutation|augmentation|implant|feat|language|mount|vehicle|tool|container/.test(rawSelector);
    if (shouldNarrow) {
      allowedTypes.clear();
      for (const type of primaryAllowedTypes) allowedTypes.add(normalizeAllowedTypeName(type));
    } else {
      for (const type of primaryAllowedTypes) allowedTypes.add(normalizeAllowedTypeName(type));
    }
  }
  addPacksForAllowedTypes(packNames, allowedTypes);

  const featTags = ['survival','combat','tech','technology','social','psychic','psy','mounted','crafting','medicine','alchemy','lore','defense','perception','awareness','leadership','language','magic','arcane','martial'];
  if (category === 'feat' || allowedTypes.has('feat')) {
    for (const tag of featTags) if (text.includes(tag)) require(tag === 'technology' ? 'tech' : tag === 'psy' ? 'psychic' : tag);
  }
  if (/simple ranged weapon/.test(text)) { require('weapon'); prefer('ranged', 'simple'); }
  else if (/small ranged weapon/.test(text)) { require('weapon'); prefer('ranged', 'small'); }
  else if (/ranged weapon/.test(text)) { require('weapon'); prefer('ranged'); }
  else if (/simple weapon/.test(text)) { require('weapon'); prefer('simple'); }
  else if (/trained weapon/.test(text)) { require('weapon'); prefer('trained'); }
  else if (/improvised weapon/.test(text)) { require('weapon'); prefer('improvised'); }
  if (/simple armor/.test(text)) { require('armor'); prefer('simple'); }
  else if (/light armor/.test(text)) { require('armor'); prefer('light'); }
  if (/minor arcane relic|minor magical relic/.test(text)) { prefer('relic','minor','arcane'); }
  else if (/minor relic|minor trinket/.test(text)) { prefer('relic','minor'); }
  else if (/tech relic|tech trinket/.test(text)) { prefer('relic','tech'); }
  else if (/relic|trinket/.test(text)) { prefer('relic'); }
  if (/gear kit|any one gear kit/.test(text)) { require('kit'); prefer('gear'); }
  if (/survival gear/.test(text)) prefer('survival');
  if (/beast companion|companion animal|bonded mount/.test(text)) { allowedTypes.add('mount'); prefer('companion'); }
  if (/thunderhorse/.test(text)) { allowedTypes.add('mount'); prefer('tech'); }
  if (/glider|aether/.test(text)) prefer('aether');
  if (/gem|crystal|shard/.test(text)) { allowedTypes.add('gem'); prefer('gem'); }

  const rawSelector = `${choice?.type ?? ''} ${choice?.text ?? ''} ${choice?.category ?? ''}`.toLowerCase();
  if (/natural weapon|natural-weapon|body weapon|body-grown weapon|thorned arms|hard-plated heads/.test(rawSelector)) { allowedTypes.add('weapon'); require('natural'); prefer('natural-weapon', 'melee'); }
  let minTier = Number(choice?.minTier || choice?.filter?.minTier || 0);
  let maxTier = Number(choice?.maxTier || choice?.filter?.maxTier || 0);
  if (/tier\s*<=\s*2|tier<=2|tier2_with_lower|level\s*2/.test(rawSelector)) {
    minTier = minTier || 1;
    maxTier = maxTier || 2;
    allowedTypes.add('mutation');
  }
  if (/tier1-3|tier\s*1\s*3|full sequence/.test(rawSelector)) {
    minTier = minTier || 1;
    maxTier = maxTier || 3;
    allowedTypes.add('mutation');
  }
  if (/tier1_or_implant|first-tier|first tier/.test(rawSelector) && /augment|implant/.test(rawSelector)) {
    minTier = minTier || 1;
    maxTier = maxTier || 1;
    allowedTypes.add('augmentation');
  }

  const strictTypes = strictDocumentTypesForChoiceFilter(category, allowedTypes);
  const allowGmApprovedLanguages = !!(choice?.allowGmApprovedLanguages || choice?.allowOptionalLanguages);
  const requireReadableOrWritable = !!(choice?.requireReadableOrWritable || choice?.filter?.requireReadableOrWritable);
  const allowedFamilies = new Set((choice?.allowedFamilies ?? choice?.filter?.allowedFamilies ?? []).map(f => String(f || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')).filter(Boolean));
  const requiredAnyTags = new Set((choice?.requiredAnyTags ?? choice?.filter?.requiredAnyTags ?? []).map(t => normalizeChoiceTag(t)).filter(Boolean));
  const gmApprovalRequired = choice?.gmApprovalRequired === true;
  return { category, text, packNames: [...new Set(packNames)], allowedTypes, strictTypes, requiredTags, requiredAnyTags, preferredTags, excludedTags, options: choice?.options ?? [], minTier, maxTier, allowGmApprovedLanguages, allowOptionalLanguages: allowGmApprovedLanguages, requireReadableOrWritable, allowedFamilies, gmApprovalRequired };
}

function scoreChoiceMatch(doc, filter) {
  const system = doc.system ?? {};
  if (system.creationSearchable === false) return -1;
  const tags = choiceMatchTagsForDoc(doc);
  if (!creationScopeAllowedForChoice(doc, filter)) return -1;
  const type = normalizeDocumentType(doc.type);
  const name = normalizeChoiceText(doc.name);
  const allowed = new Set(Array.from(filter.allowedTypes ?? []).map(normalizeAllowedTypeName));
  const strictTypes = new Set(Array.from(filter.strictTypes ?? []).map(normalizeAllowedTypeName));
  const category = normalizeAllowedTypeName(filter.category);
  if (strictTypes.size && !strictTypes.has(type)) return -1;
  const typeMatches = !allowed.size || allowed.has(type) || (!strictTypes.size && Array.from(allowed).some(t => tags.has(t)));
  if (!typeMatches) return -1;
  if (filter.requireReadableOrWritable && type === 'language' && !(system.read === true || system.write === true)) return -1;
  if (category === 'loaderframeupgrade') {
    const isGem = type === 'gem';
    const isAdvancedTool = ['tool','gear'].includes(type) && (tags.has('advanced-tech-tool') || (tags.has('advanced') && tags.has('tech') && tags.has('tool')));
    if (!isGem && !isAdvancedTool) return -1;
    if (type === 'mount' || type === 'vehicle' || tags.has('mount') || tags.has('vehicle')) return -1;
  }

  const allowReferenceLike = ['reference', 'kit'].includes(category);
  if (!allowReferenceLike && isReferenceOnlyChoiceDoc(doc, tags)) return -1;

  for (const tag of filter.excludedTags) if (tags.has(normalizeChoiceTag(tag))) return -1;
  for (const tag of filter.requiredTags) {
    const normalizedTag = normalizeChoiceTag(tag);
    if (!tags.has(normalizedTag) && type !== normalizeAllowedTypeName(tag)) return -1;
  }
  if (filter.requiredAnyTags?.size) {
    const hasAny = Array.from(filter.requiredAnyTags).some(tag => tags.has(normalizeChoiceTag(tag)) || type === normalizeAllowedTypeName(tag));
    if (!hasAny) return -1;
  }

  const tierNumber = tierNumberForChoiceDoc(doc, tags);
  if (filter.minTier && tierNumber && tierNumber < Number(filter.minTier)) return -1;
  if (filter.maxTier && tierNumber && tierNumber > Number(filter.maxTier)) return -1;
  if (filter.allowedFamilies?.size) {
    const fam = String(system.progression?.familyKey || system.familyKey || doc.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/_tier_\d+$/,'');
    if (!filter.allowedFamilies.has(fam)) return -1;
  }

  let score = 0;
  if (type === category || tags.has(category)) score += 14;
  if (allowed.has(type)) score += 8;
  score += filter.requiredTags.size * 6;
  for (const tag of filter.preferredTags) {
    const normalizedTag = normalizeChoiceTag(tag);
    if (tags.has(normalizedTag) || name.includes(normalizedTag.replaceAll('-', ' '))) score += 4;
  }

  const optionNames = (filter.options ?? []).map(o => normalizeChoiceText(o));
  if (optionNames.some(o => o && (name === o || name.includes(o) || o.includes(name)))) score += 30;
  if (filter.text && (name === filter.text || name.includes(filter.text) || filter.text.includes(name))) score += 16;
  for (const word of filter.text.split(' ')) if (word.length > 3 && name.includes(word)) score += 1;

  if (tags.has('choice')) score -= 3;
  if (tags.has('reference') && !tags.has('kit-reference') && !tags.has('creation-kit-target')) score -= 1;
  if (system.gmApprovalRequired === true) score -= 2;
  return score;
}

function scoreChoiceMatchLoose(doc, filter) {
  const system = doc.system ?? {};
  if (system.creationSearchable === false) return -1;
  const tags = choiceMatchTagsForDoc(doc);
  if (!creationScopeAllowedForChoice(doc, filter)) return -1;
  const type = normalizeDocumentType(doc.type);
  const name = normalizeChoiceText(doc.name);
  const allowed = new Set(Array.from(filter.allowedTypes ?? []).map(normalizeAllowedTypeName));
  const strictTypes = new Set(Array.from(filter.strictTypes ?? []).map(normalizeAllowedTypeName));
  const category = normalizeAllowedTypeName(filter.category);
  if (strictTypes.size && !strictTypes.has(type)) return -1;
  const typeMatches = !allowed.size || allowed.has(type) || (!strictTypes.size && Array.from(allowed).some(t => tags.has(t)));
  const semanticMatches = !strictTypes.size && (tags.has(category) || Array.from(allowed).some(t => tags.has(t)) || (filter.text && name.includes(filter.text)));
  if (!typeMatches && !semanticMatches) return -1;
  if (filter.requireReadableOrWritable && type === 'language' && !(system.read === true || system.write === true)) return -1;
  if (category === 'loaderframeupgrade') {
    const isGem = type === 'gem';
    const isAdvancedTool = ['tool','gear'].includes(type) && (tags.has('advanced-tech-tool') || (tags.has('advanced') && tags.has('tech') && tags.has('tool')));
    if (!isGem && !isAdvancedTool) return -1;
    if (type === 'mount' || type === 'vehicle' || tags.has('mount') || tags.has('vehicle')) return -1;
  }
  const allowReferenceLike = ['reference', 'kit'].includes(category);
  if (!allowReferenceLike && isReferenceOnlyChoiceDoc(doc, tags)) return -1;
  const tierNumber = tierNumberForChoiceDoc(doc, tags);
  if (filter.minTier && tierNumber && tierNumber < Number(filter.minTier)) return -1;
  if (filter.maxTier && tierNumber && tierNumber > Number(filter.maxTier)) return -1;
  if (filter.allowedFamilies?.size) {
    const fam = String(system.progression?.familyKey || system.familyKey || doc.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/_tier_\d+$/,'');
    if (!filter.allowedFamilies.has(fam)) return -1;
  }
  let score = 1;
  if (type === category || tags.has(category)) score += 10;
  if (allowed.has(type)) score += 8;
  for (const tag of filter.preferredTags) {
    const normalizedTag = normalizeChoiceTag(tag);
    if (tags.has(normalizedTag) || name.includes(normalizedTag.replaceAll('-', ' '))) score += 3;
  }
  if (system.gmApprovalRequired === true) score -= 2;
  const optionNames = (filter.options ?? []).map(o => normalizeChoiceText(o));
  if (optionNames.some(o => o && (name === o || name.includes(o) || o.includes(name)))) score += 20;
  return score;
}


function creationCandidatePackNames(baseNames = []) {
  const names = new Set(baseNames.filter(Boolean));
  if (!game?.packs) return Array.from(names);
  for (const pack of game.packs) {
    const metadata = pack.metadata ?? {};
    const documentName = String(pack.documentName || metadata.type || '').toLowerCase();
    if (documentName && documentName !== 'item') continue;
    const collection = String(pack.collection || '').trim();
    const packageName = String(metadata.packageName || metadata.package || '').trim();
    const packageType = String(metadata.packageType || '').trim();
    const system = String(metadata.system || '').trim();
    const path = String(metadata.path || '').trim();
    const isCrichtonisPack = collection.startsWith('crichtonis.') || packageName === 'crichtonis' || system === 'crichtonis' || /systems\/crichtonis\//.test(path);
    const isWorldPack = collection.startsWith('world.') || packageType === 'world' || packageName === 'world';
    if (isCrichtonisPack || isWorldPack) names.add(collection || metadata.name || metadata.id);
  }
  return Array.from(names).filter(Boolean);
}

async function getCompendiumOptionsForChoice(choice) {
  const filter = buildChoiceFilter(choice);
  if (!filter) return [];
  const options = [];
  const seen = new Set();

  const collect = async (scorer, scoreOffset = 0) => {
    for (const packName of creationCandidatePackNames(filter.packNames)) {
      const pack = getPackByName(packName);
      if (!pack) continue;
      const documents = await pack.getDocuments();
      for (const doc of documents) {
        const score = scorer(doc, filter);
        if (score < 0) continue;
        const uuid = compendiumDocumentUuid(pack, doc);
        if (!uuid || uuid === 'null' || uuid === 'undefined') continue;
        const key = `${String(doc.type || '').toLowerCase()}:${String(doc.name || '').toLowerCase()}:${uuid}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const tier = tierNumberForChoiceDoc(doc, choiceMatchTagsForDoc(doc));
        options.push({
          uuid,
          id: doc.id || doc._id,
          pack: pack.collection,
          name: doc.name,
          type: doc.type,
          tier,
          familyKey: choiceDocFamilyKey(doc),
          img: doc.img || '',
          label: choiceOptionLabelForDoc(doc),
          languageRoot: doc.type === 'language' ? String(doc.system?.languageRoot || languageRootForName(doc.name)) : '',
          gmApprovalRequired: doc.system?.gmApprovalRequired === true || filter.gmApprovalRequired === true,
          score: score + scoreOffset
        });
      }
    }
  };

  await collect(scoreChoiceMatch, 1000);
  if (!options.length) await collect(scoreChoiceMatchLoose, 0);

  options.sort((a, b) => (b.score - a.score) || a.label.localeCompare(b.label));
  return options;
}

function normalizedGrantLookupNames(grant) {
  const raw = String(grant?.name || grant?.text || '').trim();
  const normalized = normalizeChoiceText(raw);
  const stripped = normalizeChoiceText(raw
    .replace(/^one\s+/i, '')
    .replace(/^a\s+/i, '')
    .replace(/^an\s+/i, '')
    .replace(/^two\s+/i, '')
    .replace(/^three\s+/i, '')
    .replace(/^five\s+days?\s+/i, '')
    .replace(/^\d+\s+/i, ''));
  return Array.from(new Set([normalized, stripped].filter(Boolean)));
}

async function findCompendiumItemForGrant(grant) {
  const names = normalizedGrantLookupNames(grant);
  if (!names.length) return null;
  const name = names[0];
  const type = String(grant?.type || grant?.category || '').trim();
  const typeLower = type.toLowerCase();
  const typeMatches = doc => !typeLower || String(doc?.type || '').toLowerCase() === typeLower || typeLower === 'gear';
  const candidatePacks = CrichtonisCompendiumSourceRegistry.byDocumentName('Item').map(s => s.name);
  for (const packName of candidatePacks) {
    const pack = getPackByName(packName);
    if (!pack) continue;
    const documents = await pack.getDocuments();
    const exact = documents.find(doc => names.includes(normalizeChoiceText(doc.name)) && typeMatches(doc));
    if (exact) return { uuid: exact.uuid, id: exact.id, pack: pack.collection, name: exact.name, type: exact.type, img: exact.img || '', label: `${exact.name} (${exact.type})`, score: 999 };
  }
  const choice = { category: type || 'gear', text: grant?.name || grant?.text || '', type };
  const options = await getCompendiumOptionsForChoice(choice);
  const exact = options.find(o => names.includes(normalizeChoiceText(o.name)) && typeMatches(o));
  if (exact) return exact;
  return options.find(o => {
    const optionName = normalizeChoiceText(o.name);
    return names.some(n => optionName.includes(n) || n.includes(optionName));
  }) ?? options[0] ?? null;
}


async function recordInstalledUpgradeOnParent(actor, sourceDoc, overrides = {}, createdOrMerged = null) {
  const targetName = String(overrides.linkToItemName || overrides.system?.attachedTo || '').trim();
  if (!targetName) return null;
  const parent = actor.items?.find?.(item => normalizeChoiceText(item.name).includes(normalizeChoiceText(targetName)));
  if (!parent) return null;
  const installed = Array.isArray(parent.system?.installedUpgrades) ? foundry.utils.deepClone(parent.system.installedUpgrades) : [];
  const capacity = Number(parent.system?.installedUpgradeCapacity || (/loader frame/i.test(String(parent.name || '')) ? 2 : 0));
  if (capacity > 0 && installed.length >= capacity) {
    const canOverride = canApproveCrichtonisCreationOverride(game.user);
    if (!canOverride) {
      ui.notifications.warn(`${parent.name} already has ${installed.length}/${capacity} installed upgrade slots filled. Ask a GM/Assistant GM to override.`);
      return parent;
    }
    const confirmed = await CricDialogV2.confirm({
      window: { title: 'Override Installed Upgrade Capacity' },
      content: `<p>${foundry.utils.escapeHTML(parent.name)} already has ${installed.length}/${capacity} installed upgrades. Install another anyway?</p>`,
      yes: { label: 'Override Capacity' },
      no: { label: 'Cancel' }
    });
    if (!confirmed) return parent;
  }
  const record = {
    sourceUuid: sourceDoc?.uuid || overrides.sourceUuid || '',
    ownedItemId: createdOrMerged?.id || '',
    ownedItemUuid: createdOrMerged?.uuid || '',
    name: sourceDoc?.name || createdOrMerged?.name || '',
    type: sourceDoc?.type || createdOrMerged?.type || '',
    source: overrides.source || 'Creation kit',
    storedOn: parent.name,
    inventoryState: 'installed',
    installedIn: parent.uuid || parent.id || '',
    installedAt: new Date().toISOString()
  };
  const key = `${record.sourceUuid || record.name}:${record.type}`.toLowerCase();
  const next = installed.filter(entry => `${entry.sourceUuid || entry.name}:${entry.type}`.toLowerCase() !== key);
  next.push(record);
  const update = { 'system.installedUpgrades': next };
  if (/loader frame/i.test(String(parent.name || '')) || parent.system?.upgradeMode === 'installedUpgradesOnly') {
    update['system.embeddedGems'] = [];
    update['system.gemSlots'] = 0;
    update['system.installedUpgradeCapacity'] = Number(parent.system?.installedUpgradeCapacity || 2);
    update['system.upgradeMode'] = 'installedUpgradesOnly';
  }
  const recordType = String(record.type || '').toLowerCase();
  const openSlots = Number(parent.system?.gemSlots || 0);
  if (recordType === 'gem' && openSlots > 0 && createdOrMerged?.id) {
    const embedded = Array.isArray(parent.system?.embeddedGems) ? foundry.utils.deepClone(parent.system.embeddedGems).filter(v => v && !/^n\/?a$|^0(?:\.0)?$/i.test(String(v))) : [];
    if (!embedded.includes(createdOrMerged.id) && embedded.length < openSlots) embedded.push(createdOrMerged.id);
    update['system.embeddedGems'] = embedded;
    update['system.socketedGemSummary'] = embedded.map(id => actor.items.get(id)?.name || id).join(', ');
  }
  await parent.update(update);
  return parent;
}

async function createEmbeddedItemFromUuid(actor, uuid, overrides = {}) {
  const normalizedUuid = String(uuid || '').trim();
  if (!normalizedUuid || normalizedUuid === 'null' || normalizedUuid === 'undefined') {
    throw new Error(`Unable to resolve compendium UUID: ${normalizedUuid || '<empty>'}`);
  }
  const source = await fromUuid(normalizedUuid);
  if (!source) throw new Error(`Unable to resolve compendium UUID: ${normalizedUuid}`);
  const data = source.toObject ? source.toObject() : source;
  if (data?.type === 'skill' && actor.addSkillFromItemData) return actor.addSkillFromItemData({ ...data, system: { ...(data.system ?? {}), ...(overrides.system ?? {}) } });
  if (data?.type === 'language') {
    return ensureOwnedLanguageItem(actor, data.name, { ...overrides, fromKit: true });
  }
  delete data._id;
  const quantity = Math.max(1, Number(overrides.quantity ?? overrides.system?.quantity ?? data.system?.quantity ?? 1));
  const noteSource = overrides.source ? `Granted by ${overrides.source}.` : 'Applied from Crichtonis compendium choice.';
  data.flags = { ...(data.flags ?? {}), crichtonis: { ...(data.flags?.crichtonis ?? {}), fromKit: true, resolvedChoice: true, structuredGrant: !!overrides.structuredGrant } };
  data.system = {
    ...(data.system ?? {}),
    ...(overrides.system ?? {}),
    quantity,
    ...(overrides.linkToItemName ? { inventoryState: 'installed', installedIn: String(overrides.linkToItemName || ''), activeSocketedEffects: false } : {}),
    ...(overrides.pendingApproval ? { approvalStatus: 'pending', disabled: true, creationPendingApproval: true, active: false } : {}),
    fromKit: true,
    notes: overrides.notes || data.system?.notes || noteSource
  };
  if (overrides.pendingApproval) {
    data.flags = { ...(data.flags ?? {}), crichtonis: { ...(data.flags?.crichtonis ?? {}), approvalStatus: 'pending', creationPendingApproval: true } };
  }
  const shouldStoreUpgradeLink = !!overrides.linkToItemName;
  const merged = shouldStoreUpgradeLink ? null : await mergeStackableOwnedItem(actor, data, quantity);
  if (merged) {
    await recordInstalledUpgradeOnParent(actor, source, overrides, merged);
    if (actor.applyEmbeddedItemPackage) await actor.applyEmbeddedItemPackage(merged);
    return merged;
  }
  const [created] = await actor.createEmbeddedDocuments('Item', [data]);
  if (created && shouldStoreUpgradeLink) {
    const parent = await recordInstalledUpgradeOnParent(actor, source, overrides, created);
    if (parent) await created.update({ 'system.installedIn': parent.uuid || parent.id || parent.name, 'system.inventoryState': 'installed', 'system.containerId': parent.id || '' });
  }
  if (created && actor.applyEmbeddedItemPackage) await actor.applyEmbeddedItemPackage(created);
  if (created && actor.ensureBrokenTradeTalkLanguage) await actor.ensureBrokenTradeTalkLanguage();
  return created;
}

function updateChoiceListAfterResolution(choices, choiceIndex) {
  const nextChoices = foundry.utils.deepClone(choices);
  const current = nextChoices[choiceIndex];
  if (!current) return nextChoices;
  const remaining = Math.max(0, Number(current.quantity || 1) - 1);
  if (remaining <= 0) nextChoices.splice(choiceIndex, 1);
  else nextChoices[choiceIndex].quantity = remaining;
  return nextChoices;
}

function updateCurrentChoiceListAfterResolution(actor, resolvedChoice, fallbackIndex = 0) {
  const currentChoices = foundry.utils.deepClone(actor?.system?.creation?.pendingChoices ?? []);
  if (!currentChoices.length) return currentChoices;
  const resolvedKey = creationChoiceKey(resolvedChoice);
  const resolvedSignature = creationChoiceSignature(resolvedChoice);
  let index = -1;
  if (currentChoices[fallbackIndex] && creationChoiceKey(currentChoices[fallbackIndex]) === resolvedKey) index = fallbackIndex;
  if (index < 0) index = currentChoices.findIndex(choice => creationChoiceKey(choice) === resolvedKey);
  if (index < 0) index = currentChoices.findIndex(choice => creationChoiceSignature(choice) === resolvedSignature);
  if (index < 0) return currentChoices;
  return updateChoiceListAfterResolution(currentChoices, index);
}

function resolutionTypesForChoice(choice, selectedType) {
  const normalize = (value) => creationChoiceEffectiveType({ category: value }, String(value || '').trim());
  const types = [];
  for (const value of choice?.allowedTypes ?? []) {
    const normalized = normalize(value);
    if (normalized && !types.includes(normalized)) types.push(normalized);
  }
  if (!types.length && String(choice?.category || '').toLowerCase() === 'either') {
    for (const token of splitChoiceTokens(`${choice?.type ?? ''} ${choice?.text ?? ''}`)) {
      const normalized = normalize(token);
      if (['feat','mutation','augmentation','trinket','gear','weapon','armor','gem','mount','vehicle','tool','container','psypower','language'].includes(normalized) && !types.includes(normalized)) types.push(normalized);
    }
  }
  if (!types.length) types.push(normalize(selectedType));
  return types.filter(Boolean);
}

function choiceAllowsManualResolution(choice, type) {
  if (choice?.allowManual === true || choice?.filter?.allowManual === true) return true;
  return ['mark', 'attribute'].includes(String(type || '').trim());
}


function emptyMods() {
  return { mind: 0, precision: 0, tact: 0, power: 0, resistance: 0 };
}

function emptyLimits() {
  return { mind: -1, precision: -1, tact: -1, power: -1, resistance: -1 };
}

function scoreStructuredGrants(grants) {
  if (!grants || typeof grants !== 'object') return -1;
  let score = 0;
  score += Array.isArray(grants.items) ? grants.items.length * 10 : 0;
  score += Array.isArray(grants.choices) ? grants.choices.length * 8 : 0;
  score += Array.isArray(grants.languages) ? grants.languages.length * 4 : 0;
  score += Array.isArray(grants.conditions) ? grants.conditions.length * 3 : 0;
  for (const value of Object.values(grants.stats ?? {})) score += Math.abs(Number(value || 0)) * 5;
  for (const value of Object.values(grants.attributeCaps ?? {})) if (Number(value ?? -1) >= 0) score += 2;
  for (const value of Object.values(grants.attributeLocks ?? {})) if (Number(value ?? -1) >= 0) score += 2;
  for (const value of Object.values(normalizeLimbMaxMods(grants.limbMax ?? grants.limbHealth ?? {}))) score += Math.abs(Number(value || 0)) * 5;
  const resources = grants.resources ?? {};
  score += Math.abs(Number(resources.rations || 0)) + Math.abs(Number(resources.water || 0)) + Math.abs(Number(resources.corruption || 0)) * 5 + Math.abs(Number(resources.dynamicPower ?? resources.power ?? 0)) * 5;
  const currency = normalizeCurrency(resources.currency ?? resources);
  score += Math.abs(Number(currency.tc || 0)) + Math.abs(Number(currency.plumes || 0)) + Math.abs(Number(currency.nibs || 0));
  score += Math.abs(Number(grants.freeStatPoints || 0)) * 5;
  return score;
}

function selectStructuredGrants(origin) {
  const grants = origin?.system?.grants;
  return grants && typeof grants === 'object' && Object.keys(grants).length ? grants : null;
}

function numericCreationValue(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function emptyLimbMaxMods() {
  return Object.fromEntries(Object.keys(CREATION_LIMB_DEFAULTS).map(key => [key, 0]));
}

function normalizeLimbKey(value) {
  const key = String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const aliases = {
    head: 'head', skull: 'head', face: 'head',
    torso: 'torso', body: 'torso', chest: 'torso', abdomen: 'torso',
    'left arm': 'leftArm', leftarm: 'leftArm',
    'right arm': 'rightArm', rightarm: 'rightArm',
    'left leg': 'leftLeg', leftleg: 'leftLeg',
    'right leg': 'rightLeg', rightleg: 'rightLeg',
    'left hand': 'leftHand', lefthand: 'leftHand', 'right hand': 'rightHand', righthand: 'rightHand', 'left foot': 'leftFoot', leftfoot: 'leftFoot', 'right foot': 'rightFoot', rightfoot: 'rightFoot', 'hands feet': 'handsFeet', 'hands and feet': 'handsFeet', handsfeet: 'handsFeet', hands: 'handsFeet', feet: 'handsFeet'
  };
  return aliases[key] || '';
}

function normalizeLimbMaxMods(value = {}) {
  const result = emptyLimbMaxMods();
  if (!value || typeof value !== 'object') return result;
  for (const [rawKey, rawValue] of Object.entries(value)) {
    const limbKey = normalizeLimbKey(rawKey);
    if (!limbKey) continue;
    result[limbKey] += Number(rawValue || 0);
  }
  return result;
}

function normalizeGrantStats(value = {}) {
  const result = emptyMods();
  if (!value || typeof value !== 'object') return result;
  for (const key of Object.keys(result)) {
    const raw = value[key];
    const n = Number(raw);
    if (Number.isFinite(n)) result[key] += n;
  }
  return result;
}

function hasOwnFiniteNumber(source, key) {
  if (!source || typeof source !== 'object' || !Object.prototype.hasOwnProperty.call(source, key)) return false;
  return Number.isFinite(Number(source[key]));
}

function limbUpdateForCreationMods(currentLimbs = {}, limbMaxMods = {}, { resetBase = false, healDelta = true } = {}) {
  const update = {};
  const mods = normalizeLimbMaxMods(limbMaxMods);
  for (const [limbKey, defaultMax] of Object.entries(CREATION_LIMB_DEFAULTS)) {
    const delta = Number(mods[limbKey] || 0);
    const current = currentLimbs?.[limbKey] ?? {};
    const baseMax = resetBase ? defaultMax : Number(current.max || defaultMax);
    const baseHp = resetBase ? defaultMax : Number(current.hp || baseMax);
    const nextMax = Math.max(0, baseMax + delta);
    const nextHp = healDelta && delta > 0 ? Math.max(0, baseHp + delta) : Math.min(Math.max(0, baseHp), nextMax);
    update[`system.limbs.${limbKey}.max`] = nextMax;
    update[`system.limbs.${limbKey}.hp`] = nextHp;
    update[`system.limbs.${limbKey}.wounded`] = nextHp * 2 < nextMax;
  }
  return update;
}

function parsePermanentStatEffectsFromText(text) {
  const stats = emptyMods();
  const input = String(text || '');
  if (!input.trim()) return stats;
  const segments = input.split(/[;\n.]+/);
  for (const segment of segments) {
    const lowered = segment.toLowerCase();
    if (!/[+-]\s*\d+/.test(lowered)) continue;
    if (/\bor\b|wm discretion|checks?|against|when|while|temporary|turns?|rounds?|\bon\b|for\s+(?:\d+|[a-z]+)\s+turn/.test(lowered)) continue;
    if (/for\s+(?:bite|grapple|escape|reaction|initiative|distant|subtle|mental|learning|recall|sight|linked|ingested|extreme|environment|attacks?|handling)/.test(lowered)) continue;
    for (const match of segment.matchAll(/([+-])\s*(\d+)\s*(?:to\s+)?(mind|precision|tact|power|resistance)\b/gi)) {
      const after = segment.slice(match.index + match[0].length).replace(/\([^)]*\)/g, '').trim();
      if (after && !/^[,\s-]*$/.test(after)) continue;
      const sign = match[1] === '-' ? -1 : 1;
      const amount = sign * Number(match[2] || 0);
      const key = String(match[3] || '').toLowerCase();
      if (key in stats) stats[key] += amount;
    }
  }
  return stats;
}

function parseExplicitLimbMaxEffectsFromText(text) {
  const mods = emptyLimbMaxMods();
  const input = String(text || '');
  for (const match of input.matchAll(/([+-])\s*(\d+)\s*(?:limb\s*)?(?:health|hp)\s*(?:to|for|on)?\s*(head|torso|body|chest|left\s*arm|right\s*arm|left\s*leg|right\s*leg|hands(?:\s*and\s*feet)?|feet)?/gi)) {
    const sign = match[1] === '-' ? -1 : 1;
    const amount = sign * Number(match[2] || 0);
    const limbKey = normalizeLimbKey(match[3] || '');
    if (limbKey) mods[limbKey] += amount;
  }
  return mods;
}

function mergeStatMods(...values) {
  const result = emptyMods();
  for (const value of values) {
    const source = value && typeof value === 'object' ? value : {};
    for (const key of Object.keys(result)) result[key] += Number(source[key] || 0);
  }
  return result;
}


function itemContributesCorruptionAndPower(item) {
  if (!item) return false;
  const system = item.system ?? {};
  if (system.contributesCorruptionWhenOwned === true || system.bodyIntegrated === true) return true;
  // Socketed/installed gems are counted through their active host's generated socket effects.
  // This prevents a socketed gem from contributing once as an item and again through its host.
  if (item.type === 'gem' && (system.installedIn || system.socketedIn || system.embeddedIn || system.attachedTo || system.loaderFrameUpgrade)) return false;
  if (system.equipped === true || system.active === true || system.installed === true) return true;
  const state = String(system.inventoryState || system.functionalStatus || '').toLowerCase();
  if (['active', 'equipped', 'operational', 'worn'].includes(state)) return true;
  return false;
}

function itemCreationDerivedEffects(item) {
  const blank = { dynamicPower: 0, corruption: 0, stats: emptyMods(), freeStatPoints: 0, limbMax: emptyLimbMaxMods() };
  if (!item) return blank;
  if (isPendingOrDisabledItem(item)) return blank;
  const system = item.system ?? {};
  let dynamicPower = 0;
  let corruption = 0;
  if (item.type === 'toilerAffinity') {
    const tier = toilerTierFromItem(item);
    if (itemContributesCorruptionAndPower(item)) {
      dynamicPower = numericCreationValue(system.affinity?.powerLevel ?? system.powerLevel, tier);
      corruption = numericCreationValue(system.affinity?.corruption ?? system.corruption, tier);
    }
  } else if (item.type === 'gem' && !item.flags?.crichtonis?.toilerShard) {
    if (itemContributesCorruptionAndPower(item)) {
      dynamicPower = numericCreationValue(system.powerLevel ?? system.slotSize, 0);
      corruption = numericCreationValue(system.corruption, 0);
    }
  } else if (PROGRESSION_ITEM_TYPES.has(item.type)) {
    dynamicPower = numericCreationValue(system.powerLevel ?? system.progression?.powerLevel, 0);
    corruption = numericCreationValue(system.corruption ?? system.progression?.corruption, 0);
  }

  const grantResources = system.grants?.resources ?? {};
  dynamicPower += Number(grantResources.dynamicPower ?? grantResources.power ?? system.sheetImpact?.dynamicPower ?? 0);
  corruption += Number(grantResources.corruption ?? system.sheetImpact?.corruption ?? 0);

  const explicitStats = system.grants?.stats ?? {};
  const impactStats = system.sheetImpact?.autoAppliedStats ?? system.sheetImpact?.stats ?? {};
  const statsSourceText = [
    system.workbookFields?.['Changes to Stats?'],
    system.sheetImpact?.statChanges,
    system.bonuses,
    system.description
  ].filter(Boolean).join('; ');
  const parsedStats = ['mutation', 'augmentation'].includes(item.type)
    ? parsePermanentStatEffectsFromText(statsSourceText)
    : emptyMods();
  const impactNormalized = normalizeGrantStats(impactStats);
  const stats = emptyMods();
  for (const key of Object.keys(stats)) {
    if (hasOwnFiniteNumber(explicitStats, key)) stats[key] = Number(explicitStats[key]);
    else if (Number(impactNormalized[key] || 0)) stats[key] = Number(impactNormalized[key] || 0);
    else stats[key] = Number(parsedStats[key] || 0);
  }

  // D65 bars inferred permanent grants for these reviewed profiles. Musculature is derived separately.
  if (item.type === 'mutation' && D65_GUIDANCE[item.name]) {
    for (const key of Object.keys(stats)) stats[key] = 0;
  }
  const limbMax = mergeLimbMaxMods(
    normalizeLimbMaxMods(system.grants?.limbMax ?? system.grants?.limbHealth ?? {}),
    normalizeLimbMaxMods(system.sheetImpact?.limbMax ?? system.sheetImpact?.limbHealth ?? system.limbMaxModifiers ?? system.limbHealthModifiers),
    parseExplicitLimbMaxEffectsFromText(system.bonuses),
    parseExplicitLimbMaxEffectsFromText(system.sheetImpact?.statChanges),
    parseExplicitLimbMaxEffectsFromText(system.workbookFields?.['Changes to Stats?'])
  );

  return {
    dynamicPower: Math.max(0, dynamicPower),
    corruption: Math.max(0, corruption),
    stats,
    freeStatPoints: Math.max(0, Number(system.grants?.freeStatPoints || 0)),
    limbMax
  };
}

function mergeLimbMaxMods(...values) {
  const result = emptyLimbMaxMods();
  for (const value of values) {
    const source = value && typeof value === 'object' ? value : {};
    for (const key of Object.keys(result)) result[key] += Number(source[key] || 0);
  }
  return result;
}

function hasAnyCreationDerivedEffect(effects = {}) {
  if (Number(effects.dynamicPower ?? effects.power ?? 0) || Number(effects.corruption || 0) || Number(effects.freeStatPoints || 0)) return true;
  if (Object.values(effects.stats ?? {}).some(value => Number(value || 0))) return true;
  if (Object.values(effects.limbMax ?? {}).some(value => Number(value || 0))) return true;
  return false;
}
function normalizeCurrency(resources = {}) {
  const currency = resources.currency && typeof resources.currency === 'object' ? resources.currency : {};
  return {
    tc: Math.max(0, Number(currency.tc ?? resources.tc ?? 0) || 0),
    plumes: Math.max(0, Number(currency.plumes ?? 0) || 0),
    nibs: Math.max(0, Number(currency.nibs ?? 0) || 0)
  };
}

function mergeCurrency(base, delta = {}) {
  return {
    tc: Math.max(0, Number(base.tc || 0) + Number(delta.tc || 0)),
    plumes: Math.max(0, Number(base.plumes || 0) + Number(delta.plumes || 0)),
    nibs: Math.max(0, Number(base.nibs || 0) + Number(delta.nibs || 0))
  };
}

function grantItemFromToken(token, data) {
  const item = makePlaceholderItem(token, data);
  return {
    uuid: '',
    name: item.name,
    type: item.type || 'gear',
    quantity: Math.max(1, Number(item.system?.quantity || 1)),
    system: item.system ?? {},
    notes: 'Generated from legacy kit text.'
  };
}

function fallbackStructuredGrants(origin, data) {
  const grants = {
    items: [],
    languages: [],
    stats: emptyMods(),
    freeStatPoints: 0,
    attributeCaps: emptyLimits(),
    attributeLocks: emptyLimits(),
    choices: [],
    resources: { currency: { tc: 0, plumes: 0, nibs: 0 }, rations: 0, water: 0, corruption: 0, dynamicPower: 0 },
    limbMax: emptyLimbMaxMods(),
    conditions: [],
    effects: []
  };
  const statsText = origin.stats || origin.statsText || '';
  const mods = parseStatMods(statsText);
  for (const [key, value] of Object.entries(mods)) grants.stats[key] += Number(value || 0);
  grants.freeStatPoints = parseFreeStatPoints(statsText);
  const limits = parseAttributeLimits([statsText, origin.limitations, origin.description].filter(Boolean).join(' '));
  grants.attributeCaps = limits.caps;
  grants.attributeLocks = limits.locks;

  const allText = [origin.kit || origin.kitText, statsText, origin.limitations, origin.description].filter(Boolean).join(' ');
  grants.limbMax = mergeLimbMaxMods(grants.limbMax, parseExplicitLimbMaxEffectsFromText(allText));
  const langSignals = parseLanguageSignals(allText, data);
  grants.languages.push(...langSignals.found);
  grants.choices.push(...langSignals.pending.map(c => ({ ...c, source: origin.name })));

  for (const token of tokenizeKitText(origin.kit || origin.kitText || '')) {
    const resourceChanges = deriveResourceChanges(token, data.parsers);
    grants.resources.currency.tc += Number(resourceChanges.tc || 0);
    grants.resources.rations += Number(resourceChanges.rations || 0);
    grants.resources.water += Number(resourceChanges.water || 0);
    const tokenChoices = parseChoiceObjects(token);
    if (tokenChoices.length) {
      grants.choices.push(...tokenChoices.map(c => ({ ...c, source: origin.name })));
      continue;
    }
    grants.items.push(grantItemFromToken(token, data));
  }
  return grants;
}


function featChoiceScope(choice) {
  const raw = normalizeChoiceText([
    choice?.type,
    choice?.text,
    ...(choice?.allowedTypes ?? []),
    ...(choice?.requiredTags ?? []),
    ...(choice?.preferredTags ?? [])
  ].filter(Boolean).join(' '));
  if (/\bsurvival(?:ist)?\b|\bsurvival based\b|\bsurvival feat\b/.test(raw)) return 'survival';
  if (/\bany\b|\bbonus feat\b|\bchoose a feat\b|\bfeat\b/.test(raw)) return 'any';
  return raw || 'feat';
}

function creationChoiceSignature(choice) {
  const key = creationChoiceKey(choice);
  const quantity = Math.max(1, Number(choice?.quantity || 1));
  return `${key}:qty-${quantity}`;
}

function creationChoiceConceptKey(choice) {
  const source = choiceSourceKey(choice);
  const category = String(choice?.category || choice?.type || '').toLowerCase().replace(/\s+/g, '');
  const raw = normalizeChoiceText([
    choice?.type,
    choice?.text,
    ...(choice?.allowedTypes ?? []),
    ...(choice?.requiredTags ?? []),
    ...(choice?.preferredTags ?? [])
  ].filter(Boolean).join(' '));
  const tags = new Set();
  const tokenMap = [
    ['any', /\bany\b|\bfeat\b/],
    ['basic', /\bbasic\b/],
    ['survival', /\bsurvival\b/],
    ['small', /\bsmall\b|\bminor\b/],
    ['tech', /\btech\b|\btechnology\b|\bcyber\b/],
    ['magic', /\bmagic\b|\barcane\b|\bcrystal\b|\bgem\b/],
    ['relic', /\brelic\b|\btrinket\b|\btoken\b/],
    ['tool', /\btool\b|\binstrument\b/],
    ['weapon', /\bweapon\b|\bnatural\b/],
    ['armor', /\barmor\b|\barmour\b/],
    ['mount', /\bmount\b|\bbeast\b|\bcompanion\b|\banimal\b/],
    ['mutation', /\bmutation\b|\btier\b/],
    ['augmentation', /\baugmentation\b|\bimplant\b|\bcybernetic\b/],
    ['language', /\blanguage\b|\bspoken\b|\bsettlement\b/],
    ['gear', /\bgear\b|\bkit\b/]
  ];
  for (const [tag, pattern] of tokenMap) if (pattern.test(raw)) tags.add(tag);
  if (category === 'feat') return `${source}:${category}:${featChoiceScope(choice)}`;
  if (category === 'trinket') return `${source}:${category}:${tags.has('relic') ? 'relic' : 'trinket'}`;
  if (category === 'tool') return `${source}:${category}:${tags.has('basic') ? 'basic' : 'tool'}`;
  if (category === 'gear' && tags.has('survival')) return `${source}:${category}:survival`;
  if (category === 'mark') return `${source}:${category}:kit-review`;
  const compactTags = Array.from(tags).sort().join('|');
  return `${source}:${category}:${compactTags || raw}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function signedNumber(value) {
  const n = Number(value || 0);
  return n > 0 ? `+${n}` : `${n}`;
}


function isCreationAttributeChoice(choice) {
  return creationChoiceEffectiveType(choice) === 'attribute';
}

function isCreationMarkChoice(choice) {
  return creationChoiceEffectiveType(choice) === 'mark';
}

function isOutstandingCreationChoice(choice) {
  return !isCreationAttributeChoice(choice) && !isCreationMarkChoice(choice);
}

function normalizedCreationOriginType(value) {
  const raw = normalizeChoiceKeyPart(value);
  if (['species', 'specie'].includes(raw)) return 'species';
  if (['society', 'societies'].includes(raw)) return 'society';
  if (['background', 'backgrounds'].includes(raw)) return 'background';
  if (['occupation', 'occupations'].includes(raw)) return 'occupation';
  return raw;
}

function tagCreationOrigin(origin, creationSourceType) {
  if (!origin) return null;
  return { ...origin, creationSourceType: normalizedCreationOriginType(creationSourceType) };
}

function inferCreationOriginType(origin) {
  const explicit = normalizedCreationOriginType(origin?.creationSourceType || origin?.originType || origin?.sourceType || origin?.system?.creationSourceType || origin?.system?.originType || '');
  if (['species', 'society', 'background', 'occupation'].includes(explicit)) return explicit;
  const name = String(origin?.name || '').trim();
  if (!name) return 'kit';
  const sources = originGroupsFromGameData();
  if ((sources.species ?? []).some(o => o?.name === name)) return 'species';
  if ((sources.societies ?? []).some(o => o?.name === name)) return 'society';
  if ((sources.backgrounds ?? []).some(o => o?.name === name)) return 'background';
  if ((sources.occupations ?? []).some(o => o?.name === name && (!origin?.variant || o?.variant === origin.variant))) return 'occupation';
  return 'kit';
}

function creationKitSourceId(origin) {
  const name = normalizeChoiceKeyPart(origin?.name || '');
  if (!name) return '';
  const kind = inferCreationOriginType(origin);
  const variant = normalizeChoiceKeyPart(origin?.variant || '');
  const parts = [kind || 'kit'];
  if (kind === 'occupation' && variant) parts.push(variant);
  parts.push(name);
  return parts.filter(Boolean).join(':');
}

function stampCreationChoiceForOrigin(choice, origin) {
  if (!choice || typeof choice !== 'object') return choice;
  const stamped = clone(choice);
  const sourceId = creationKitSourceId(origin) || choiceSourceKey(stamped);
  const name = String(origin?.name || '').trim();
  if (!stamped.source && name) stamped.source = `${name} Kit`;
  if (sourceId) {
    stamped.kitSourceId = sourceId;
    stamped.kitSourceKey = sourceId;
    stamped.sourceKey = sourceId;
  }
  stamped.choiceKey = creationChoiceKey(stamped);
  return stamped;
}

function originGroupsFromGameData() {
  const root = game.crichtonis?.data ?? {};
  return root.origins ?? root ?? {};
}

function selectedCreationOriginsForActor(actor) {
  const sources = originGroupsFromGameData();
  return [
    tagCreationOrigin((sources.species ?? []).find(o => o.name === actor?.system?.species), 'species'),
    tagCreationOrigin((sources.societies ?? []).find(o => o.name === actor?.system?.society), 'society'),
    tagCreationOrigin((sources.backgrounds ?? []).find(o => o.name === actor?.system?.background), 'background'),
    tagCreationOrigin((sources.occupations ?? []).find(o => o.name === actor?.system?.occupation), 'occupation')
  ].filter(Boolean);
}

function creationOriginMatchesSource(origin, key) {
  if (!origin || !key) return false;
  const keys = new Set([
    creationKitSourceId(origin),
    creationChoiceSourceKey(origin.name),
    creationChoiceSourceKey(`${origin.name} kit`),
    creationChoiceSourceKey(`${origin.name} species kit`),
    creationChoiceSourceKey(`${origin.name} specie kit`),
    creationChoiceSourceKey(`${origin.name} society kit`),
    creationChoiceSourceKey(`${origin.name} background kit`),
    creationChoiceSourceKey(`${origin.name} occupation kit`),
    originKey(origin)
  ].filter(Boolean));
  if (keys.has(key)) return true;
  return Array.from(keys).some(candidate => candidate && (candidate.includes(key) || key.includes(candidate)));
}

function creationOriginForChoice(actor, choice) {
  const key = choiceSourceKey(choice);
  return selectedCreationOriginsForActor(actor).find(origin => creationOriginMatchesSource(origin, key)) ?? null;
}

function creationStaticGrantSummaryForChoice(actor, choice) {
  const origin = creationOriginForChoice(actor, choice);
  if (!origin) return [];
  const grants = normalizeStructuredGrants(origin, game.crichtonis?.data ?? {});
  const rows = [];
  const languages = Array.from(new Set((grants.languages ?? []).map(v => normalizeLanguageGrantEntry(v).name).filter(Boolean))).sort();
  if (languages.length) rows.push(`Fixed language${languages.length === 1 ? '' : 's'}: ${languages.join(', ')}`);
  const stats = Object.entries(grants.stats ?? {}).filter(([, value]) => Number(value || 0));
  if (stats.length) rows.push(`Trait modifiers: ${stats.map(([key, value]) => `${key.charAt(0).toUpperCase()}${key.slice(1)} ${signedNumber(value)}`).join(', ')}`);
  if (Number(grants.freeStatPoints || 0)) rows.push(`Free stat points: ${signedNumber(grants.freeStatPoints)}`);
  const caps = Object.entries(grants.attributeCaps ?? {}).filter(([, value]) => Number(value ?? -1) >= 0);
  if (caps.length) rows.push(`Trait caps: ${caps.map(([key, value]) => `${key.charAt(0).toUpperCase()}${key.slice(1)} ${value}`).join(', ')}`);
  const locks = Object.entries(grants.attributeLocks ?? {}).filter(([, value]) => Number(value ?? -1) >= 0);
  if (locks.length) rows.push(`Trait locks: ${locks.map(([key, value]) => `${key.charAt(0).toUpperCase()}${key.slice(1)} ${value}`).join(', ')}`);
  const resources = [];
  const currency = normalizeCurrency(grants.resources?.currency ?? grants.resources ?? {});
  if (currency.tc) resources.push(`${currency.tc} TC`);
  if (currency.plumes) resources.push(`${currency.plumes} plume${currency.plumes === 1 ? '' : 's'}`);
  if (currency.nibs) resources.push(`${currency.nibs} nib${currency.nibs === 1 ? '' : 's'}`);
  if (Number(grants.resources?.rations || 0)) resources.push(`${grants.resources.rations} ration${Number(grants.resources.rations) === 1 ? '' : 's'}`);
  if (Number(grants.resources?.water || 0)) resources.push(`${grants.resources.water} water`);
  if (Number(grants.resources?.dynamicPower ?? grants.resources?.power ?? 0)) resources.push(`Dynamic Power ${signedNumber(grants.resources.dynamicPower ?? grants.resources.power)}`);
  if (Number(grants.resources?.corruption || 0)) resources.push(`Corruption ${signedNumber(grants.resources.corruption)}`);
  if (resources.length) rows.push(`Fixed resources: ${resources.join(', ')}`);
  const items = Array.from(new Set((grants.items ?? []).map(i => String(i?.name || i?.text || '').trim()).filter(Boolean))).sort();
  if (items.length) rows.push(`Fixed kit item${items.length === 1 ? '' : 's'}: ${items.join(', ')}`);
  return rows;
}

function creationStaticGrantSummaryForOrigin(origin, data = game.crichtonis?.data ?? {}) {
  if (!origin) return [];
  const grants = normalizeStructuredGrants(origin, data);
  const rows = [];
  const languages = Array.from(new Set((grants.languages ?? []).map(v => normalizeLanguageGrantEntry(v).name).filter(Boolean))).sort();
  if (languages.length) rows.push(`Fixed language${languages.length === 1 ? '' : 's'}: ${languages.join(', ')}`);
  const stats = Object.entries(grants.stats ?? {}).filter(([, value]) => Number(value || 0));
  if (stats.length) rows.push(`Trait modifiers: ${stats.map(([key, value]) => `${key.charAt(0).toUpperCase()}${key.slice(1)} ${signedNumber(value)}`).join(', ')}`);
  if (Number(grants.freeStatPoints || 0)) rows.push(`Free stat points: ${signedNumber(grants.freeStatPoints)}`);
  const caps = Object.entries(grants.attributeCaps ?? {}).filter(([, value]) => Number(value ?? -1) >= 0);
  if (caps.length) rows.push(`Trait caps: ${caps.map(([key, value]) => `${key.charAt(0).toUpperCase()}${key.slice(1)} ${value}`).join(', ')}`);
  const locks = Object.entries(grants.attributeLocks ?? {}).filter(([, value]) => Number(value ?? -1) >= 0);
  if (locks.length) rows.push(`Trait locks: ${locks.map(([key, value]) => `${key.charAt(0).toUpperCase()}${key.slice(1)} ${value}`).join(', ')}`);
  const resources = [];
  const currency = normalizeCurrency(grants.resources?.currency ?? grants.resources ?? {});
  if (currency.tc) resources.push(`${currency.tc} TC`);
  if (currency.plumes) resources.push(`${currency.plumes} plume${currency.plumes === 1 ? '' : 's'}`);
  if (currency.nibs) resources.push(`${currency.nibs} nib${currency.nibs === 1 ? '' : 's'}`);
  if (Number(grants.resources?.rations || 0)) resources.push(`${grants.resources.rations} ration${Number(grants.resources.rations) === 1 ? '' : 's'}`);
  if (Number(grants.resources?.water || 0)) resources.push(`${grants.resources.water} water`);
  if (Number(grants.resources?.dynamicPower ?? grants.resources?.power ?? 0)) resources.push(`Dynamic Power ${signedNumber(grants.resources.dynamicPower ?? grants.resources.power)}`);
  if (Number(grants.resources?.corruption || 0)) resources.push(`Corruption ${signedNumber(grants.resources.corruption)}`);
  if (resources.length) rows.push(`Fixed resources: ${resources.join(', ')}`);
  const limbMax = Object.entries(normalizeLimbMaxMods(grants.limbMax ?? grants.limbHealth ?? {})).filter(([, value]) => Number(value || 0));
  if (limbMax.length) rows.push(`Limb health modifiers: ${limbMax.map(([key, value]) => `${key} ${signedNumber(value)}`).join(', ')}`);
  const items = Array.from(new Set((grants.items ?? []).map(i => String(i?.name || i?.text || '').trim()).filter(Boolean))).sort();
  if (items.length) rows.push(`Fixed kit item${items.length === 1 ? '' : 's'}: ${items.join(', ')}`);
  const choices = Array.from(new Set(mergeCreationChoices(grants.choices ?? []).map(c => String(c?.text || '').trim()).filter(Boolean))).sort();
  if (choices.length) rows.push(`Resolved/required selections: ${choices.join('; ')}`);
  return rows;
}

function creationAppliedKitSummaryRows(origins = [], data = game.crichtonis?.data ?? {}) {
  const rows = [];
  for (const origin of origins) {
    const name = String(origin?.name || '').trim();
    if (!name) continue;
    const summary = creationStaticGrantSummaryForOrigin(origin, data);
    if (!summary.length) rows.push(`${name} Kit: no fixed grants beyond its selected kit choices.`);
    else for (const row of summary) rows.push(`${name} Kit: ${row}`);
  }
  return Array.from(new Set(rows));
}


function sumCreationPackageTotals(actor, { includeItems = true } = {}) {
  const totals = {
    stats: emptyMods(),
    freeStatPoints: 0,
    attributeCaps: emptyLimits(),
    attributeLocks: emptyLimits(),
    itemStats: emptyMods(),
    itemFreeStatPoints: 0
  };
  const data = game.crichtonis?.data ?? {};
  for (const origin of selectedCreationOriginsForActor(actor)) {
    const grants = normalizeStructuredGrants(origin, data);
    for (const key of Object.keys(totals.stats)) totals.stats[key] += Number(grants.stats?.[key] || 0);
    totals.freeStatPoints += Number(grants.freeStatPoints || 0);
    for (const key of Object.keys(totals.attributeCaps)) {
      if (Number(grants.attributeCaps?.[key] ?? -1) >= 0) totals.attributeCaps[key] = Number(grants.attributeCaps[key]);
      if (Number(grants.attributeLocks?.[key] ?? -1) >= 0) totals.attributeLocks[key] = Number(grants.attributeLocks[key]);
    }
  }
  if (includeItems) {
    const kitItems = Array.from(actor?.items ?? []).filter(item => item?.flags?.crichtonis?.fromKit || item?.flags?.crichtonis?.resolvedChoice || item?.flags?.crichtonis?.progressionPackage || item?.flags?.crichtonis?.progressionLinkedItem);
    for (const item of kitItems) {
      const effects = itemCreationDerivedEffects(item);
      for (const key of Object.keys(totals.itemStats)) totals.itemStats[key] += Number(effects.stats?.[key] || 0);
      totals.itemFreeStatPoints += Number(effects.freeStatPoints || 0);
    }
  }
  return totals;
}

function normalizeSpentStatPoints(value = {}, earned = Infinity) {
  const spent = normalizeGrantStats(value);
  for (const key of Object.keys(spent)) spent[key] = Math.max(0, Number(spent[key] || 0));
  if (!Number.isFinite(earned)) return spent;
  let remaining = Math.max(0, Number(earned || 0));
  for (const key of Object.keys(spent)) {
    const used = Math.min(spent[key], remaining);
    spent[key] = used;
    remaining -= used;
  }
  return spent;
}

function totalSpentStatPoints(spent = {}) {
  return Object.values(spent).reduce((sum, value) => sum + Math.max(0, Number(value || 0)), 0);
}

function positiveCreationStatPools(value = {}) {
  const pools = emptyMods();
  const source = normalizeGrantStats(value);
  for (const key of Object.keys(pools)) pools[key] = Math.max(0, Number(source[key] || 0));
  return pools;
}

function negativeCreationStatMods(value = {}) {
  const mods = emptyMods();
  const source = normalizeGrantStats(value);
  for (const key of Object.keys(mods)) mods[key] = Math.min(0, Number(source[key] || 0));
  return mods;
}

function normalizeSpentGrantedStatPoints(spent = {}, pools = {}) {
  const normalized = normalizeGrantStats(spent);
  const limits = positiveCreationStatPools(pools);
  for (const key of Object.keys(normalized)) normalized[key] = Math.max(0, Math.min(Number(normalized[key] || 0), Number(limits[key] || 0)));
  return normalized;
}

function remainingGrantedStatPoints(pools = {}, spent = {}) {
  const limits = positiveCreationStatPools(pools);
  const used = normalizeSpentGrantedStatPoints(spent, limits);
  const remaining = emptyMods();
  for (const key of Object.keys(remaining)) remaining[key] = Math.max(0, Number(limits[key] || 0) - Number(used[key] || 0));
  return remaining;
}

function totalGrantedStatPointsRemaining(pools = {}, spent = {}) {
  return Object.values(remainingGrantedStatPoints(pools, spent)).reduce((sum, value) => sum + Math.max(0, Number(value || 0)), 0);
}

function effectiveCreationGrantedStatPointsForActor(actor, { includeItems = true } = {}) {
  const totals = sumCreationPackageTotals(actor, { includeItems });
  const storedGrantPools = positiveCreationStatPools(actor?.system?.creation?.grantedStatPoints ?? {});
  const storedPackageStats = normalizeGrantStats(actor?.system?.creation?.packageStatMods ?? {});
  const packageStats = hasAnyNumberObjectValue(totals.stats) ? totals.stats : storedPackageStats;
  const rawGranted = positiveCreationStatPools(packageStats);
  const negativeStats = negativeCreationStatMods(packageStats);
  const granted = emptyMods();
  for (const key of Object.keys(granted)) {
    const baseWithoutPackageGrant = 3 + Number(negativeStats[key] || 0) + Number(totals.itemStats?.[key] || 0);
    const actorCaps = actor?.system?.creation?.attributeCaps ?? {};
    const actorLocks = actor?.system?.creation?.attributeLocks ?? {};
    const lock = Number(totals.attributeLocks?.[key] ?? actorLocks?.[key] ?? -1);
    const cap = Number(totals.attributeCaps?.[key] ?? actorCaps?.[key] ?? -1);
    let allowed = Number(rawGranted[key] || 0);
    if (lock >= 0) allowed = Math.max(0, Math.min(allowed, lock - baseWithoutPackageGrant));
    else if (cap >= 0) allowed = Math.max(0, Math.min(allowed, cap - baseWithoutPackageGrant));
    granted[key] = Math.max(0, allowed, Number(storedGrantPools[key] || 0));
  }
  return granted;
}

function effectiveCreationSpentGrantedStatPointsForActor(actor, pools = null) {
  const effectivePools = pools ?? effectiveCreationGrantedStatPointsForActor(actor);
  return normalizeSpentGrantedStatPoints(actor?.system?.creation?.spentGrantedStatPoints ?? {}, effectivePools);
}

function creationSelectionKeyForParts({ species = '', society = '', background = '', occupation = '' } = {}) {
  return [species, society, background, occupation].map(value => normalizeChoiceKeyPart(value || '')).join('|');
}

function creationSelectionKeyForActor(actor) {
  return creationSelectionKeyForParts({
    species: actor?.system?.species || '',
    society: actor?.system?.society || '',
    background: actor?.system?.background || '',
    occupation: actor?.system?.occupation || ''
  });
}

function creationAppliedSelectionKeyForActor(actor) {
  const applied = actor?.getFlag?.('crichtonis', 'creationAppliedSelections') ?? actor?.flags?.crichtonis?.creationAppliedSelections ?? {};
  return creationSelectionKeyForParts({
    species: applied.species || '',
    society: applied.society || '',
    background: applied.background || '',
    occupation: applied.occupation || ''
  });
}

function hasAnyNumberObjectValue(value = {}) {
  return Object.values(value && typeof value === 'object' ? value : {}).some(v => Number(v || 0));
}

function creationKitResolutionCompletionFlag(actor) {
  const marker = actor?.getFlag?.('crichtonis', 'creationKitResolutionComplete') ?? actor?.flags?.crichtonis?.creationKitResolutionComplete ?? {};
  return marker && typeof marker === 'object' ? marker : {};
}

function isCreationKitResolutionTrusted(actor) {
  const selectedKey = creationSelectionKeyForActor(actor);
  const completedKey = String(actor?.system?.creation?.kitResolutionSelectionKey || '').trim();
  const appliedKey = creationAppliedSelectionKeyForActor(actor);
  const flagKey = String(creationKitResolutionCompletionFlag(actor)?.selectionKey || '').trim();
  const systemTrusted = !!actor?.system?.creation?.kitResolutionComplete && (!selectedKey || completedKey === selectedKey || appliedKey === selectedKey);
  const flagTrusted = !!flagKey && (!selectedKey || flagKey === selectedKey);
  return systemTrusted || flagTrusted;
}

function inferSpentStatPointsFromCurrentActor(actor, totals, earnedFreeStatPoints) {
  const current = actor?.system?.attributes ?? {};
  const inferred = emptyMods();
  for (const key of Object.keys(inferred)) {
    const packageValue = 3 + Number(totals.stats?.[key] || 0) + Number(totals.itemStats?.[key] || 0);
    inferred[key] = Math.max(0, Number(current[key] || 0) - packageValue);
  }
  return normalizeSpentStatPoints(inferred, earnedFreeStatPoints);
}

function sameNumberObject(a = {}, b = {}, keys = Object.keys(emptyMods())) {
  return keys.every(key => Number(a?.[key] ?? 0) === Number(b?.[key] ?? 0));
}

function optionMarkupForChoice(options, { placeholder = '' } = {}) {
  const prefix = placeholder ? `<option value="">${escapeHtml(placeholder)}</option>` : '';
  return prefix + options.map(o => {
    const attrs = [
      `value="${escapeHtml(o.uuid)}"`,
      o.languageRoot ? `data-language-root="${escapeHtml(o.languageRoot)}"` : '',
      o.gmApprovalRequired ? 'data-gm-approval-required="true"' : ''
    ].filter(Boolean).join(' ');
    const label = `${o.label || o.name || o.uuid}${o.gmApprovalRequired ? ' (WM approval)' : ''}`;
    return `<option ${attrs}>${escapeHtml(label)}</option>`;
  }).join('');
}

function removePendingChoiceSourceGroup(actor, sourceKey) {
  const currentChoices = foundry.utils.deepClone(actor?.system?.creation?.pendingChoices ?? []);
  if (!sourceKey) return currentChoices;
  return currentChoices.filter(choice => choiceSourceKey(choice) !== sourceKey);
}

function resolvedKitSourcesForActor(actor) {
  return new Set((actor?.system?.creation?.resolvedKitSources ?? []).map(creationChoiceSourceKey).filter(Boolean));
}

function resolvedKitChoiceKeysForActor(actor) {
  const keys = new Set((actor?.system?.creation?.resolvedKitChoiceKeys ?? []).map(normalizeHierarchicalChoiceKey).filter(Boolean));
  for (const key of creationKitResolutionCompletionFlag(actor)?.choiceKeys ?? []) {
    const normalized = normalizeHierarchicalChoiceKey(key);
    if (normalized) keys.add(normalized);
  }
  return keys;
}

function stagedKitChoiceRecordsForActor(actor) {
  const staged = actor?.getFlag?.('crichtonis', 'stagedKitChoices') ?? actor?.flags?.crichtonis?.stagedKitChoices ?? [];
  return Array.isArray(staged) ? staged : [];
}

function stagedKitChoiceKeysForActor(actor) {
  const keys = new Set();
  for (const entry of stagedKitChoiceRecordsForActor(actor)) {
    for (const key of entry?.choiceKeys ?? []) {
      const normalized = normalizeHierarchicalChoiceKey(key);
      if (normalized) keys.add(normalized);
    }
  }
  return keys;
}

function stagedKitSourceKeysForActor(actor) {
  const keys = new Set();
  for (const entry of stagedKitChoiceRecordsForActor(actor)) {
    const normalized = creationChoiceSourceKey(entry?.sourceKey || '');
    if (normalized) keys.add(normalized);
  }
  return keys;
}

function reliableResolvedKitSourceKeysForActor(actor) {
  const keys = new Set();
  for (const key of resolvedKitSourcesForActor(actor)) {
    const normalized = creationChoiceSourceKey(key);
    // Only exact hierarchical source keys are trusted here. This avoids the old broad-source bug
    // where resolving one vague source could hide unrelated kits.
    if (normalized && normalized.includes(':')) keys.add(normalized);
  }
  for (const key of stagedKitSourceKeysForActor(actor)) {
    if (key && key.includes(':')) keys.add(key);
  }
  for (const key of creationKitResolutionCompletionFlag(actor)?.sourceKeys ?? []) {
    const normalized = creationChoiceSourceKey(key);
    if (normalized && normalized.includes(':')) keys.add(normalized);
  }
  return keys;
}

function choicesExcludingResolvedSources(actor, choices = []) {
  const resolvedChoices = resolvedKitChoiceKeysForActor(actor);
  const stagedChoices = stagedKitChoiceKeysForActor(actor);
  const resolvedSources = reliableResolvedKitSourceKeysForActor(actor);
  if (!resolvedChoices.size && !stagedChoices.size && !resolvedSources.size) return choices;
  return choices.filter(choice => {
    const key = creationChoiceKey(choice);
    if (resolvedChoices.has(key) || stagedChoices.has(key)) return false;
    const source = choiceSourceKey(choice);
    return !(source && resolvedSources.has(source));
  });
}

function sameCreationChoiceKeySet(a = [], b = []) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  const left = a.map(creationChoiceKey).sort();
  const right = b.map(creationChoiceKey).sort();
  return left.every((key, index) => key === right[index]);
}

function creationChoiceQualityScore(choice) {
  const text = String(choice?.text || '').trim();
  let score = text.length;
  if (/^choose\s+\d+\s+/i.test(text)) score -= 20;
  if (/\bof your choice\b|\bfrom your\b|\bgranted by\b|\breflecting\b/i.test(text)) score += 12;
  if ((choice?.allowedTypes ?? []).length) score += 4;
  if ((choice?.requiredTags ?? []).length) score += 4;
  if ((choice?.preferredTags ?? []).length) score += 2;
  if (choice?.minTier || choice?.maxTier) score += 5;
  return score;
}

function mergeCreationChoices(...choiceArrays) {
  const merged = [];
  const seen = new Map();
  for (const choices of choiceArrays) {
    if (!Array.isArray(choices)) continue;
    for (const raw of choices) {
      if (!raw || typeof raw !== 'object') continue;
      const choice = clone(raw);
      choice.quantity = Math.max(1, Number(choice.quantity || 1));
      choice.sourceKey = choiceSourceKey(choice);
      choice.kitSourceId = choice.sourceKey;
      choice.kitSourceKey = choice.sourceKey;
      choice.choiceKey = creationChoiceKey(choice);
      const key = creationChoiceConceptKey(choice) || choice.choiceKey;
      const existingIndex = seen.get(key);
      if (existingIndex !== undefined) {
        const previous = merged[existingIndex];
        if (creationChoiceQualityScore(choice) > creationChoiceQualityScore(previous)) {
          const quantity = Math.max(Number(previous.quantity || 1), Number(choice.quantity || 1));
          merged[existingIndex] = { ...choice, quantity };
        }
        continue;
      }
      seen.set(key, merged.length);
      merged.push(choice);
    }
  }
  return merged;
}

function originKey(origin) {
  return normalizeChoiceText(`${origin?.name ?? ''} ${origin?.variant ?? ''} ${origin?.type ?? ''} ${origin?.system?.category ?? ''}`);
}

function originGainsNaturalWeapon(origin) {
  if (!origin) return false;
  const grants = selectStructuredGrants(origin) ?? {};
  const wf = origin.system?.workbookFields ?? origin.workbookFields ?? {};
  const text = [
    origin.name, origin.type, origin.category, origin.description, origin.kit, origin.notes,
    wf['Kit Text'], wf['Fixed Grants'], wf['Foundry Grant Notes'], wf['Grant Payload JSON'], wf['Limitations'],
    ...(grants.items ?? []).map(item => `${item?.name ?? ''} ${item?.type ?? ''}`),
    ...(grants.choices ?? []).map(choice => `${choice?.category ?? ''} ${choice?.type ?? ''} ${choice?.text ?? ''}`),
    ...(grants.rules ?? [])
  ].filter(Boolean).join(' ').toLowerCase();
  return /natural\s+(?:weapon|attack)|body[-\s]?grown\s+weapon|thorned\s+arms|hard[-\s]?plated\s+heads/.test(text);
}


function canonicalChoice(category, text, source, extra = {}) {
  return {
    category,
    text,
    quantity: Math.max(1, Number(extra.quantity || 1)),
    source,
    type: extra.type || category,
    allowedTypes: extra.allowedTypes || undefined,
    requiredTags: extra.requiredTags || undefined,
    preferredTags: extra.preferredTags || undefined,
    minTier: extra.minTier,
    maxTier: extra.maxTier,
    filter: extra.filter || undefined
  };
}

function creationKitReviewChoiceForOrigin(origin) {
  const name = String(origin?.name || '').trim();
  if (!name) return null;
  return stampCreationChoiceForOrigin(canonicalChoice('mark', `Review and confirm the fixed kit grants for ${name}.`, `${name} Kit`, { type: 'kitReview' }), origin);
}

function canonicalCreationChoicesForOrigin(origin) {
  const key = originKey(origin);
  const name = String(origin?.name || '').trim();
  const source = `${name || 'Creation'} Kit`;
  const choices = [];
  if (/\bmutants?\b/.test(key) && !/chaser/.test(key)) choices.push(canonicalChoice('mutation', 'Choose 2 mutation selections up to tier 2. If selecting a tier 2 mutation, also select/include the lower mutation in that chain.', source, { quantity: 2, type: 'tier<=2', allowedTypes: ['mutation'], preferredTags: ['tier-1', 'tier-2'], minTier: 1, maxTier: 2 }));
  if (/\bchasers?\b/.test(key)) choices.push(canonicalChoice('mutation', 'Choose a full mutation sequence: one tier 1 mutation, one tier 2 mutation, and one tier 3 mutation in the same chain.', source, { quantity: 3, type: 'tier1-3_full_sequence', allowedTypes: ['mutation'], preferredTags: ['tier-1', 'tier-2', 'tier-3'], minTier: 1, maxTier: 3 }));
  if (/augmented humans?/.test(key)) choices.push(canonicalChoice('augmentation', 'Choose 2 first-tier cybernetic implants or augmentations.', source, { quantity: 2, type: 'tier1_or_implant', allowedTypes: ['augmentation'], preferredTags: ['tier-1', 'implant', 'cybernetic'], minTier: 1, maxTier: 1 }));
  if (/\btoilers?\b/.test(key)) choices.push(canonicalChoice('toilerAffinity', 'Choose a starting Toiler affinity for the body-grown shard/gem.', source, { quantity: 1, type: 'toilerAffinity', allowedTypes: ['toilerAffinity'], preferredTags: ['tier-1'] }));
  if (originGainsNaturalWeapon(origin)) {
    const naturalWeaponText = /squamch/.test(key)
      ? 'Choose the Squamch natural weapon form granted by your body.'
      : `Choose the natural weapon form granted by ${name || 'this kit'}.`;
    choices.push(canonicalChoice('weapon', naturalWeaponText, source, { quantity: 1, type: 'natural-weapon', allowedTypes: ['weapon'], requiredTags: ['natural'], preferredTags: ['natural-weapon', 'claws', 'bite', 'tail', 'body-slam', 'horns', 'spines'] }));
  }
  if (/squamch/.test(key)) choices.push(canonicalChoice('feat', 'Choose a feat reflecting Squamch natural talents.', source, { quantity: 1, type: 'any', allowedTypes: ['feat'] }));
  if (/^the degenerates$|the degenerates.*society|society.*the degenerates/.test(key)) choices.push(canonicalChoice('trinket', 'Choose a tech trinket from your Degenerate society kit.', source, { quantity: 1, type: 'tech,trinket,relic', allowedTypes: ['trinket', 'gear'], preferredTags: ['tech', 'trinket', 'relic'] }));
  if (/^the wild ones$|the wild ones.*society|society.*the wild ones/.test(key)) choices.push(canonicalChoice('trinket', 'Choose or describe the trinket/token symbolizing tribal membership.', source, { quantity: 1, type: 'token,trinket', allowedTypes: ['trinket', 'gear'], preferredTags: ['token', 'trinket', 'tribal'] }));
  if (/^the survivalists$|the survivalists.*society|society.*the survivalists/.test(key)) choices.push(canonicalChoice('gear', 'Choose a survival gear item.', source, { quantity: 1, type: 'survival,gear', allowedTypes: ['gear', 'tool', 'consumable'], preferredTags: ['survival'] }));
  if (/negotiators?/.test(key)) choices.push(canonicalChoice('mount', 'Choose the beast of burden granted by the Negotiator kit.', source, { quantity: 1, type: 'beast,burden,mount', allowedTypes: ['mount'], preferredTags: ['beast', 'companion', 'animal'] }));
  if (/starlight delvers?/.test(key)) {
    choices.push(canonicalChoice('mount', 'Choose a companion animal fitting the Delver who trained you.', source, { quantity: 1, type: 'companion,animal,mount', allowedTypes: ['mount'], preferredTags: ['companion', 'animal'] }));
    choices.push(canonicalChoice('gem', 'Choose the small crystal granted by the Starlight Delver kit.', source, { quantity: 1, type: 'small,crystal,gem', allowedTypes: ['gem'], preferredTags: ['small', 'crystal', 'gem'] }));
  }
  if (/symbiants?/.test(key)) choices.push(canonicalChoice('mount', 'Choose the Beast Companion bonded by your Symbiant bands.', source, { quantity: 1, type: 'beast,companion,mount', allowedTypes: ['mount'], preferredTags: ['beast', 'companion', 'animal'] }));
  if (/star wranglers?/.test(key)) choices.push(canonicalChoice('either', 'Choose either a feat or a tier 2 mutation; if choosing the mutation, include/select the lower mutation in that chain.', source, { quantity: 1, type: 'feat_or_mutation_tier2_with_lower', allowedTypes: ['feat', 'mutation'], preferredTags: ['feat', 'tier-1', 'tier-2'], minTier: 1, maxTier: 2 }));
  if (/\bhumans?\b/.test(key) && !/purists|augmented/.test(key)) {
    choices.push(canonicalChoice('language', 'Choose the spoken language of your settlement.', source, { quantity: 1, type: 'settlement_language', allowedTypes: ['language'] }));
    choices.push(canonicalChoice('feat', 'Choose a bonus feat.', source, { quantity: 1, type: 'any', allowedTypes: ['feat'] }));
    choices.push(canonicalChoice('trinket', 'Choose one minor trinket of the old world.', source, { quantity: 1, type: 'minor_old_world_trinket', allowedTypes: ['trinket', 'gear'], preferredTags: ['minor', 'old-world', 'trinket', 'relic'] }));
  }
  if (/\bcommoners?\b/.test(key)) choices.push(canonicalChoice('either', 'Choose one of: a bonus feat, one minor old-world trinket, or a minor arcane relic.', source, { quantity: 1, type: 'feat_or_trinket_or_arcane_relic', allowedTypes: ['feat', 'trinket', 'gear'], preferredTags: ['feat', 'minor', 'old-world', 'arcane', 'relic', 'trinket'] }));
  if (/\bwiseacres?\b/.test(key)) {
    choices.push(canonicalChoice('gem', 'Choose two small gems.', source, { quantity: 2, type: 'small_gem', allowedTypes: ['gem'], preferredTags: ['small', 'gem'] }));
    choices.push(canonicalChoice('trinket', 'Choose a minor arcane relic.', source, { quantity: 1, type: 'minor_arcane_relic', allowedTypes: ['trinket', 'gear'], preferredTags: ['minor', 'arcane', 'relic', 'magic'] }));
    choices.push(canonicalChoice('feat', 'Choose a feat.', source, { quantity: 1, type: 'any', allowedTypes: ['feat'] }));
    choices.push(canonicalChoice('language', 'Choose an additional spoken language.', source, { quantity: 1, type: 'language', allowedTypes: ['language'] }));
  }
  if (/\bhigh born\b/.test(key)) {
    choices.push(canonicalChoice('gem', 'Choose one small gem.', source, { quantity: 1, type: 'small_gem', allowedTypes: ['gem'], preferredTags: ['small', 'gem'] }));
    choices.push(canonicalChoice('trinket', 'Choose a minor arcane relic linked to your family line.', source, { quantity: 1, type: 'minor_arcane_relic', allowedTypes: ['trinket', 'gear'], preferredTags: ['minor', 'arcane', 'relic', 'magic'] }));
  }
  return choices.filter(choice => choice.category && choice.text);
}


function pruneCreationChoicesForOrigin(origin, choices) {
  const key = originKey(origin);
  let list = Array.isArray(choices) ? choices : [];
  const fixedLanguages = new Set((origin?.system?.grants?.languages ?? []).map(v => normalizeLanguageGrantEntry(v).name).filter(Boolean));
  if (fixedLanguages.size || /\bmutants?\b/.test(key)) {
    list = list.filter(choice => {
      const category = String(choice?.category || choice?.type || '').toLowerCase();
      if (category !== 'language' && category !== 'settlement-language' && category !== 'settlement language') return true;
      const text = String(choice?.text || choice?.raw || '').toLowerCase();
      if (/\bmutants?\b/.test(key)) return false;
      return /choose|select|pick|of your choice|additional|settlement/.test(text);
    });
  }
  if (/^the survivalists$|the survivalists.*society|society.*the survivalists/.test(key)) {
    const pick = (predicate, prefer = () => false) => {
      const matches = list.filter(predicate);
      if (!matches.length) return [];
      return [matches.find(prefer) || matches[0]];
    };
    const isCategory = (choice, category) => String(choice?.category || choice?.type || '').toLowerCase().replace(/\s+/g, '') === category;
    const survivalRows = [
      ...pick(c => isCategory(c, 'feat'), c => /survivalist|survival/i.test(String(c?.text || '') + ' ' + String((c?.preferredTags ?? []).join(' ')))),
      ...pick(c => isCategory(c, 'trinket'), c => /small.*(?:tech|magic).*relic|survivalist/i.test(String(c?.text || '') + ' ' + String((c?.preferredTags ?? []).join(' ')))),
      ...pick(c => isCategory(c, 'gear'), c => /survival gear item|survival/i.test(String(c?.text || '') + ' ' + String((c?.preferredTags ?? []).join(' '))))
    ];
    const otherRows = list.filter(c => !['feat', 'trinket', 'gear'].includes(String(c?.category || c?.type || '').toLowerCase().replace(/\s+/g, '')));
    return mergeCreationChoices([...otherRows, ...survivalRows]);
  }
  if (/star wranglers?/.test(key)) {
    const hasSpecific = list.some(c => /choose either a feat or a tier 2 mutation/i.test(String(c?.text || '')));
    if (hasSpecific) return list.filter(c => !/choose one of:\s*feat any;\s*mutation tier2_with_lower/i.test(String(c?.text || '')) && !/1 feat or level 2 mutation/i.test(String(c?.raw || c?.text || '')));
  }
  return list;
}

function genericKitGrantItem(item) {
  const name = normalizeChoiceText(item?.name || item?.text || '');
  const type = String(item?.type || '').toLowerCase();
  if (!name) return false;
  if (/\b(feat|bonus feat|a feat)\b/.test(name)) return true;
  if (/choice|of your choice|any one|any 1/.test(name)) return true;
  if (/\b(beast companion|companion animal|beast of burden|augmented companion animal)\b/.test(name)) return true;
  if (/\b(small gem|small crystal|minor relic|small relic|tech trinket|magical trinket|small magical trinket|minor old world trinket|trinket symbolizing tribal membership|artistic token)\b/.test(name)) return true;
  if (['choice', 'either'].includes(type)) return true;
  return false;
}

function normalizeStructuredGrants(origin, data) {
  const existing = selectStructuredGrants(origin);
  const fallback = fallbackStructuredGrants(origin, data);
  const canonical = canonicalCreationChoicesForOrigin(origin);
  if (!existing || !Object.keys(existing).length) return { ...fallback, limbMax: normalizeLimbMaxMods(fallback.limbMax), choices: pruneCreationChoicesForOrigin(origin, mergeCreationChoices((fallback.choices ?? []).map(c => stampCreationChoiceForOrigin(c, origin)), canonical.map(c => stampCreationChoiceForOrigin(c, origin)))), items: (fallback.items ?? []).filter(item => !genericKitGrantItem(item)) };
  const existingStats = { ...emptyMods(), ...(existing.stats ?? {}) };
  const fallbackStats = { ...emptyMods(), ...(fallback.stats ?? {}) };
  const stats = { ...existingStats };
  for (const key of Object.keys(stats)) if (!Number(stats[key] || 0) && Number(fallbackStats[key] || 0)) stats[key] = Number(fallbackStats[key] || 0);
  const existingCaps = { ...emptyLimits(), ...(existing.attributeCaps ?? {}) };
  const fallbackCaps = { ...emptyLimits(), ...(fallback.attributeCaps ?? {}) };
  const attributeCaps = { ...existingCaps };
  for (const key of Object.keys(attributeCaps)) if (Number(attributeCaps[key] ?? -1) < 0 && Number(fallbackCaps[key] ?? -1) >= 0) attributeCaps[key] = Number(fallbackCaps[key]);
  const existingLocks = { ...emptyLimits(), ...(existing.attributeLocks ?? {}) };
  const fallbackLocks = { ...emptyLimits(), ...(fallback.attributeLocks ?? {}) };
  const attributeLocks = { ...existingLocks };
  for (const key of Object.keys(attributeLocks)) if (Number(attributeLocks[key] ?? -1) < 0 && Number(fallbackLocks[key] ?? -1) >= 0) attributeLocks[key] = Number(fallbackLocks[key]);
  const selectedItems = Array.isArray(existing.items) ? existing.items : fallback.items;
  const limbMax = mergeLimbMaxMods(existing.limbMax ?? existing.limbHealth, existing.resources?.limbMax, existing.resources?.limbHealth, fallback.limbMax);
  return {
    items: (selectedItems ?? []).filter(item => !genericKitGrantItem(item)),
    languages: Array.isArray(existing.languages) ? existing.languages : fallback.languages,
    stats,
    freeStatPoints: Math.max(0, Number(existing.freeStatPoints || fallback.freeStatPoints || 0)),
    attributeCaps,
    attributeLocks,
    choices: pruneCreationChoicesForOrigin(origin, mergeCreationChoices((existing.choices ?? []).map(c => stampCreationChoiceForOrigin(c, origin)), (fallback.choices ?? []).map(c => stampCreationChoiceForOrigin(c, origin)), canonical.map(c => stampCreationChoiceForOrigin(c, origin)))),
    resources: {
      currency: normalizeCurrency(existing.resources?.currency ?? existing.resources ?? fallback.resources.currency),
      rations: Math.max(0, Number(existing.resources?.rations ?? fallback.resources.rations ?? 0)),
      water: Math.max(0, Number(existing.resources?.water ?? fallback.resources.water ?? 0)),
      corruption: Math.max(0, Number(existing.resources?.corruption ?? fallback.resources.corruption ?? 0)),
      dynamicPower: Math.max(0, Number(existing.resources?.dynamicPower ?? existing.resources?.power ?? fallback.resources.dynamicPower ?? 0))
    },
    limbMax,
    conditions: Array.isArray(existing.conditions) ? existing.conditions : [],
    effects: Array.isArray(existing.effects) ? existing.effects : []
  };
}

async function createEmbeddedItemFromGrant(actor, grant) {
  const overrides = {
    quantity: grant.quantity,
    source: grant.source,
    notes: grant.notes || (grant.source ? `Granted by ${grant.source}.` : 'Granted by creation kit.'),
    system: grant.system ?? {},
    structuredGrant: true
  };
  if (grant.uuid) return createEmbeddedItemFromUuid(actor, grant.uuid, overrides);
  const match = await findCompendiumItemForGrant(grant);
  if (match?.uuid) return createEmbeddedItemFromUuid(actor, match.uuid, overrides);
  const base = makePlaceholderItem(grant.name || 'Granted Item', game.crichtonis.data, grant.type || 'gear');
  const itemData = {
    ...base,
    name: grant.name || base.name,
    type: grant.type || base.type || 'gear',
    system: { ...(base.system ?? {}), ...(grant.system ?? {}), quantity: Math.max(1, Number(grant.quantity || base.system?.quantity || 1)), fromKit: true, notes: grant.notes || base.system?.notes || 'Applied from structured Crichtonis grants.' },
    flags: { crichtonis: { ...(base.flags?.crichtonis ?? {}), fromKit: true, structuredGrant: true } }
  };
  const merged = await mergeStackableOwnedItem(actor, itemData, itemData.system?.quantity ?? 1);
  if (merged) {
    if (actor.applyEmbeddedItemPackage) await actor.applyEmbeddedItemPackage(merged);
    return merged;
  }
  const [created] = await actor.createEmbeddedDocuments('Item', [itemData]);
  if (created && actor.applyEmbeddedItemPackage) await actor.applyEmbeddedItemPackage(created);
  if (created && actor.ensureBrokenTradeTalkLanguage) await actor.ensureBrokenTradeTalkLanguage();
  return created;
}


function itemMatchesConsumableKind(item, kind) {
  if (!item) return false;
  const lowerKind = String(kind || '').toLowerCase();
  const values = [
    item.name,
    item.type,
    item.system?.category,
    item.system?.subtype,
    item.system?.selectionGroup,
    item.system?.itemClass,
    ...(item.system?.choiceTags ?? [])
  ].filter(Boolean).map(v => String(v).toLowerCase());
  if (values.includes(lowerKind)) return true;
  if (lowerKind === 'ration') return values.some(v => v.includes('ration') || v.includes('food') || v.includes('meal'));
  if (lowerKind === 'water') return values.some(v => v.includes('water') || v.includes('canteen') || v.includes('waterskin') || v.includes('drink'));
  return false;
}

function itemWeightTotal(item) {
  const qty = Number(item?.system?.quantity || 1);
  const each = Number.parseFloat(String(item?.system?.weight || '').replace(/[^0-9.-]+/g, '')) || 0;
  return qty * each;
}


function toilerTierFromItem(item) {
  const raw = item?.system?.affinity?.currentTier ?? item?.system?.tier ?? 1;
  const n = Number.parseInt(String(raw), 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 3) : 1;
}

function toilerBaseName(item) {
  return String(item?.system?.affinity?.baseName || item?.system?.workbookFields?.Name || item?.name || '')
    .replace(/\s*\((?:Tier\s*)?\d+\)\s*$/i, '')
    .trim();
}

function toilerUsesPerDay(tier) {
  return ({ 1: 3, 2: 2, 3: 1 })[Number(tier)] ?? 1;
}

function toilerFamilyKey(item) {
  const explicit = String(item?.system?.affinity?.familyKey || '').trim();
  if (explicit) return explicit.toLowerCase();
  const stable = String(item?.system?.affinity?.stableAffinityId || item?.flags?.crichtonis?.stableAffinityId || '').trim();
  if (stable) return stable.replace(/\.tier_\d+$/i, '').toLowerCase();
  return toilerBaseName(item).toLowerCase();
}

function gemDataForToilerAffinity(item, existing = {}) {
  const aff = item?.system?.affinity ?? {};
  const tier = toilerTierFromItem(item);
  const granted = Array.isArray(aff.grantedAbilities) && aff.grantedAbilities.length ? aff.grantedAbilities : (Array.isArray(item?.system?.grantedAbilities) ? item.system.grantedAbilities : []);
  return {
    name: aff.linkedGemName || `${toilerBaseName(item)} Toiler Shard`,
    type: 'gem',
    img: item?.img || existing.img || 'assets/icons/defaults/item-generic.svg',
    system: {
      ...(existing.system ?? {}),
      description: `Body-grown Toiler shard linked to ${item?.name || 'a Toiler affinity'}.`,
      category: 'toiler-shard',
      subtype: 'embedded-gem',
      selectionGroup: 'toiler-affinity',
      choiceTags: ['toiler', 'shard', 'embedded-gem', 'affinity', `tier-${tier}`],
      itemClass: 'gem',
      quality: existing.system?.quality || 'unique',
      weight: '0',
      quantity: 1,
      gemType: aff.gemType || existing.system?.gemType || '',
      gemSize: aff.gemSize || existing.system?.gemSize || (tier === 1 ? 'Small' : tier === 2 ? 'Reg' : 'Big'),
      slotSize: Number(aff.powerLevel || tier),
      compatibleSlots: ['Embedded Toiler Shard'],
      grantedAbilities: granted,
      powerLevel: Number(aff.powerLevel || tier),
      corruption: Number(aff.corruption || tier),
      notes: aff.advancementNotes || item?.system?.notes || '',
      sourcePageRef: item?.system?.sourcePageRef || existing.system?.sourcePageRef || ''
    },
    flags: { crichtonis: { ...(existing.flags?.crichtonis ?? {}), toilerShard: true, affinityItemId: item?.id || '', affinityBaseName: toilerBaseName(item), affinityTier: tier } }
  };
}


const PROGRESSION_ITEM_TYPES = new Set(['mutation', 'augmentation', 'psypower', 'toilerAffinity']);
const PROGRESSION_PACK_BY_TYPE = {
  mutation: 'crichtonis-mutations',
  augmentation: 'crichtonis-augmentations',
  psypower: 'crichtonis-psy-powers',
  toilerAffinity: 'crichtonis-toiler-affinities'
};

function csvList(value) {
  if (Array.isArray(value)) return value.map(v => String(v ?? '').trim()).filter(Boolean);
  return String(value ?? '').split(/[;,]/).map(v => v.trim()).filter(v => v && !/^(?:n\/a|na|none|null|false|no)$/i.test(v));
}

function numericTier(value, fallback = 1) {
  const m = String(value ?? '').match(/\d+/);
  const n = m ? Number.parseInt(m[0], 10) : fallback;
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 12) : fallback;
}

function baseProgressionName(item) {
  return String(item?.name || '')
    .replace(/\s*\((?:Tier\s*)?\d+\)\s*$/i, '')
    .replace(/^Tier\s+\d+\s+/i, '')
    .trim();
}

function progressionTierFromItem(item) {
  if (item?.type === 'toilerAffinity') return toilerTierFromItem(item);
  return numericTier(item?.system?.progression?.currentTier ?? item?.system?.tier ?? 1, 1);
}

function progressionMaxTierFromItem(item) {
  if (item?.type === 'toilerAffinity') return Number(item?.system?.affinity?.maxTier || 3);
  const current = progressionTierFromItem(item);
  const max = numericTier(item?.system?.progression?.maxTier ?? current, current);
  return Math.max(current, max);
}

function progressionFamilyKey(item) {
  const wf = item?.system?.workbookFields ?? {};
  const explicit = String(item?.system?.progression?.familyKey || '').trim();
  if (explicit) return explicit.toLowerCase();
  const stable = String(
    wf['Stable Mutation Chain ID']
    || wf['Stable Psy Power ID']
    || wf['Stable Augmentation ID']
    || item?.system?.progression?.stableId
    || item?.flags?.crichtonis?.progressionFamilyKey
    || ''
  ).trim();
  if (stable) return stable.replace(/\.tier_\d+$/i, '').toLowerCase();
  return baseProgressionName(item).toLowerCase();
}

function isProgressionReferenceOnly(item) {
  if (!item) return false;
  if (item.system?.progression?.packageEnabled === false) return true;
  if (item.flags?.crichtonis?.progressionReferenceOnly) return true;
  const role = String(item.system?.workbookFields?.['Record Role'] || '').toLowerCase();
  const tier = String(item.system?.tier || item.system?.workbookFields?.Tier || '').toLowerCase();
  return /reference|template|choice/.test(`${role} ${tier}`) && !/actual/.test(role);
}

function isProgressionCapableItem(item) {
  if (!item || isProgressionReferenceOnly(item)) return false;
  if (PROGRESSION_ITEM_TYPES.has(item.type)) return true;
  return Number(item.system?.progression?.maxTier || 0) > 0 || !!item.system?.linkedAbility?.name;
}

function progressionPackName(item) {
  return item?.system?.progression?.sourcePack || PROGRESSION_PACK_BY_TYPE[item?.type] || '';
}

function linkedAbilityDataForItem(item) {
  const sys = item?.system ?? {};
  const wf = sys.workbookFields ?? {};
  const auto = sys.automation ?? {};
  const ability = sys.linkedAbility ?? {};
  const name = String(ability.name || auto.linkedActionEffectName || wf['Linked Action/Item Name'] || wf['Linked Action/Effect Name'] || '').trim();
  const creates = !!ability.creates || !!auto.createsLinkedItem || /^(?:yes|y|true|1)$/i.test(String(wf['Creates Linked Action/Item'] || wf['Creates Linked Action/Effect'] || '')) || !!name;
  if (!creates || !name || /^(?:n\/a|na|none|null)$/i.test(name)) return null;
  const damage = Number(ability.damage ?? auto.damage ?? wf.Damage ?? 0) || 0;
  const damageType = String(ability.damageType || auto.damageType || wf['Damage Type'] || '').trim();
  const weaponClass = String(ability.weaponClass || wf['Weapon Class if applicable'] || wf['Weapon Class'] || '').trim();
  const rawType = String(ability.type || auto.linkedActionEffectType || wf['Linked Action/Item Type'] || wf['Linked Action/Effect Type'] || '').trim();
  const attackish = /attack|weapon|strike|bite|claw|projectile|grenade|blade|blast|natural/i.test(`${rawType} ${name} ${weaponClass}`) || damage > 0;
  return {
    creates,
    name,
    type: rawType || (attackish ? 'attack_action' : 'active_ability'),
    itemType: ability.itemType || (attackish ? 'weapon' : 'action'),
    id: String(ability.id || auto.linkedActionEffectId || wf['Linked Effect ID'] || wf['Linked Action/Effect ID'] || '').trim(),
    macroSlug: String(ability.macroSlug || auto.macroSlug || wf['Macro / Action Slug'] || '').trim(),
    activationMode: String(ability.activationMode || auto.activationMode || wf['Activation / Resource Cost'] || wf['Activation Mode'] || sys.activation?.actionType || '').trim(),
    resourceCost: String(ability.resourceCost || auto.resourceCost || wf['Activation / Resource Cost'] || '').trim(),
    targetClass: String(ability.targetClass || auto.targetClass || wf['Target Class'] || sys.activation?.target || '').trim(),
    rangeTemplate: String(ability.rangeTemplate || auto.rangeTemplate || wf['Range Template'] || sys.activation?.range || '').trim(),
    damage,
    damageType,
    weaponClass,
    grantedAbilities: csvList(ability.grantedAbilities || sys.grantedAbilities || wf['Granted Abilities']),
    condition: String(ability.condition || auto.conditionName || auto.condition || wf['Condition Name / Status Effects'] || '').trim(),
    output: String(ability.output || auto.output || wf.Output || sys.bonuses || sys.description || '').trim()
  };
}

function makeLinkedProgressionItemData(sourceItem, actor) {
  const ability = linkedAbilityDataForItem(sourceItem);
  if (!ability) return null;
  const tier = progressionTierFromItem(sourceItem);
  const familyKey = progressionFamilyKey(sourceItem);
  const itemType = ability.itemType || 'action';
  const tags = ['progression-package', 'linked-ability', sourceItem.type, `tier-${tier}`, familyKey].filter(Boolean);
  const baseSystem = {
    description: `Linked ability generated from ${sourceItem.name}.`,
    category: 'linked-ability',
    subtype: ability.type,
    selectionGroup: 'progression-package',
    choiceTags: tags,
    itemClass: itemType,
    tier: String(tier),
    quality: sourceItem.system?.quality || 'common',
    weight: '0',
    quantity: 1,
    sourcePageRef: sourceItem.system?.sourcePageRef || '',
    notes: ability.output,
    activation: {
      ...(sourceItem.system?.activation ?? {}),
      actionType: ability.activationMode || sourceItem.system?.activation?.actionType || '',
      cost: ability.resourceCost || sourceItem.system?.activation?.cost || '',
      range: ability.rangeTemplate || sourceItem.system?.activation?.range || '',
      target: ability.targetClass || sourceItem.system?.activation?.target || ''
    },
    automation: {
      ...(sourceItem.system?.automation ?? {}),
      enabled: true,
      output: ability.output || sourceItem.system?.automation?.output || '',
      damage: ability.damage || Number(sourceItem.system?.automation?.damage || 0),
      damageType: ability.damageType || sourceItem.system?.automation?.damageType || '',
      attackType: ability.weaponClass || sourceItem.system?.automation?.attackType || '',
      condition: ability.condition || sourceItem.system?.automation?.condition || '',
      linkedActionEffectId: ability.id,
      linkedActionEffectType: ability.type,
      linkedActionEffectName: ability.name,
      activationMode: ability.activationMode,
      resourceCost: ability.resourceCost,
      targetClass: ability.targetClass,
      rangeTemplate: ability.rangeTemplate,
      macroSlug: ability.macroSlug,
      createsLinkedItem: false
    },
    grantedAbilities: ability.grantedAbilities,
    progression: {
      familyKey,
      stableId: ability.id,
      currentTier: tier,
      maxTier: tier,
      tierLabel: `Tier ${tier}`,
      canAdvance: false,
      advancementMode: 'linked-to-source',
      advancementNotes: `Regenerated from ${sourceItem.name} when its source item advances.`,
      sourcePack: progressionPackName(sourceItem),
      sourceSheet: sourceItem.flags?.crichtonis?.workbookSheet || '',
      grantedAbilities: ability.grantedAbilities,
      linkedItemIds: [],
      linkedActionIds: ability.id ? [ability.id] : [],
      progressionHistory: []
    },
    linkedAbility: ability
  };
  if (itemType === 'weapon') {
    baseSystem.weaponClass = ability.weaponClass || 'natural';
    baseSystem.trained = true;
    baseSystem.equipped = true;
    baseSystem.range = ability.rangeTemplate || sourceItem.system?.activation?.range || '';
    baseSystem.damage = ability.damage || 1;
    baseSystem.damageType = ability.damageType || sourceItem.system?.automation?.damageType || '';
  }
  return {
    name: ability.name,
    type: itemType,
    img: sourceItem.img || 'assets/icons/defaults/item-generic.svg',
    system: baseSystem,
    flags: {
      crichtonis: {
        progressionLinkedItem: true,
        progressionSourceItemId: sourceItem.id || '',
        progressionSourceName: sourceItem.name || '',
        progressionFamilyKey: familyKey,
        progressionTier: tier
      }
    }
  };
}

function sourceProgressionUpdateData(sourceData, existingItem, nextTier, history) {
  const sys = sourceData.system ?? {};
  const oldProgression = existingItem.system?.progression ?? {};
  const mergedProgression = {
    ...(sys.progression ?? {}),
    currentTier: nextTier,
    maxTier: Math.max(Number(sys.progression?.maxTier || 0), Number(oldProgression.maxTier || nextTier), nextTier),
    familyKey: sys.progression?.familyKey || oldProgression.familyKey || progressionFamilyKey(existingItem),
    linkedItemIds: oldProgression.linkedItemIds ?? [],
    progressionHistory: history,
    canAdvance: Math.max(Number(sys.progression?.maxTier || 0), Number(oldProgression.maxTier || nextTier)) > nextTier
  };
  const update = {
    name: sourceData.name,
    img: sourceData.img || existingItem.img,
    'system.description': sys.description || existingItem.system?.description || '',
    'system.category': sys.category ?? existingItem.system?.category,
    'system.subtype': sys.subtype ?? existingItem.system?.subtype,
    'system.selectionGroup': sys.selectionGroup ?? existingItem.system?.selectionGroup,
    'system.choiceTags': sys.choiceTags ?? existingItem.system?.choiceTags,
    'system.itemClass': sys.itemClass || existingItem.type,
    'system.tier': sys.tier ?? nextTier,
    'system.bonuses': sys.bonuses ?? existingItem.system?.bonuses,
    'system.drawbacks': sys.drawbacks ?? existingItem.system?.drawbacks,
    'system.notes': sys.notes ?? existingItem.system?.notes,
    'system.activation': sys.activation ?? existingItem.system?.activation,
    'system.automation': sys.automation ?? existingItem.system?.automation,
    'system.progression': mergedProgression,
    'system.linkedAbility': sys.linkedAbility ?? existingItem.system?.linkedAbility ?? {},
    'system.sheetImpact': sys.sheetImpact ?? existingItem.system?.sheetImpact ?? {},
    'system.grantedAbilities': sys.grantedAbilities ?? existingItem.system?.grantedAbilities ?? [],
    'flags.crichtonis.progressionTier': nextTier,
    'flags.crichtonis.progressionFamilyKey': mergedProgression.familyKey
  };
  if (existingItem.type === 'augmentation') {
    update['system.installed'] = existingItem.system?.installed ?? true;
    update['system.install'] = sys.install ?? existingItem.system?.install ?? {};
  }
  return update;
}

function inferAmmoKindFromWeaponName(name) {
  const n = String(name || '').toLowerCase();
  if (n.includes('bow')) return 'arrows';
  if (n.includes('crossbow') || n.includes('bolt')) return 'bolts';
  if (n.includes('shotgun') || n.includes('shell')) return 'shells';
  if (n.includes('revolver')) return 'revolver rounds';
  if (n.includes('pistol') || n.includes('handgun')) return 'pistol rounds';
  if (n.includes('rifle')) return 'rifle rounds';
  if (n.includes('energy') || n.includes('laser') || n.includes('cell')) return 'energy cells';
  return '';
}

export class CrichtonisActor extends (globalThis.foundry?.documents?.Actor ?? globalThis.Actor) {
  async _preUpdate(changed, options, user) {
    const result = await super._preUpdate(changed, options, user);
    if(result===false)return false;
    const updatingUser = typeof user === 'string' ? game.users?.get(user) : user;
    if (this.type === 'character' && this.system?.creation?.finalized && !canApproveCrichtonisCreationOverride(updatingUser)) {
      stripFinalizedProtectedUpdateData(changed);
      if (compactObjectIsEmpty(changed)) {
        ui.notifications?.warn?.('This Crichtonis sheet is finalized. Ask a GM or Assistant GM to reopen or approve creation/core edits.');
        return false;
      }
    }
    return result;
  }


  async updatePersistentApprovalRequest(matcher = {}, status = 'approved', extra = {}) {
    const requests = Array.isArray(this.getFlag?.('crichtonis', 'persistentApprovalRequests')) ? foundry.utils.deepClone(this.getFlag('crichtonis', 'persistentApprovalRequests')) : [];
    let changed = false;
    const next = requests.map(request => {
      const sameId = matcher.id && request.id === matcher.id;
      const sameType = matcher.type && request.type === matcher.type;
      const sameItem = matcher.itemUuid && request.itemUuid === matcher.itemUuid;
      const sameItemId = matcher.itemId && (request.itemId === matcher.itemId || String(request.itemUuid || '').endsWith(`.${matcher.itemId}`));
      const sameLabel = matcher.label && request.label === matcher.label;
      const matches = sameId || (sameType && (sameItem || sameItemId || sameLabel || (!matcher.itemUuid && !matcher.itemId && !matcher.label)));
      if (!matches || String(request.status || 'pending') !== 'pending') return request;
      changed = true;
      return { ...request, status, resolvedBy: game.user?.id || '', resolvedByName: game.user?.name || '', resolvedAt: new Date().toISOString(), ...extra };
    });
    if (changed) await this.setFlag?.('crichtonis', 'persistentApprovalRequests', next);
    return changed;
  }

  async resolvePersistentApprovalForItem(item, status = 'approved', extra = {}) {
    if (!item) return false;
    return this.updatePersistentApprovalRequest({ itemUuid: item.uuid, itemId: item.id, label: item.name }, status, { itemUuid: item.uuid, itemId: item.id, itemName: item.name, ...extra });
  }

  async _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (options?.crichtonisDerived || game.user?.id!==userId) return;
    const limbChanged = foundry.utils.hasProperty(changed, 'system.limbs');
    const movementChanged = foundry.utils.hasProperty(changed, 'system.attributes.power') || foundry.utils.hasProperty(changed, 'system.movement.speed') || foundry.utils.hasProperty(changed, 'system.resources.currency') || foundry.utils.hasProperty(changed, 'system.resources.tc') || foundry.utils.hasProperty(changed, 'system.travel.activeMountVehicleId');
    const corruptionChanged = foundry.utils.hasProperty(changed, 'system.resources.corruption');
    if (limbChanged) queueMicrotask(() => this.syncAllWounds?.());
    if (movementChanged) queueMicrotask(() => this.syncDerivedMovement?.());
    if (corruptionChanged && !options?.crichtonisCorruptionSync) queueMicrotask(() => CrichtonisCorruptionService.sync(this));
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    const rationTotal = this.getConsumableItems('ration').reduce((n, i) => n + Number(i.system?.quantity || 0), 0);
    const waterTotal = this.getConsumableItems('water').reduce((n, i) => n + Number(i.system?.quantity || 0), 0);
    if (this.system?.resources) {
      const currency = normalizeCurrency(this.system.resources);
      this.system.resources.currency = currency;
      this.system.resources.tc = currency.tc;
      this.system.resources.rations = rationTotal;
      this.system.resources.water = waterTotal;
    }
    CrichtonisMovementService.applyDerivedToSystem(this);
    CrichtonisWoundService.applyDerivedToSystem(this);
    if (this.system) this.system.corruptionState = { ...(this.system.corruptionState ?? {}), ...CrichtonisCorruptionService.evaluate(this) };
  }

  getConsumableItems(kind = '') {
    return this.items.filter(item => Number(item.system?.quantity || 0) > 0 && item.system?.consumable && itemMatchesConsumableKind(item, kind));
  }

  getTrackedInventoryWeight() {
    return this.items.reduce((n, item) => n + itemWeightTotal(item), 0);
  }

  async syncConsumableResources() {
    const rationTotal = this.getConsumableItems('ration').reduce((n, i) => n + Number(i.system?.quantity || 0), 0);
    const waterTotal = this.getConsumableItems('water').reduce((n, i) => n + Number(i.system?.quantity || 0), 0);
    return this.update({ 'system.resources.rations': rationTotal, 'system.resources.water': waterTotal });
  }

  effectiveCreationGrantedStatPoints(options = {}) {
    return effectiveCreationGrantedStatPointsForActor(this, options);
  }

  effectiveCreationSpentGrantedStatPoints(pools = null) {
    return effectiveCreationSpentGrantedStatPointsForActor(this, pools);
  }

  getBuildWarnings({ species = this.system.species, society = this.system.society, background = this.system.background, occupation = this.system.occupation, blockingOnly = false } = {}) {
    const blockers = [];
    const advisories = [];
    const validation = game.crichtonis?.data?.reference?.validation ?? {};
    const speciesSocieties = validation.speciesSocieties ?? {};
    const occupationVariants = validation.occupationVariants ?? {};
    const knownSocieties = new Set((game.crichtonis?.data?.origins?.societies ?? []).map(s => s.name));

    if (this.type === 'character' && !this.system.creation?.finalized) {
      const missing = [];
      if (!species) missing.push('species');
      if (!society) missing.push('society');
      if (!background) missing.push('background');
      if (!occupation) missing.push('occupation');
      if (missing.length) blockers.push(`Select ${missing.join(', ')} before finalizing creation.`);
    }

    const allowedSocieties = (speciesSocieties[species] ?? []).filter(s => knownSocieties.has(s));
    if (species && society && allowedSocieties.length && !allowedSocieties.includes(society)) {
      advisories.push(`${species} is commonly associated with ${allowedSocieties.join(', ')} rather than ${society}; confirm this is an intentional table choice.`);
    }

    const occupationVariant = occupationVariants[occupation] ?? '';
    const suggestedVariant = societyVariantForSelection(society);
    if (occupation && occupationVariant && suggestedVariant && occupationVariant !== 'The Middleway' && occupationVariant !== suggestedVariant) {
      advisories.push(`${occupation} is the ${occupationVariant} version, while ${society} most closely aligns to ${suggestedVariant}; confirm this is intentional.`);
    }

    // Fixed package trait grants are auto-applied to their named traits by
    // syncCreationAttributesAndFreeStats, so only general free stat points remain
    // as a manual blocker here.
    if (Number(this.system.creation?.freeStatPoints || 0) > 0) blockers.push(`This build still has ${this.system.creation.freeStatPoints} unspent free stat point(s).`);
    const unresolvedKitChoices = isCreationKitResolutionTrusted(this)
      ? []
      : choicesExcludingResolvedSources(this, clone(this.system.creation?.pendingChoices ?? [])).filter(isOutstandingCreationChoice);
    if (unresolvedKitChoices.length) blockers.push(`This build still has ${unresolvedKitChoices.length} unresolved non-stat kit choice(s).`);

    const limits = this.system.creation?.attributeCaps ?? {};
    const locks = this.system.creation?.attributeLocks ?? {};
    for (const key of ['mind', 'precision', 'tact', 'power', 'resistance']) {
      const value = Number(this.system.attributes?.[key] || 0);
      if (Number(locks[key] ?? -1) >= 0 && value !== Number(locks[key])) blockers.push(`${key} should currently be locked at ${locks[key]}.`);
      if (Number(limits[key] ?? -1) >= 0 && value > Number(limits[key])) blockers.push(`${key} currently exceeds its cap of ${limits[key]}.`);
    }

    const overrideApproved = isCreationOverrideApprovedForCurrentSelection(this);
    if (this.type === 'character' && !this.system.creation?.finalized && !overrideApproved) {
      const optionalRequests = Array.isArray(this.getFlag?.('crichtonis', 'optionalApprovalRequests')) ? this.getFlag('crichtonis', 'optionalApprovalRequests') : [];
      for (const request of optionalRequests) {
        if (request?.selectionKey === creationOverrideSelectionKeyForActor(this)) blockers.push(`GM/Assistant override required: optional WM-approved selection ${request.label || request.name || 'selected item'} requires approval.`);
      }
      const persistentRequests = Array.isArray(this.getFlag?.('crichtonis', 'persistentApprovalRequests')) ? this.getFlag('crichtonis', 'persistentApprovalRequests') : [];
      for (const request of persistentRequests) {
        if (String(request?.status || 'pending') === 'pending') blockers.push(`GM/Assistant override required: pending ${request.label || request.type || 'approval request'} must be approved or rejected.`);
      }
      const skillTotal = creationSkillPointTotal(this.system.skills ?? []);
      if (skillTotal !== 10) blockers.push(`GM/Assistant override required: starting skills total ${skillTotal}/10; players must spend exactly 10 starting skill points before finalization.`);

      const speciesText = String(species || '').toLowerCase();
      const societyText = String(society || '').toLowerCase();
      const occupationText = String(occupation || '').toLowerCase();
      if (societyText === 'the prime ones') blockers.push('GM/Assistant override required: Prime Ones society is not default player-facing.');
      if (/robot/.test(speciesText) && occupation && !actorHasNamedItem(this, /^Sentience$/i)) blockers.push('GM/Assistant override required: Robots require the Sentience feat before taking an Occupation.');
      if (/insectoid/.test(speciesText) && (background || occupation)) blockers.push('GM/Assistant override required: Insectoids are born to a specific background and their occupation is mission-bound; approve the selected background/occupation combination.');
      if (/squamch/.test(speciesText) && /(mechanic|clockhead|lifter|jack|mech therapist|tamer|stellar scraper|specialist|blender|user)/i.test(occupationText)) blockers.push('GM/Assistant override required: Squamch avoid machine-oriented backgrounds and occupations; approve this exception.');
      if (/human purists?/.test(speciesText)) {
        const forbiddenOccupation = /(psychshow|gnode|spirited|lifter|mantled|cyber shaman|specialist|blender|jack|mech therapist|star wrangler|gene splicer)/i.test(occupationText);
        const hasForbiddenBodyMod = this.items.some(i => ['mutation', 'augmentation'].includes(i.type) || /cybernetic|implant|mutation/i.test(`${i.name} ${(i.system?.choiceTags ?? []).join(' ')}`));
        if (forbiddenOccupation || hasForbiddenBodyMod) blockers.push('GM/Assistant override required: Human Purists shun mutations, cybernetics, and occupations requiring them.');
      }
      if (/augmented humans?/.test(speciesText) && societyText === 'the prime ones') blockers.push('GM/Assistant override required: Augmented Humans cannot normally be members of The Prime Ones.');
      if (/^toilers?$/.test(speciesText)) {
        const toilerAllowedOccupations = /^(gnodes|clockheads|the spirited|lifters|mantled|starlight delver|stellar scraper|star wranglers|mechanic)$/i;
        const toilerAllowedBackgrounds = /^(junker|hunter-gatherer|outpost guard|bio-scavenger|salvage diver|tinkerer|water purifier|grower|exterminator|blacksmith|guide|builder|architect|tracker|rain collector|barrier engineer|watchtower operator|cartographer)$/i;
        if (occupation && !toilerAllowedOccupations.test(String(occupation))) blockers.push('GM/Assistant override required: Toilers are socially limited to lower-status occupations unless the WasteMaster approves an exception.');
        if (background && !toilerAllowedBackgrounds.test(String(background))) blockers.push('GM/Assistant override required: Toilers are socially limited to lower-status backgrounds unless the WasteMaster approves an exception.');
      }
    }

    return Array.from(new Set(blockingOnly ? blockers : [...advisories, ...blockers]));
  }


  canApproveCreationOverride(user = game.user) {
    return canApproveCrichtonisCreationOverride(user);
  }

  creationSkillPointTotal() {
    return creationSkillPointTotal(this.system.skills ?? []);
  }

  suggestCreationSkills() {
    const suggestions = new Map();
    const add = (name, attribute, reason) => {
      if (!name) return;
      const key = String(name).toLowerCase();
      if (!suggestions.has(key)) suggestions.set(key, { name, attribute, reason });
    };
    const species = String(this.system.species || '');
    const background = String(this.system.background || '');
    const occupation = String(this.system.occupation || '');
    const society = String(this.system.society || '');
    if (/tamer|rider|aetheric|symbiant|wrangler/i.test(occupation)) add('Riding / Piloting', 'precision', 'Suggested by mounted, vehicle, or bonded-companion occupation.');
    if (/specialist|blender|warrior|guard|exterminator|gunsmith/i.test(`${occupation} ${background}`)) add('Marksmanship', 'precision', 'Suggested by combat or weapon-focused choices.');
    if (/mechanic|clockhead|junker|tinkerer|gunsmith|barrier engineer/i.test(`${occupation} ${background}`)) add('Machinist', 'mind', 'Suggested by repair, crafting, or machinery choices.');
    if (/liaison|statesmen|negotiator|lawyer|courtier|storyteller|stallman/i.test(`${occupation} ${background}`)) add('Negotiation', 'tact', 'Suggested by diplomatic or social choices.');
    if (/doc|medic|alchemist|shaman|bio|gene/i.test(`${occupation} ${background}`)) add('Medicine', 'mind', 'Suggested by healing, medicine, or biological-science choices.');
    if (/hunter|guide|tracker|survivalist|wild|squamch|insectoid|mutant/i.test(`${occupation} ${background} ${society} ${species}`)) add('Wasteland Survival', 'resistance', 'Suggested by wilderness, mutant, or survival-focused choices.');
    if (/cartographer|scout|delver|scraper|star/i.test(`${occupation} ${background}`)) add('Navigation', 'mind', 'Suggested by exploration and route-finding choices.');
    if (/artist|circ|teach/i.test(background)) add('Musicianship / Performance', 'tact', 'Suggested by artistic or educator background.');
    return Array.from(suggestions.values()).slice(0, 8);
  }

  getConditionalBuildToggles() {
    const flags = this.getFlag?.('crichtonis', 'conditionalToggles') ?? {};
    const rows = [];
    const occupation = String(this.system.occupation || '').toLowerCase();
    const species = String(this.system.species || '').toLowerCase();
    const synapsearms = this.items.filter(i => i.type === 'synapsearm');
    const mountLike = this.items.filter(i => ['mount', 'vehicle'].includes(i.type));
    const push = row => rows.push({ active: !!flags[row.key], ...row });

    if (/specialists?/.test(occupation)) {
      for (const item of synapsearms) push({ key: `specialistSynapsearmFunctional:${item.id}`, label: `Synapsearm functional: ${item.name}`, delta: { precision: 2 }, note: '+2 Precision while bonded Synapsearm is functional.' });
    }
    if (/blender/.test(occupation)) {
      for (const item of synapsearms) {
        const mk = String(item.system?.synapsearm?.mkVersion || '').toUpperCase().trim();
        if (mk === 'MK2') push({ key: `blenderMk2Functional:${item.id}`, label: `MK2 functional: ${item.name}`, delta: { power: 1 }, note: '+1 Power per functional MK2.' });
        else if (mk === 'MK1') push({ key: `blenderMk1Functional:${item.id}`, label: `MK1 functional: ${item.name}`, delta: { tact: -1 }, note: '-1 Tact per functional MK1.' });
        else rows.push({ key: `blenderUnknownSynapsearm:${item.id}`, label: `Unknown Synapsearm version: ${item.name}`, active: true, passive: true, delta: {}, note: 'No Blender stat change applied until system.synapsearm.mkVersion is explicitly MK1 or MK2.' });
      }
    }
    if (/lifters?/.test(occupation)) {
      for (const item of mountLike.filter(i => /loader frame|mechsuit|mech suit/i.test(i.name) || (i.system?.choiceTags ?? []).some(t => /^(mechsuit|lifter-suit|powered-suit|mech)$/i.test(String(t))))) {
        push({ key: `lifterSuitOperational:${item.id}`, label: `Lifter Suit Operational: ${item.name}`, delta: { power: 5 }, note: '+5 Power while the Loader Frame or equivalent mechsuit is equipped and functional.' });
      }
    }
    if (/star\s*wrangler/.test(occupation) && mountLike.length) push({ key: 'starWranglerCompanionConnected', label: 'Connected to Augmented Companion Animal', delta: { precision: 2 }, note: 'Precision +1 base kit, +2 connected companion = +3 while connected.' });
    if (/(aetheric pilots?|tamers?|symbiants?)/.test(occupation) && mountLike.length) push({ key: 'separatedFromMountOrCompanion', label: 'Separated from Mount/Bonded Companion', delta: { tact: -2 }, note: '-2 Tact while separated from the bonded craft, Thunderhorse, or mount.' });
    if (/mechanic/.test(occupation)) rows.push({ key: 'mechanicRuleBadge', label: 'Mechanic: Machine Whisperer / Gem Enhancement', active: true, passive: true, delta: {}, note: 'Rule badge: lower ordinary/tech crafting difficulty by 1 with time/tools; can add Gem capacity, repair damaged Gems, and combine smaller Gems into larger functional rods.' });
    if (/sacred alchemist/.test(occupation)) rows.push({ key: 'sacredAlchemistRuleBadge', label: 'Sacred Alchemist: Chymist', active: true, passive: true, delta: {}, note: 'Rule badge: +1 automatic success to identify medicine/herb components and +1 to craft medicines with proper tools and gathered ingredients.' });
    if (/spellbrand illuminator/.test(occupation)) rows.push({ key: 'spellbrandRuleBadge', label: 'Spellbrand Illuminator: Illumination / Printmaking', active: true, passive: true, delta: {}, note: 'Rule badge: engrave tiny Gem effects into weapons/gear or create single-use spellbrand plates, subject to slots and WasteMaster limits.' });
    if (/squamch/.test(species)) rows.push({ key: 'squamchNonSquamchTactLimit', label: 'Tact with Non-Squamch limited to 5', active: true, passive: true, delta: {}, note: 'Conditional cap/note from the Squamch species entry.' });
    if (/^toilers?$/.test(species)) rows.push({ key: 'toilerNonToilerTactLimit', label: 'Tact with non-Toilers limited to 3', active: true, passive: true, delta: {}, note: 'Conditional cap/note from the Toiler species entry; roll-time warning appears on Tact checks.' });
    if (/chasers?/.test(species)) rows.push({ key: 'chaserNonMutantTactLimit', label: 'Tact with non-mutants limited to 3', active: true, passive: true, delta: {}, note: 'Conditional cap/note from the Chaser species entry; roll-time warning appears on Tact checks.' });
    if (/gnodes?/.test(occupation)) rows.push({ key: 'gnodeNonMutantTactLimit', label: 'Tact treated as 2 with non-mutants', active: true, passive: true, delta: {}, note: 'Conditional roll-time rule from the Gnode occupation entry.' });
    for (const row of rows) {
      const parts = Object.entries(row.delta ?? {}).filter(([, v]) => Number(v || 0)).map(([k, v]) => `${k} ${Number(v) >= 0 ? '+' : ''}${Number(v)}`);
      row.deltaText = parts.join(', ');
    }
    return rows;
  }

  conditionalAttributeMath(attributeKey) {
    const key = String(attributeKey || '').toLowerCase();
    const base = this.system.creation?.finalAttributes ?? this.system.attributes ?? {};
    const rows = this.getConditionalBuildToggles?.().filter(r => r.active && !r.passive && Number(r.delta?.[key] || 0)) ?? [];
    const delta = rows.reduce((n, r) => n + Number(r.delta?.[key] || 0), 0);
    const baseValue = Number(base[key] ?? this.system.attributes?.[key] ?? 3);
    return { base: baseValue, delta, total: Math.max(0, baseValue + delta), notes: rows.map(r => `${r.label}: ${Number(r.delta?.[key] || 0) >= 0 ? '+' : ''}${Number(r.delta?.[key] || 0)}`) };
  }

  async syncConditionalBuildToggles() {
    if (!this.system.creation?.finalized) return emptyMods();
    const rows = this.getConditionalBuildToggles().filter(r => r.active && !r.passive);
    const deltas = emptyMods();
    for (const row of rows) for (const key of Object.keys(deltas)) deltas[key] += Number(row.delta?.[key] || 0);
    const storedBase = this.system.creation?.finalAttributes;
    const currentStoredDeltas = { ...emptyMods(), ...(this.getFlag?.('crichtonis', 'conditionalStatDeltas') ?? {}) };
    const base = storedBase && Object.keys(storedBase).length ? storedBase : Object.fromEntries(Object.keys(emptyMods()).map(key => [key, Number(this.system.attributes?.[key] ?? 3) - Number(currentStoredDeltas[key] || 0)]));
    const update = {};
    for (const key of Object.keys(deltas)) {
      const baseValue = Number(base[key] ?? 3);
      update[`system.attributes.${key}`] = Math.max(0, baseValue + Number(deltas[key] || 0));
    }
    if (!storedBase || !Object.keys(storedBase).length) update['system.creation.finalAttributes'] = base;
    update['flags.crichtonis.conditionalStatDeltas'] = deltas;
    await this.update(update, { crichtonisConditionalToggleSync: true });
    return deltas;
  }

  async setConditionalBuildToggle(key, active) {
    if (!this.system.creation?.finalized) return ui.notifications.warn('Conditional build toggles are visible during creation but can only be changed after the character is finalized.');
    const rows = this.getConditionalBuildToggles();
    if (!rows.some(r => r.key === key && !r.passive)) return ui.notifications.warn('That conditional Crichtonis toggle is not available for this actor.');
    const flags = { ...(this.getFlag?.('crichtonis', 'conditionalToggles') ?? {}) };
    flags[key] = !!active;
    await this.setFlag('crichtonis', 'conditionalToggles', flags);
    await this.syncConditionalBuildToggles();
  }

  async resetToilerAffinityUses(itemId = '') {
    const item = this.items.get(itemId);
    if (!item || item.type !== 'toilerAffinity') return ui.notifications.warn('Select a Toiler affinity to reset.');
    await item.update({ 'system.affinity.usesSpent': 0 });
    ui.notifications.info(`${item.name}: Toiler affinity uses reset.`);
  }

  knownLanguageNames({ includeMirrorFallback = true } = {}) {
    return ownedLanguageNamesForActor(this, { includeMirrorFallback });
  }

  async syncDerivedLanguages() {
    const shouldHaveBrokenTradeTalk = /insectoid/i.test(String(this.system?.species || '')) && actorHasNamedItem(this, /^One of a Kind$/i);
    const broken = this.items.filter(item => item.type === 'language' && normalizeChoiceText(item.name) === 'broken trade talk');
    if (shouldHaveBrokenTradeTalk && !broken.length) await ensureOwnedLanguageItem(this, 'Broken Trade Talk', { fromKit: true, derived: true, source: 'One of a Kind', notes: 'Derived language granted to Insectoids with the One of a Kind feat.' });
    if (!shouldHaveBrokenTradeTalk && broken.length) await this.deleteEmbeddedDocuments('Item', broken.map(item => item.id));
    return this.knownLanguageNames({ includeMirrorFallback: false });
  }

  async ensureBrokenTradeTalkLanguage() {
    const isInsectoid = /insectoid/i.test(String(this.system?.species || ''));
    if (!isInsectoid || !actorHasNamedItem(this, /^One of a Kind$/i)) return false;
    await ensureOwnedLanguageItem(this, 'Broken Trade Talk', { fromKit: true, derived: true, source: 'One of a Kind', notes: 'Derived language granted to Insectoids with the One of a Kind feat.' });
    return true;
  }

  hasDerivedBrokenTradeTalk() {
    return /insectoid/i.test(String(this.system?.species || '')) && actorHasNamedItem(this, /^One of a Kind$/i);
  }

  async splitItemStack(itemId = '', quantity = 1) {
    const item = this.items.get(itemId);
    if (!item) return ui.notifications.warn('Select an item stack to split.');
    const currentQty = Number(item.system?.quantity || 0);
    const splitQty = Math.max(1, Math.floor(Number(quantity || 1)));
    if (!isStackableItemData(item) || currentQty <= 1) return ui.notifications.warn(`${item.name} is not a stack that can be split.`);
    if (splitQty >= currentQty) return ui.notifications.warn('Split quantity must be smaller than the current stack.');
    const data = item.toObject ? item.toObject() : foundry.utils.deepClone(item);
    delete data._id;
    data.system = { ...(data.system ?? {}), quantity: splitQty, notes: data.system?.notes || `Split from ${item.name}.` };
    await item.update({ 'system.quantity': currentQty - splitQty });
    const [created] = await this.createEmbeddedDocuments('Item', [data]);
    ui.notifications.info(`${item.name}: split ${splitQty} into a separate stack.`);
    return created;
  }

  initializeSkillList() {
    const skillRows = game.crichtonis?.data?.reference?.skillsTable ?? [];
    if (this.system.skills?.length) return this.system.skills;
    return skillRows.slice(1).map(row => ({ name: row[0], attribute: 'mind', rank: 0 }));
  }

  clampAttribute(key, value) {
    const lock = Number(this.system.creation?.attributeLocks?.[key] ?? -1);
    if (lock >= 0) return lock;
    const cap = Number(this.system.creation?.attributeCaps?.[key] ?? -1);
    if (cap >= 0) return Math.min(value, cap);
    return value;
  }

  flipCheck(attributeKey, difficulty = 2, skillRank = 0, options = {}) {
    let attr = Number(foundry.utils.getProperty(this.system, `attributes.${attributeKey}`) ?? 0);
    const originalAttr = attr;
    attr = CrichtonisWoundService.effectiveAttribute(this, attributeKey, attr);
    let contextualCap = null;
    const contextText = String(options?.context?.targetType || options?.context?.target || options?.context?.tags || options?.context?.relationship || '');
    const isTact = String(attributeKey || '').toLowerCase() === 'tact';
    const toilerNonToilerTactLimit = isTact && /^toilers?$/i.test(String(this.system?.species || '')) && /non[- ]?toiler|outsider/i.test(contextText);
    const squamchNonSquamchTactLimit = isTact && /squamch/i.test(String(this.system?.species || '')) && /non[- ]?squamch|outsider/i.test(contextText);
    const chaserNonMutantTactLimit = isTact && /chasers?/i.test(String(this.system?.species || '')) && /non[- ]?mutant|outsider/i.test(contextText);
    const gnodeNonMutantTactLimit = isTact && /gnodes?/i.test(String(this.system?.occupation || '')) && /non[- ]?mutant|outsider/i.test(contextText);
    if ((toilerNonToilerTactLimit || chaserNonMutantTactLimit) && attr > 3) { contextualCap = { from: originalAttr, to: 3, reason: toilerNonToilerTactLimit ? 'Toiler Tact with non-Toilers limited to 3' : 'Chaser Tact with non-mutants limited to 3' }; attr = 3; }
    if (squamchNonSquamchTactLimit && attr > 5) { contextualCap = { from: originalAttr, to: 5, reason: 'Squamch Tact with Non-Squamch limited to 5' }; attr = 5; }
    if (gnodeNonMutantTactLimit && attr > 2) { contextualCap = { from: originalAttr, to: 2, reason: 'Gnode Tact treated as 2 with non-mutants' }; attr = 2; }
    const target = requiredSuccesses(difficulty);
    const context = options.context ?? options;
    const forceFlip = !!options.forceFlip || !!context?.forceFlip;
    const modifier = game.crichtonis?.modifiers?.rollBonus?.(this, { ...(context ?? {}), attribute: attributeKey }) ?? { autoSuccesses: 0, notes: [] };
    const modifierAutoSuccesses = Number(modifier.autoSuccesses || 0);
    const totalAutoSuccesses = Number(skillRank || 0) + modifierAutoSuccesses;
    if (!forceFlip && attr > difficulty && !(game.crichtonis?.psychic?.penalty?.(this,context) ?? 0)) {
      return { automatic: true, attribute: attr, originalAttribute: originalAttr, contextualCap, difficulty, target, successes: Math.max(target, attr) + totalAutoSuccesses, skillRank, modifierAutoSuccesses, modifierNotes: modifier.notes ?? [], flips: [], pass: true, forceFlip };
    }
    const exhaustionPenalty = game.crichtonis?.psychic?.penalty?.(this,context) ?? 0;
    const extraCoin=game.user?.isGM&&context?.cometExtraCoin===1?1:0;
    const result = flipCoins(Math.max(0,attr-exhaustionPenalty+extraCoin));
    const totalSuccesses = result.successes + totalAutoSuccesses;
    return { automatic: false, attribute: attr, originalAttribute: originalAttr, contextualCap, difficulty, target, successes: totalSuccesses, skillRank, modifierAutoSuccesses, modifierNotes: modifier.notes ?? [], flips: result.flips, pass: totalSuccesses >= target, forceFlip };
  }

  async rollAttribute(attributeKey, { difficulty = 2, skillRank = 0, label = null, context = {} } = {}) {
    context = { ...(context ?? {}) };
    const isTactRoll = String(attributeKey || '').toLowerCase() === 'tact';
    const contextBlob = String(context.targetType || context.target || context.tags || context.relationship || '');
    const promptRows = [];
    if (isTactRoll && /^toilers?$/i.test(String(this.system?.species || '')) && !/non[- ]?toiler|toiler|outsider/i.test(contextBlob)) promptRows.push({ name: 'nonToiler', text: 'Apply non-Toiler Tact cap (effective Tact max 3)' });
    if (isTactRoll && /squamch/i.test(String(this.system?.species || '')) && !/non[- ]?squamch|squamch|outsider/i.test(contextBlob)) promptRows.push({ name: 'nonSquamch', text: 'Apply Non-Squamch Tact cap (effective Tact max 5)' });
    if (isTactRoll && (/chasers?/i.test(String(this.system?.species || '')) || /gnodes?/i.test(String(this.system?.occupation || ''))) && !/non[- ]?mutant|mutant|outsider/i.test(contextBlob)) promptRows.push({ name: 'nonMutant', text: 'Apply non-mutant Tact limit for this roll/flip' });
    if (promptRows.length && foundry?.applications?.api?.DialogV2?.input) {
      const rows = promptRows.map(row => `<label><input type="checkbox" name="${row.name}" /> ${row.text}</label>`).join('<br/>');
      const result = await CricDialogV2.input({
        window: { title: 'Tact Context' },
        content: `<form class="cric-dialog"><p>Some Crichtonis origins have contextual Tact limits. Check any that apply to this roll/flip.</p>${rows}</form>`,
        ok: { label: 'Roll/Flip' },
        rejectClose: false
      });
      if (result?.nonToiler) context.tags = `${context.tags || ''} non-Toiler`;
      if (result?.nonSquamch) context.tags = `${context.tags || ''} non-Squamch`;
      if (result?.nonMutant) context.tags = `${context.tags || ''} non-mutant`;
    }
    if (game.crichtonis?.psychic?.active(this) && context.psychicExhaustionApplicable === undefined) {
      context.psychicExhaustionApplicable = await confirmCricDialog({title:'Psychic exhaustion',content:'<p>Has the WM confirmed that this check is affected by psychic exhaustion?</p>'});
    }
    const roll = this.flipCheck(attributeKey, difficulty, skillRank, { context });
    const title = label ?? game.i18n.localize(`CRIC.Attribute.${attributeKey}`);
    const conditionalMath = this.conditionalAttributeMath?.(attributeKey) ?? { base: roll.attribute, delta: 0, total: roll.attribute, notes: [] };
    if (!roll.automatic) {
      await showCoinFlips3D(roll.flips, { synchronize: true });
    }
    const tactLimitNote = [];
    if (String(attributeKey || '').toLowerCase() === 'tact') {
      const contextText = String(context.targetType || context.target || context.tags || context.relationship || '');
      if (/^toilers?$/i.test(String(this.system?.species || ''))) tactLimitNote.push('Toiler note: when this Tact roll targets a non-Toiler, effective Tact is limited to 3.');
      if (/squamch/i.test(String(this.system?.species || ''))) tactLimitNote.push('Squamch Tact with Non-Squamch is limited to 5.');
      if (/chasers?/i.test(String(this.system?.species || ''))) tactLimitNote.push('Chaser Tact with non-mutants is limited to 3.');
      if (/gnodes?/i.test(String(this.system?.occupation || ''))) tactLimitNote.push('Gnode Tact is treated as 2 for tasks dealing with non-mutants.');
      if (/non[- ]?mutant|outsider/i.test(contextText) && (/chasers?/i.test(String(this.system?.species || '')) || /gnodes?/i.test(String(this.system?.occupation || '')))) ui.notifications.warn(tactLimitNote[tactLimitNote.length - 1]);
      if (/non[- ]?toiler|outsider/i.test(contextText) && /^toilers?$/i.test(String(this.system?.species || ''))) ui.notifications.warn('Toiler Tact with non-Toilers is limited to 3.');
      if (/non[- ]?squamch|outsider/i.test(contextText) && /squamch/i.test(String(this.system?.species || ''))) ui.notifications.warn('Squamch Tact with Non-Squamch is limited to 5.');
    }
    const modifierNotes = [...(roll.modifierNotes ?? []), ...tactLimitNote].map(note => `<li>${foundry.utils.escapeHTML(note)}</li>`).join('');
    const content = `
      <div class="cric-chat-card">
        <h3>${title}</h3>
        <p>Difficulty: <strong>${difficulty}</strong> | Needed: <strong>${roll.target}</strong></p>
        <p>Coins flipped: <strong>${roll.attribute}</strong></p>
        ${roll.contextualCap ? `<p>Contextual cap: <strong>${roll.contextualCap.from}</strong> → <strong>${roll.contextualCap.to}</strong> (${foundry.utils.escapeHTML(roll.contextualCap.reason)})</p>` : ''}
        <p>Attribute math: <strong>${conditionalMath.base}</strong>${conditionalMath.delta ? ` ${conditionalMath.delta >= 0 ? '+' : '-'} ${Math.abs(conditionalMath.delta)} = <strong>${conditionalMath.total}</strong>` : ''}</p>
        ${conditionalMath.notes?.length ? `<ul>${conditionalMath.notes.map(note => `<li>${foundry.utils.escapeHTML(note)}</li>`).join('')}</ul>` : ''}
        <p>Flips: ${formatFlips(roll.flips)}</p>
        <p>Skill auto-successes: <strong>${skillRank}</strong> | Feature auto-successes: <strong>${roll.modifierAutoSuccesses || 0}</strong></p>
        ${modifierNotes ? `<ul>${modifierNotes}</ul>` : ''}
        <p>Total successes: <strong>${roll.successes}</strong></p>
        <p><strong>${roll.pass ? 'Success' : 'Failure'}</strong>${roll.automatic ? ' (automatic)' : ''}</p>
      </div>`;
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });
  }

  async rollSkill(skillIndex, difficulty = 2) {
    const skill = this.system.skills?.[skillIndex];
    if (!skill) return ui.notifications.warn('That Crichtonis skill entry could not be found.');
    return this.rollAttribute(skill.attribute, { difficulty, skillRank: skill.rank, label: `${skill.name} (${game.i18n.localize(`CRIC.Attribute.${skill.attribute}`)})` });
  }

  async addSkillFromItemData(itemData, { rank = null } = {}) {
    const source = itemData?.toObject ? itemData.toObject() : foundry.utils.deepClone(itemData ?? {});
    const system = source.system ?? {};
    const name = String(source.name || system.name || '').trim();
    if (!name) return ui.notifications.warn('The dropped skill did not include a name.');
    const attribute = ['mind','power','resistance','precision','tact'].includes(String(system.attribute || '').toLowerCase()) ? String(system.attribute).toLowerCase() : inferSkillAttributeFromName(name);
    const nextRank = Math.max(0, Math.min(3, Number(rank ?? system.rank ?? 0) || 0));
    const skills = foundry.utils.deepClone(this.system.skills ?? []);
    const existingIndex = skills.findIndex(s => String(s.name || '').toLowerCase() === name.toLowerCase());
    const row = { name, attribute, rank: nextRank };
    if (existingIndex >= 0) skills[existingIndex] = { ...skills[existingIndex], ...row, rank: Math.max(Number(skills[existingIndex].rank || 0), nextRank) };
    else skills.push(row);
    skills.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    await this.update({ 'system.skills': skills });
    ui.notifications.info(`${this.name}: skill ${name} added/updated.`);
    return row;
  }

  isCreationKitResolutionComplete() {
    return isCreationKitResolutionTrusted(this);
  }

  async initializeNewCharacter() {
    const update = {
      'system.resources.dynamicPower': 0,
      'system.resources.corruption': 0,
      'system.resources.currency': { tc: 0, plumes: 0, nibs: 0 },
      'system.resources.tc': 0,
      'system.resources.rations': 0,
      'system.resources.water': 0,
      'system.languages': [],
      'system.creation.finalized': false,
      'system.creation.freeStatPoints': 0,
      'system.creation.earnedFreeStatPoints': 0,
      'system.creation.spentStatPoints': emptyMods(),
      'system.creation.grantedStatPoints': emptyMods(),
      'system.creation.spentGrantedStatPoints': emptyMods(),
      'system.creation.packageStatMods': emptyMods(),
      'system.creation.finalAttributes': { mind: 3, precision: 3, tact: 3, power: 3, resistance: 3 },
      'system.creation.pendingChoices': [],
      'system.creation.resolvedKitSources': [],
      'system.creation.resolvedKitChoiceKeys': [],
      'system.creation.attributeCaps': emptyLimits(),
      'system.creation.attributeLocks': emptyLimits(),
      'system.creation.kitResolutionComplete': false,
      'system.creation.kitResolutionSelectionKey': '',
      'flags.crichtonis.creationKitResolutionComplete': null,
      'system.skills': this.initializeSkillList()
    };
    for (const key of ['mind', 'precision', 'tact', 'power', 'resistance']) update[`system.attributes.${key}`] = 3;
    await this.update(update);
    ui.notifications.info(`${this.name}: core Crichtonis skill list and baseline attributes initialized.`);
  }


  async ensureCreationChoiceCoverage({ species = this.system.species, society = this.system.society, background = this.system.background, occupation = this.system.occupation } = {}) {
    const sources = game.crichtonis?.data?.origins;
    if (!sources) return [];
    const selectedKey = creationSelectionKeyForParts({ species, society, background, occupation });
    const completedKey = String(this.system.creation?.kitResolutionSelectionKey || '').trim();
    const appliedKey = creationAppliedSelectionKeyForActor(this);
    const resolutionComplete = isCreationKitResolutionTrusted(this);
    const current = choicesExcludingResolvedSources(this, clone(this.system.creation?.pendingChoices ?? []));
    if (resolutionComplete) {
      const update = {};
      if (!sameCreationChoiceKeySet(current, this.system.creation?.pendingChoices ?? [])) update['system.creation.pendingChoices'] = current;
      if (completedKey !== selectedKey && appliedKey === selectedKey) update['system.creation.kitResolutionSelectionKey'] = selectedKey;
      if (Object.keys(update).length) {
        await this.update(update);
        console.debug(`${this.name}: Crichtonis creation choice coverage preserved after completed kit resolution`, current.map(choice => ({ sourceKey: choiceSourceKey(choice), choiceKey: creationChoiceKey(choice), category: choice.category, text: choice.text })));
      }
      return current;
    }
    const chosen = [
      tagCreationOrigin(sources.species.find(o => o.name === species), 'species'),
      tagCreationOrigin(sources.societies.find(o => o.name === society), 'society'),
      tagCreationOrigin(sources.backgrounds.find(o => o.name === background), 'background'),
      tagCreationOrigin(sources.occupations.find(o => o.name === occupation), 'occupation')
    ].filter(Boolean);
    const guaranteed = [];
    for (const origin of chosen) {
      const reviewChoice = creationKitReviewChoiceForOrigin(origin);
      if (reviewChoice) guaranteed.push(...choicesExcludingResolvedSources(this, [stampCreationChoiceForOrigin(reviewChoice, origin)]));
      guaranteed.push(...choicesExcludingResolvedSources(this, canonicalCreationChoicesForOrigin(origin).map(choice => stampCreationChoiceForOrigin(choice, origin))));
    }
    const merged = choicesExcludingResolvedSources(this, mergeCreationChoices(current, guaranteed));
    if (!sameCreationChoiceKeySet(merged, current)) {
      await this.update({ 'system.creation.pendingChoices': merged });
      console.debug(`${this.name}: Crichtonis creation choice coverage reconciled`, merged.map(choice => ({ sourceKey: choiceSourceKey(choice), choiceKey: creationChoiceKey(choice), category: choice.category, text: choice.text })));
    }
    return merged;
  }

  async applyCreationSelections({ species, society, background, occupation, reset = true, notify = true } = {}) {
    const sources = game.crichtonis?.data?.origins;
    const data = game.crichtonis?.data;
    if (!sources || !data) return ui.notifications.error('Crichtonis creation data has not loaded yet.');

    const chosen = [
      tagCreationOrigin(sources.species.find(o => o.name === species), 'species'),
      tagCreationOrigin(sources.societies.find(o => o.name === society), 'society'),
      tagCreationOrigin(sources.backgrounds.find(o => o.name === background), 'background'),
      tagCreationOrigin(sources.occupations.find(o => o.name === occupation), 'occupation')
    ].filter(Boolean);

    const update = {
      'system.species': species || '',
      'system.society': society || '',
      'system.background': background || '',
      'system.occupation': occupation || ''
    };

    if (reset) {
      for (const key of ['mind', 'precision', 'tact', 'power', 'resistance']) update[`system.attributes.${key}`] = 3;
      update['system.resources.currency'] = { tc: 0, plumes: 0, nibs: 0 };
      update['system.resources.tc'] = 0;
      update['system.resources.rations'] = 0;
      update['system.resources.water'] = 0;
      update['system.resources.dynamicPower'] = 0;
      update['system.languages'] = [];
      update['system.creation.finalized'] = false;
      update['system.creation.freeStatPoints'] = 0;
      update['system.creation.earnedFreeStatPoints'] = 0;
      update['system.creation.spentStatPoints'] = emptyMods();
      update['system.creation.grantedStatPoints'] = emptyMods();
      update['system.creation.spentGrantedStatPoints'] = emptyMods();
      update['system.creation.packageStatMods'] = emptyMods();
      update['system.creation.finalAttributes'] = { mind: 3, precision: 3, tact: 3, power: 3, resistance: 3 };
      update['system.creation.pendingChoices'] = [];
      update['system.creation.resolvedKitSources'] = [];
      update['system.creation.resolvedKitChoiceKeys'] = [];
      update['system.creation.appliedKitGrantSummary'] = [];
      update['system.creation.resolvedKitChoiceSummary'] = [];
      update['system.creation.kitResolutionComplete'] = false;
      update['system.creation.kitResolutionSelectionKey'] = creationSelectionKeyForParts({ species, society, background, occupation });
      update['flags.crichtonis.stagedKitChoices'] = [];
      update['flags.crichtonis.creationKitResolutionComplete'] = null;
      update['system.creation.attributeCaps'] = emptyLimits();
      update['system.creation.attributeLocks'] = emptyLimits();
      update['system.skills'] = this.initializeSkillList();
      Object.assign(update, limbUpdateForCreationMods(this.system.limbs, emptyLimbMaxMods(), { resetBase: true }));
      await this.clearKitItems();
    }

    const statMods = emptyMods();
    const attributeCaps = reset ? emptyLimits() : clone(this.system.creation?.attributeCaps ?? emptyLimits());
    const attributeLocks = reset ? emptyLimits() : clone(this.system.creation?.attributeLocks ?? emptyLimits());
    let freeStatPoints = reset ? 0 : Number(this.system.creation?.freeStatPoints || 0);
    let currency = reset ? { tc: 0, plumes: 0, nibs: 0 } : normalizeCurrency(this.system.resources ?? {});
    let rations = reset ? 0 : Number(this.system.resources?.rations || 0);
    let water = reset ? 0 : Number(this.system.resources?.water || 0);
    let corruption = reset ? 0 : Number(this.system.resources?.corruption || 0);
    let dynamicPower = reset ? 0 : Number(this.system.resources?.dynamicPower ?? this.system.resources?.power ?? 0);
    const limbMaxMods = emptyLimbMaxMods();
    const grantItems = [];
    const pendingChoices = reset ? [] : clone(this.system.creation?.pendingChoices ?? []);
    const languages = new Set(reset ? [] : (this.system.languages ?? []));
    const appliedKitGrantSummary = creationAppliedKitSummaryRows(chosen, data);

    for (const origin of chosen) {
      const reviewChoice = creationKitReviewChoiceForOrigin(origin);
      if (reviewChoice) pendingChoices.push(...choicesExcludingResolvedSources(this, [stampCreationChoiceForOrigin(reviewChoice, origin)]));
      const grants = normalizeStructuredGrants(origin, data);
      for (const [key, value] of Object.entries(grants.stats ?? {})) statMods[key] += Number(value || 0);
      for (const lang of grants.languages ?? []) { const entry = normalizeLanguageGrantEntry(lang); if (entry.name) languages.add(entry.name); }
      pendingChoices.push(...choicesExcludingResolvedSources(this, (grants.choices ?? []).map(c => stampCreationChoiceForOrigin({ ...c, source: c.source || `${origin.name} Kit` }, origin))));
      grantItems.push(...(grants.items ?? []).map(i => ({ ...i, source: i.source || origin.name })));
      currency = mergeCurrency(currency, grants.resources?.currency ?? {});
      rations += Number(grants.resources?.rations || 0);
      water += Number(grants.resources?.water || 0);
      corruption += Number(grants.resources?.corruption || 0);
      dynamicPower += Number(grants.resources?.dynamicPower ?? grants.resources?.power ?? 0);
      for (const [limbKey, value] of Object.entries(normalizeLimbMaxMods(grants.limbMax ?? grants.limbHealth ?? {}))) limbMaxMods[limbKey] += Number(value || 0);
      freeStatPoints += Number(grants.freeStatPoints || 0);
      for (const key of Object.keys(attributeCaps)) {
        if (Number(grants.attributeCaps?.[key] ?? -1) >= 0) attributeCaps[key] = Number(grants.attributeCaps[key]);
        if (Number(grants.attributeLocks?.[key] ?? -1) >= 0) attributeLocks[key] = Number(grants.attributeLocks[key]);
      }
      for (const condition of grants.conditions ?? []) if (condition) pendingChoices.push({ category: 'mark', text: `Apply condition: ${condition}`, source: origin.name });
    }

    const guaranteedChoices = [];
    for (const origin of chosen) {
      const reviewChoice = creationKitReviewChoiceForOrigin(origin);
      if (reviewChoice) guaranteedChoices.push(...choicesExcludingResolvedSources(this, [stampCreationChoiceForOrigin(reviewChoice, origin)]));
      guaranteedChoices.push(...choicesExcludingResolvedSources(this, canonicalCreationChoicesForOrigin(origin).map(choice => stampCreationChoiceForOrigin(choice, origin))));
    }
    const beforeGuarantee = pendingChoices.length;
    pendingChoices.splice(0, pendingChoices.length, ...mergeCreationChoices(pendingChoices, guaranteedChoices));
    if (guaranteedChoices.length && pendingChoices.length > beforeGuarantee) console.debug(`${this.name}: guaranteed Crichtonis creation choices added`, guaranteedChoices);

    if (/^toilers?$/i.test(String(species || '')) && !pendingChoices.some(c => String(c.category || '').toLowerCase() === 'toileraffinity')) {
      const toilerChoice = {
        category: 'toilerAffinity',
        text: 'Choose one tier-1 base Toiler affinity. Offensive and defensive uses are derived actions on the Affinity; higher tiers are advancement-only.',
        quantity: 1,
        source: 'Toilers Kit',
        kitSourceId: 'species:toilers',
        kitSourceKey: 'species:toilers',
        sourceKey: 'species:toilers',
        type: 'toilerAffinity',
        allowedTypes: ['toilerAffinity'],
        requiredTags: ['tier-1', 'base-affinity'],
        preferredTags: ['toiler', 'affinity', 'creation'],
        excludedTags: ['advancement-only', 'toiler-affinity-variant', 'wm-curated-affinity']
      };
      toilerChoice.choiceKey = creationChoiceKey(toilerChoice);
      pendingChoices.push(toilerChoice);
    }

    update['system.creation.packageStatMods'] = normalizeGrantStats(statMods);
    update['system.creation.grantedStatPoints'] = positiveCreationStatPools(statMods);
    update['system.creation.spentGrantedStatPoints'] = reset ? emptyMods() : normalizeSpentGrantedStatPoints(this.system.creation?.spentGrantedStatPoints ?? {}, positiveCreationStatPools(statMods));

    for (const [key, value] of Object.entries(statMods)) {
      let next = 3 + Number(value || 0);
      if (Number(attributeLocks[key] ?? -1) >= 0) next = Number(attributeLocks[key]);
      if (Number(attributeCaps[key] ?? -1) >= 0) next = Math.min(next, Number(attributeCaps[key]));
      update[`system.attributes.${key}`] = next;
    }

    update['system.resources.currency'] = currency;
    update['system.resources.tc'] = currency.tc;
    update['system.resources.rations'] = rations;
    update['system.resources.water'] = water;
    update['system.resources.dynamicPower'] = dynamicPower;
    update['system.resources.corruption'] = corruption;
    update['system.languages'] = Array.from(languages).sort();
    update['system.creation.freeStatPoints'] = freeStatPoints;
    update['system.creation.pendingChoices'] = pendingChoices;
    update['system.creation.appliedKitGrantSummary'] = appliedKitGrantSummary;
    if (reset) update['system.creation.resolvedKitChoiceSummary'] = [];
    update['system.creation.attributeCaps'] = attributeCaps;
    update['system.creation.attributeLocks'] = attributeLocks;
    Object.assign(update, limbUpdateForCreationMods(this.system.limbs, limbMaxMods, { resetBase: reset, healDelta: true }));

    await this.update(update);
    await this.syncCreationAttributesAndFreeStats({ includeItems: false, resetSpent: reset });

    const existingKeys = new Set(this.items.map(i => `${i.type}:${i.name}`));
    for (const grant of grantItems) {
      const key = `${grant.type || 'gear'}:${grant.name || ''}`;
      if (grant.name && existingKeys.has(key) && !isStackableGrantDescriptor(grant)) continue;
      const created = await createEmbeddedItemFromGrant(this, grant);
      if (created) existingKeys.add(`${created.type}:${created.name}`);
    }
    for (const origin of chosen) {
      const grants = normalizeStructuredGrants(origin, data);
      for (const lang of grants.languages ?? []) {
        const entry = normalizeLanguageGrantEntry(lang);
        if (entry.name) await ensureOwnedLanguageItem(this, entry, { fromKit: true, source: `${origin.name} Kit`, grantMode: entry.grantMode, notes: entry.notes || 'Granted by selected Crichtonis origin kit.' });
      }
    }
    await this.ensureBrokenTradeTalkLanguage?.();

    await this.syncCreationAttributesAndFreeStats({ includeItems: true, resetSpent: false });
    await this.refreshGemSockets?.();
    await this.syncDerivedMovement?.();
    await this.ensureBrokenTradeTalkLanguage?.();
    await this.setFlag?.('crichtonis', 'creationAppliedSelections', {
      species: species || '',
      society: society || '',
      background: background || '',
      occupation: occupation || ''
    });
    if (notify) {
      const warnings = this.getBuildWarnings({ species, society, background, occupation });
      if (warnings.length) ui.notifications.warn(warnings.join(' | '));
      else ui.notifications.info(`${this.name}: Crichtonis structured creation packages applied.`);
    }
  }

  async syncCreationAttributesAndFreeStats({ includeItems = true, resetSpent = false } = {}) {
    const totals = sumCreationPackageTotals(this, { includeItems });
    const storedPackageStats = normalizeGrantStats(this.system.creation?.packageStatMods ?? {});
    const packageStats = hasAnyNumberObjectValue(totals.stats) ? totals.stats : storedPackageStats;
    const earnedFreeStatPoints = Math.max(0, Number(totals.freeStatPoints || 0) + Number(totals.itemFreeStatPoints || 0));
    const rawGrantedStatPoints = positiveCreationStatPools(packageStats);
    const negativeStats = negativeCreationStatMods(packageStats);
    const grantedStatPoints = emptyMods();
    for (const key of Object.keys(grantedStatPoints)) {
      const baseWithoutPackageGrant = 3 + Number(negativeStats[key] || 0) + Number(totals.itemStats?.[key] || 0);
      const lock = Number(totals.attributeLocks?.[key] ?? -1);
      const cap = Number(totals.attributeCaps?.[key] ?? -1);
      let allowed = Number(rawGrantedStatPoints[key] || 0);
      if (lock >= 0) allowed = Math.max(0, Math.min(allowed, lock - baseWithoutPackageGrant));
      else if (cap >= 0) allowed = Math.max(0, Math.min(allowed, cap - baseWithoutPackageGrant));
      grantedStatPoints[key] = Math.max(0, allowed);
    }
    // Package stat grants are fixed to their named traits. Treat them as automatically
    // applied instead of leaving an unspendable manual pool on the wizard Stats step.
    let spentGranted = { ...grantedStatPoints };
    let spent = resetSpent ? emptyMods() : normalizeSpentStatPoints(this.system.creation?.spentStatPoints ?? {}, earnedFreeStatPoints);
    if (!resetSpent && !totalSpentStatPoints(spent) && earnedFreeStatPoints > Number(this.system.creation?.freeStatPoints || 0)) {
      spent = inferSpentStatPointsFromCurrentActor(this, totals, earnedFreeStatPoints);
    }
    const spentTotal = totalSpentStatPoints(spent);
    const update = {};
    const finalAttributes = emptyMods();
    for (const key of Object.keys(emptyMods())) {
      let next = 3 + Number(negativeStats[key] || 0) + Number(totals.itemStats?.[key] || 0) + Number(spentGranted[key] || 0) + Number(spent[key] || 0);
      if (Number(totals.attributeLocks?.[key] ?? -1) >= 0) next = Number(totals.attributeLocks[key]);
      if (Number(totals.attributeCaps?.[key] ?? -1) >= 0) next = Math.min(next, Number(totals.attributeCaps[key]));
      finalAttributes[key] = next;
      if (Number(this.system.attributes?.[key] || 0) !== next) update[`system.attributes.${key}`] = next;
    }
    const freeRemaining = Math.max(0, earnedFreeStatPoints - spentTotal);
    if (Number(this.system.creation?.freeStatPoints || 0) !== freeRemaining) update['system.creation.freeStatPoints'] = freeRemaining;
    if (Number(this.system.creation?.earnedFreeStatPoints || 0) !== earnedFreeStatPoints) update['system.creation.earnedFreeStatPoints'] = earnedFreeStatPoints;
    if (!sameNumberObject(this.system.creation?.spentStatPoints ?? {}, spent)) update['system.creation.spentStatPoints'] = spent;
    if (!sameNumberObject(this.system.creation?.grantedStatPoints ?? {}, grantedStatPoints)) update['system.creation.grantedStatPoints'] = grantedStatPoints;
    if (!sameNumberObject(this.system.creation?.spentGrantedStatPoints ?? {}, spentGranted)) update['system.creation.spentGrantedStatPoints'] = spentGranted;
    if (!sameNumberObject(this.system.creation?.finalAttributes ?? {}, finalAttributes)) update['system.creation.finalAttributes'] = finalAttributes;
    if (!sameNumberObject(this.system.creation?.attributeCaps ?? {}, totals.attributeCaps)) update['system.creation.attributeCaps'] = totals.attributeCaps;
    if (!sameNumberObject(this.system.creation?.attributeLocks ?? {}, totals.attributeLocks)) update['system.creation.attributeLocks'] = totals.attributeLocks;
    if (Object.keys(update).length) await this.update(update);
    return { earnedFreeStatPoints, spentStatPoints: spent, freeStatPoints: freeRemaining, grantedStatPoints, spentGrantedStatPoints: spentGranted, grantedStatPointsRemaining: remainingGrantedStatPoints(grantedStatPoints, spentGranted), attributes: finalAttributes, stats: packageStats, itemStats: totals.itemStats };
  }


  getProgressionItems() {
    return this.items.filter(i => isProgressionCapableItem(i));
  }

  async syncDerivedCreationItemEffects(item) {
    if (!item) return { dynamicPower: 0, corruption: 0, stats: emptyMods(), freeStatPoints: 0, limbMax: emptyLimbMaxMods() };
    const desired = itemCreationDerivedEffects(item);
    const previous = item.flags?.crichtonis?.creationDerivedEffects ?? {};
    const previousDynamicPower = Number(previous.dynamicPower ?? previous.power ?? 0);
    const deltaDynamicPower = Number(desired.dynamicPower || 0) - previousDynamicPower;
    const deltaCorruption = Number(desired.corruption || 0) - Number(previous.corruption || 0);
    const previousStats = { ...emptyMods(), ...(previous.stats ?? {}) };
    const desiredStats = { ...emptyMods(), ...(desired.stats ?? {}) };
    const previousLimbMax = { ...emptyLimbMaxMods(), ...(previous.limbMax ?? {}) };
    const desiredLimbMax = { ...emptyLimbMaxMods(), ...(desired.limbMax ?? {}) };
    const deltaFreeStatPoints = Number(desired.freeStatPoints || 0) - Number(previous.freeStatPoints || 0);

    const update = {};
    if (deltaDynamicPower) update['system.resources.dynamicPower'] = Math.max(0, Number(this.system.resources?.dynamicPower ?? this.system.resources?.power ?? 0) + deltaDynamicPower);
    if (deltaCorruption) update['system.resources.corruption'] = Math.max(0, Number(this.system.resources?.corruption || 0) + deltaCorruption);
    if (deltaFreeStatPoints) update['system.creation.freeStatPoints'] = Math.max(0, Number(this.system.creation?.freeStatPoints || 0) + deltaFreeStatPoints);

    for (const key of Object.keys(desiredStats)) {
      const delta = Number(desiredStats[key] || 0) - Number(previousStats[key] || 0);
      if (!delta) continue;
      update[`system.attributes.${key}`] = Math.max(0, Number(this.system.attributes?.[key] || 0) + delta);
    }

    for (const limbKey of Object.keys(desiredLimbMax)) {
      const delta = Number(desiredLimbMax[limbKey] || 0) - Number(previousLimbMax[limbKey] || 0);
      if (!delta) continue;
      const limb = this.system.limbs?.[limbKey] ?? {};
      const defaultMax = CREATION_LIMB_DEFAULTS[limbKey] ?? 0;
      const currentMax = Number(limb.max || defaultMax);
      const currentHp = Number(limb.hp || currentMax);
      const nextMax = Math.max(defaultMax, currentMax + delta);
      const nextHp = delta > 0 ? currentHp + delta : Math.min(currentHp, nextMax);
      update[`system.limbs.${limbKey}.max`] = nextMax;
      update[`system.limbs.${limbKey}.hp`] = Math.max(0, nextHp);
      update[`system.limbs.${limbKey}.wounded`] = Math.max(0, nextHp) * 2 < nextMax;
    }

    if (Object.keys(update).length) await this.update(update);
    if (hasAnyCreationDerivedEffect(desired) || hasAnyCreationDerivedEffect(previous)) {
      await item.update({ 'flags.crichtonis.creationDerivedEffects': desired });
    }
    return desired;
  }

  async applyEmbeddedItemPackage(item, options = {}) {
    if (!item) return null;
    let result = null;
    if (item.type === 'kit') result = await this.applyKitItemPackage(item, options);
    else if (item.type === 'toilerAffinity') result = await this.applyToilerAffinityPackage?.(item, options);
    else if (isProgressionCapableItem(item)) result = await this.applyProgressionItemPackage(item, options);
    await this.syncDerivedCreationItemEffects?.(item);
    return result;
  }

  async applyKitItemPackage(item, options = {}) {
    if (!item || item.type !== 'kit') return null;
    if (item.flags?.crichtonis?.appliedKitBundle && !options.force) return { kit: item, created: [], choices: [] };
    const grants = item.system?.grants ?? {};
    const created = [];
    for (const grant of grants.items ?? []) {
      const embedded = await createEmbeddedItemFromGrant(this, grant);
      if (embedded) created.push(embedded);
    }
    const update = {};
    if ((grants.languages ?? []).length) {
      const languages = new Set(this.system.languages ?? []);
      for (const lang of grants.languages ?? []) { const entry = normalizeLanguageGrantEntry(lang); if (entry.name) languages.add(entry.name); }
      update['system.languages'] = Array.from(languages).sort();
      for (const lang of grants.languages ?? []) { const entry = normalizeLanguageGrantEntry(lang); if (entry.name) await ensureOwnedLanguageItem(this, entry, { fromKit: true, source: `${item.name} Kit`, grantMode: entry.grantMode, notes: entry.notes || `Granted by ${item.name} Kit.` }); }
    }
    const currentChoices = clone(this.system.creation?.pendingChoices ?? []);
    const kitChoiceSourceKey = `item-kit:${normalizeChoiceKeyPart(item.name || item.id || 'kit')}`;
    const kitChoices = (grants.choices ?? []).map(choice => {
      const stamped = {
        ...choice,
        source: choice.source || `${item.name} Kit`,
        sourceKey: choice.sourceKey || kitChoiceSourceKey,
        kitSourceId: choice.kitSourceId || kitChoiceSourceKey,
        kitSourceKey: choice.kitSourceKey || kitChoiceSourceKey
      };
      stamped.choiceKey = creationChoiceKey(stamped);
      return stamped;
    });
    const nextChoices = mergeCreationChoices(currentChoices, kitChoices);
    if (nextChoices.length !== currentChoices.length) update['system.creation.pendingChoices'] = nextChoices;

    const currentAttributes = this.system.attributes ?? {};
    const statMods = { ...emptyMods(), ...(grants.stats ?? {}) };
    for (const [key, value] of Object.entries(statMods)) {
      const delta = Number(value || 0);
      if (!delta) continue;
      update[`system.attributes.${key}`] = Math.max(0, Number(currentAttributes[key] || 0) + delta);
    }
    if (Number(grants.freeStatPoints || 0)) {
      update['system.creation.freeStatPoints'] = Math.max(0, Number(this.system.creation?.freeStatPoints || 0) + Number(grants.freeStatPoints || 0));
    }
    const caps = grants.attributeCaps ?? {};
    const locks = grants.attributeLocks ?? {};
    const currentCaps = this.system.creation?.attributeCaps ?? emptyLimits();
    const currentLocks = this.system.creation?.attributeLocks ?? emptyLimits();
    const nextCaps = { ...currentCaps };
    const nextLocks = { ...currentLocks };
    let limitsChanged = false;
    for (const key of Object.keys(emptyLimits())) {
      if (Number(caps[key] ?? -1) >= 0) { nextCaps[key] = Number(caps[key]); limitsChanged = true; }
      if (Number(locks[key] ?? -1) >= 0) { nextLocks[key] = Number(locks[key]); limitsChanged = true; update[`system.attributes.${key}`] = Number(locks[key]); }
    }
    if (limitsChanged) {
      update['system.creation.attributeCaps'] = nextCaps;
      update['system.creation.attributeLocks'] = nextLocks;
    }

    const resources = grants.resources ?? {};
    const currency = normalizeCurrency(resources.currency ?? {});
    const dynamicPower = Number(resources.dynamicPower ?? resources.power ?? 0);
    const hasResources = Number(currency.tc || 0) || Number(currency.plumes || 0) || Number(currency.nibs || 0) || Number(resources.rations || 0) || Number(resources.water || 0) || Number(resources.corruption || 0) || dynamicPower;
    if (hasResources) {
      const current = this.system.resources ?? {};
      update['system.resources.currency'] = mergeCurrency(current.currency ?? {}, currency);
      update['system.resources.rations'] = Math.max(0, Number(current.rations || 0) + Number(resources.rations || 0));
      update['system.resources.water'] = Math.max(0, Number(current.water || 0) + Number(resources.water || 0));
      update['system.resources.corruption'] = Math.max(0, Number(current.corruption || 0) + Number(resources.corruption || 0));
      update['system.resources.dynamicPower'] = Math.max(0, Number(current.dynamicPower ?? current.power ?? 0) + dynamicPower);
    }
    const limbMax = normalizeLimbMaxMods(grants.limbMax ?? grants.limbHealth ?? resources.limbMax ?? resources.limbHealth ?? {});
    if (Object.values(limbMax).some(value => Number(value || 0))) Object.assign(update, limbUpdateForCreationMods(this.system.limbs, limbMax, { resetBase: false, healDelta: true }));
    if (Object.keys(update).length) await this.update(update);
    await item.update({ 'flags.crichtonis.appliedKitBundle': true });
    await this.refreshGemSockets?.();
    await this.syncDerivedMovement?.();
    return { kit: item, created, choices: grants.choices ?? [] };
  }

  async applyProgressionItemPackage(item, { createLinked = true } = {}) {
    if (!item || item.type === 'toilerAffinity') return item?.type === 'toilerAffinity' ? this.applyToilerAffinityPackage?.(item) : null;
    if (!isProgressionCapableItem(item)) return null;
    const tier = progressionTierFromItem(item);
    const maxTier = progressionMaxTierFromItem(item);
    const familyKey = progressionFamilyKey(item);
    const oldProgression = item.system?.progression ?? {};
    const granted = Array.from(new Set([
      ...csvList(oldProgression.grantedAbilities),
      ...csvList(item.system?.grantedAbilities),
      ...csvList(item.system?.workbookFields?.['Granted Abilities'])
    ]));
    const linkedIds = Array.from(new Set(csvList(oldProgression.linkedItemIds)));

    let linked = null;
    const linkedData = createLinked ? makeLinkedProgressionItemData(item, this) : null;
    if (linkedData) {
      linked = this.items.find(i => i.flags?.crichtonis?.progressionSourceItemId === item.id)
        || this.items.find(i => i.flags?.crichtonis?.progressionFamilyKey === familyKey && i.flags?.crichtonis?.progressionLinkedItem && i.name === linkedData.name);
      if (linked) {
        await linked.update({
          name: linkedData.name,
          img: linkedData.img,
          'system': linkedData.system,
          'flags.crichtonis': linkedData.flags.crichtonis
        });
      } else {
        [linked] = await this.createEmbeddedDocuments('Item', [linkedData]);
      }
      if (linked?.id && !linkedIds.includes(linked.id)) linkedIds.push(linked.id);
    }

    const updates = {
      'system.progression.familyKey': familyKey,
      'system.progression.currentTier': tier,
      'system.progression.maxTier': maxTier,
      'system.progression.tierLabel': oldProgression.tierLabel || `Tier ${tier}`,
      'system.progression.canAdvance': maxTier > tier,
      'system.progression.advancementMode': oldProgression.advancementMode || 'wastemaster',
      'system.progression.sourcePack': oldProgression.sourcePack || progressionPackName(item),
      'system.progression.grantedAbilities': granted,
      'system.progression.linkedItemIds': linkedIds,
      'system.grantedAbilities': granted,
      'system.itemClass': item.system?.itemClass || item.type,
      'flags.crichtonis.progressionPackage': true,
      'flags.crichtonis.progressionFamilyKey': familyKey,
      'flags.crichtonis.progressionTier': tier
    };
    if (item.type === 'augmentation') {
      updates['system.installed'] = item.system?.installed ?? true;
      updates['system.install.installed'] = item.system?.install?.installed ?? true;
    }
    await item.update(updates);
    await this.syncDerivedCreationItemEffects?.(item);
    await this.refreshGemSockets?.();
    await this.syncDerivedMovement?.();
    return { item, linked };
  }

  async advanceProgressionItem(itemId, { targetTier = null } = {}) {
    const item = this.items.get(itemId);
    if (!item) return ui.notifications.warn('Choose a progression-capable item to advance.');
    if (item.type === 'toilerAffinity') return this.advanceToilerAffinity(itemId, { targetTier });
    if (!isProgressionCapableItem(item)) return ui.notifications.warn(`${item.name} is not marked as a progression-capable Crichtonis package.`);
    const currentTier = progressionTierFromItem(item);
    const maxTier = progressionMaxTierFromItem(item);
    const nextTier = Math.min(maxTier, Number(targetTier || currentTier + 1));
    if (nextTier <= currentTier) return ui.notifications.warn(`${item.name} is already at tier ${currentTier}.`);

    const familyKey = progressionFamilyKey(item);
    const packName = progressionPackName(item);
    let source = null;
    const pack = packName ? getPackByName(packName) : null;
    if (pack) {
      const docs = await pack.getDocuments();
      source = docs.find(d => d.type === item.type && progressionFamilyKey(d) === familyKey && progressionTierFromItem(d) === nextTier);
    }
    const history = Array.isArray(item.system?.progression?.progressionHistory) ? foundry.utils.deepClone(item.system.progression.progressionHistory) : [];
    history.push({ tier: nextTier, date: new Date().toISOString(), by: game.user?.name || 'WasteMaster', note: 'WM-directed progression package advancement.' });

    if (source) {
      const sourceData = source.toObject ? source.toObject() : foundry.utils.deepClone(source);
      delete sourceData._id;
      await item.update(sourceProgressionUpdateData(sourceData, item, nextTier, history));
    } else {
      await item.update({
        'system.tier': nextTier,
        'system.progression.currentTier': nextTier,
        'system.progression.maxTier': maxTier,
        'system.progression.canAdvance': maxTier > nextTier,
        'system.progression.progressionHistory': history,
        'flags.crichtonis.progressionTier': nextTier,
        'flags.crichtonis.progressionFamilyKey': familyKey
      });
    }
    const refreshed = this.items.get(itemId) || item;
    await this.applyProgressionItemPackage(refreshed, { createLinked: true });
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      content: `<div class="cric-chat-card"><h3>Progression Package Advanced</h3><p><strong>${foundry.utils.escapeHTML(baseProgressionName(refreshed))}</strong> advances to tier <strong>${nextTier}</strong>.</p><p>Linked abilities/items have been synchronized.</p></div>`,
      flags: { crichtonis: { progressionAdvance: true, actorId: this.id, itemId } }
    });
    ui.notifications.info(`${this.name}: ${baseProgressionName(refreshed)} advanced to tier ${nextTier}.`);
    return refreshed;
  }

  getToilerAffinityItems() {
    return this.items.filter(i => i.type === 'toilerAffinity');
  }

  getToilerShardForAffinity(affinityItem) {
    const linkedId = String(affinityItem?.system?.affinity?.linkedGemItemId || '').trim();
    if (linkedId) {
      const byId = this.items.get(linkedId);
      if (byId) return byId;
    }
    const baseName = toilerBaseName(affinityItem).toLowerCase();
    return this.items.find(i => i.type === 'gem' && i.flags?.crichtonis?.toilerShard && String(i.flags.crichtonis.affinityBaseName || '').toLowerCase() === baseName)
      || this.items.find(i => i.type === 'gem' && /toiler|shard/i.test(`${i.name} ${i.system?.category} ${i.system?.subtype}`));
  }

  async convertGemItemToToilerAffinity(gemItem) {
    if (!gemItem || gemItem.type !== 'gem') return gemItem;
    const source = gemItem.toObject ? gemItem.toObject() : foundry.utils.deepClone(gemItem);
    const size = String(source.system?.gemSize || source.system?.slotSize || 'Small').toLowerCase();
    const tier = Math.max(1, Math.min(3, Number(source.system?.powerLevel || source.system?.corruption || ({ tiny: 1, small: 1, reg: 2, regular: 2, big: 3, large: 3 })[size] || 1)));
    const baseName = String(source.name || 'Body-Grown Affinity Gem').replace(/\s+gem$/i, '').trim();
    const affinityData = {
      name: `${baseName} Toiler Affinity`,
      type: 'toilerAffinity',
      img: source.img || 'icons/svg/gem.svg',
      system: {
        description: `Body-grown Toiler affinity variant converted from ${source.name}. This shard is part of the Toiler and cannot be removed without killing them.`,
        category: 'toiler-affinity',
        subtype: source.system?.subtype || source.system?.gemType || '',
        selectionGroup: 'toiler-affinity',
        creationSearchable: true,
        applyOnDrop: true,
        choiceTags: Array.from(new Set([...(source.system?.choiceTags ?? []), 'toiler', 'affinity', 'body-grown-gem', `tier-${tier}`])),
        tier: String(tier),
        quantity: 1,
        affinity: {
          baseName,
          element: source.system?.gemType || source.system?.subtype || '',
          currentTier: tier,
          maxTier: 3,
          usesPerDay: toilerUsesPerDay(tier),
          usesSpent: 0,
          advancementMode: 'wastemaster',
          advancementNotes: 'Growth is story-driven by the WasteMaster.',
          linkedGemName: `${baseName} Body-Grown Toiler Shard`,
          familyKey: baseName.toLowerCase(),
          gemType: source.system?.gemType || source.system?.subtype || '',
          gemSize: tier === 1 ? 'Small' : tier === 2 ? 'Reg' : 'Big',
          slotSize: tier === 1 ? 'Small' : tier === 2 ? 'Reg' : 'Big',
          powerLevel: tier,
          corruption: tier,
          grantedAbilities: source.system?.grantedAbilities ?? [],
          progressionHistory: [{ tier, date: new Date().toISOString(), by: game.user?.name || 'WasteMaster', note: 'Converted from normal gem during Toiler creation.' }]
        },
        activation: { ...(source.system?.activation ?? {}), resourceCost: '1 Toiler affinity use' },
        automation: source.system?.automation ?? {},
        grantedAbilities: source.system?.grantedAbilities ?? [],
        notes: 'Converted from a normal gem into a body-grown Toiler affinity variant during creation.'
      },
      flags: { crichtonis: { toilerAffinityConvertedFromGem: source.name || '', convertedAt: new Date().toISOString() } }
    };
    const [affinity] = await this.createEmbeddedDocuments('Item', [affinityData]);
    await gemItem.delete();
    await this.applyToilerAffinityPackage(affinity, { createGem: true });
    return affinity;
  }

  async applyToilerAffinityPackage(affinityItem, { createGem = true } = {}) {
    if (!affinityItem || affinityItem.type !== 'toilerAffinity') return null;
    const tier = toilerTierFromItem(affinityItem);
    const aff = affinityItem.system?.affinity ?? {};
    let shard = this.getToilerShardForAffinity(affinityItem);
    if (!shard && createGem) {
      const [created] = await this.createEmbeddedDocuments('Item', [gemDataForToilerAffinity(affinityItem)]);
      shard = created;
    } else if (shard) {
      const nextGem = gemDataForToilerAffinity(affinityItem, shard.toObject ? shard.toObject() : shard);
      await shard.update({
        name: nextGem.name,
        img: nextGem.img,
        'system.description': nextGem.system.description,
        'system.category': nextGem.system.category,
        'system.subtype': nextGem.system.subtype,
        'system.selectionGroup': nextGem.system.selectionGroup,
        'system.choiceTags': nextGem.system.choiceTags,
        'system.gemType': nextGem.system.gemType,
        'system.gemSize': nextGem.system.gemSize,
        'system.slotSize': nextGem.system.slotSize,
        'system.compatibleSlots': nextGem.system.compatibleSlots,
        'system.grantedAbilities': nextGem.system.grantedAbilities,
        'system.powerLevel': nextGem.system.powerLevel,
        'system.corruption': nextGem.system.corruption,
        'system.notes': nextGem.system.notes,
        'flags.crichtonis': nextGem.flags.crichtonis
      });
    }

    const updates = {
      'system.affinity.currentTier': tier,
      'system.affinity.usesPerDay': Number(aff.usesPerDay || toilerUsesPerDay(tier)),
      'system.affinity.linkedGemItemId': shard?.id || '',
      'system.embeddedGems': shard?.id ? [shard.id] : (affinityItem.system?.embeddedGems ?? []),
      'system.gemSlots': Number(affinityItem.system?.gemSlots || 1),
      'system.itemClass': 'toilerAffinity'
    };
    await affinityItem.update(updates);
    await this.syncDerivedCreationItemEffects?.(affinityItem);
    await this.refreshGemSockets?.();
    await this.syncDerivedMovement?.();
    return { affinity: affinityItem, shard };
  }

  async advanceToilerAffinity(itemId, { targetTier = null } = {}) {
    const affinityItem = this.items.get(itemId);
    if (!affinityItem || affinityItem.type !== 'toilerAffinity') return ui.notifications.warn('Choose a Toiler affinity item to advance.');
    const currentTier = toilerTierFromItem(affinityItem);
    const maxTier = Number(affinityItem.system?.affinity?.maxTier || 3);
    const nextTier = Math.min(maxTier, Number(targetTier || currentTier + 1));
    if (nextTier <= currentTier) return ui.notifications.warn(`${affinityItem.name} is already at tier ${currentTier}.`);

    const baseName = toilerBaseName(affinityItem);
    const pack = getPackByName('crichtonis-toiler-affinities');
    let source = null;
    if (pack) {
      const docs = await pack.getDocuments();
      source = docs.find(d => d.type === 'toilerAffinity' && toilerFamilyKey(d) === toilerFamilyKey(affinityItem) && toilerTierFromItem(d) === nextTier);
    }
    const sourceData = source?.toObject ? source.toObject() : null;
    const oldHistory = Array.isArray(affinityItem.system?.affinity?.progressionHistory) ? foundry.utils.deepClone(affinityItem.system.affinity.progressionHistory) : [];
    oldHistory.push({ tier: nextTier, date: new Date().toISOString(), by: game.user?.name || 'WasteMaster', note: 'WM-directed Toiler affinity and shard advancement.' });

    if (sourceData) {
      delete sourceData._id;
      await affinityItem.update({
        name: sourceData.name,
        img: sourceData.img,
        'system.description': sourceData.system?.description || affinityItem.system.description,
        'system.bonuses': sourceData.system?.bonuses || '',
        'system.drawbacks': sourceData.system?.drawbacks || '',
        'system.notes': sourceData.system?.notes || affinityItem.system.notes,
        'system.tier': String(nextTier),
        'system.choiceTags': sourceData.system?.choiceTags ?? affinityItem.system.choiceTags,
        'system.activation': sourceData.system?.activation ?? affinityItem.system.activation,
        'system.automation': sourceData.system?.automation ?? affinityItem.system.automation,
        'system.affinity': { ...(sourceData.system?.affinity ?? {}), linkedGemItemId: affinityItem.system?.affinity?.linkedGemItemId || '', progressionHistory: oldHistory },
        'system.grantedAbilities': sourceData.system?.grantedAbilities ?? affinityItem.system.grantedAbilities,
        'flags.crichtonis.affinityTier': nextTier
      });
    } else {
      await affinityItem.update({
        'system.tier': String(nextTier),
        'system.affinity.currentTier': nextTier,
        'system.affinity.usesPerDay': toilerUsesPerDay(nextTier),
        'system.affinity.powerLevel': nextTier,
        'system.affinity.corruption': nextTier,
        'system.affinity.gemSize': nextTier === 1 ? 'Small' : nextTier === 2 ? 'Reg' : 'Big',
        'system.affinity.progressionHistory': oldHistory,
        'flags.crichtonis.affinityTier': nextTier
      });
    }
    const refreshed = this.items.get(itemId) || affinityItem;
    await this.applyToilerAffinityPackage(refreshed, { createGem: true });
    const shard = this.getToilerShardForAffinity(refreshed);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      content: `<div class="cric-chat-card"><h3>Toiler Affinity Advanced</h3><p><strong>${foundry.utils.escapeHTML(baseName)}</strong> advances to tier <strong>${nextTier}</strong>.</p>${shard ? `<p>Linked shard/gem updated: <strong>${foundry.utils.escapeHTML(shard.name)}</strong>.</p>` : ''}</div>`,
      flags: { crichtonis: { toilerAffinityAdvance: true, actorId: this.id, itemId } }
    });
    ui.notifications.info(`${this.name}: ${baseName} advanced to tier ${nextTier}.`);
    return refreshed;
  }

  async spendFreeStat(attributeKey, delta = 1) {
    await this.syncCreationAttributesAndFreeStats?.({ includeItems: true, resetSpent: false });
    const key = String(attributeKey || '').trim();
    if (!Object.keys(emptyMods()).includes(key)) return ui.notifications.warn('Choose a valid Crichtonis trait.');
    const current = Number(this.system.attributes?.[key] || 0);
    const lock = Number(this.system.creation?.attributeLocks?.[key] ?? -1);
    if (lock >= 0) return ui.notifications.warn(`${key} is locked at ${lock}.`);
    const cap = Number(this.system.creation?.attributeCaps?.[key] ?? -1);
    let next = current + delta;
    if (cap >= 0) next = Math.min(next, cap);
    if (next === current) return ui.notifications.warn(`${key} cannot be increased further.`);

    const granted = this.effectiveCreationGrantedStatPoints?.() ?? positiveCreationStatPools(this.system.creation?.grantedStatPoints ?? {});
    const spentGranted = this.effectiveCreationSpentGrantedStatPoints?.(granted) ?? normalizeSpentGrantedStatPoints(this.system.creation?.spentGrantedStatPoints ?? {}, granted);
    const grantedRemaining = Math.max(0, Number(granted[key] || 0) - Number(spentGranted[key] || 0));
    const points = Number(this.system.creation?.freeStatPoints || 0);
    const spent = normalizeSpentStatPoints(this.system.creation?.spentStatPoints ?? {}, Number(this.system.creation?.earnedFreeStatPoints ?? points));

    const update = {};
    if (delta > 0 && grantedRemaining > 0) {
      spentGranted[key] = Math.max(0, Math.min(Number(granted[key] || 0), Number(spentGranted[key] || 0) + delta));
      update['system.creation.spentGrantedStatPoints'] = spentGranted;
    } else {
      if (delta > 0 && points <= 0) return ui.notifications.warn('No package-granted or free stat points remain for this trait.');
      const nextPoints = Math.max(0, points - delta);
      spent[key] = Math.max(0, Number(spent[key] || 0) + delta);
      update['system.creation.freeStatPoints'] = nextPoints;
      update['system.creation.spentStatPoints'] = spent;
      if (nextPoints === 0) {
        const pendingChoices = clone(this.system.creation?.pendingChoices ?? []);
        const remainingChoices = pendingChoices.filter(choice => !isCreationAttributeChoice(choice));
        if (remainingChoices.length !== pendingChoices.length) update['system.creation.pendingChoices'] = remainingChoices;
      }
    }
    await this.update(update);
    await this.syncCreationAttributesAndFreeStats?.({ includeItems: true, resetSpent: false });
  }

  async resolvePendingChoice(choiceIndex, { deferApply = false } = {}) {
    if (this._crichtonisResolvingPendingChoice) {
      console.debug(`${this.name}: Crichtonis kit choice resolution is already active; duplicate prompt request ignored.`);
      return 'busy';
    }
    this._crichtonisResolvingPendingChoice = true;
    try {
      const choices = clone(this.system.creation?.pendingChoices ?? []);
      const anchorChoice = choices[choiceIndex];
      if (!anchorChoice) return 'missing';

      const sourceKey = choiceSourceKey(anchorChoice);
      const group = choices
        .map((choice, index) => ({ choice, index, choiceKey: creationChoiceKey(choice) }))
        .filter(entry => choiceSourceKey(entry.choice) === sourceKey);
      if (!group.length) return 'missing';

      const originForSource = creationOriginForChoice(this, anchorChoice);
      const sourceLabel = String(anchorChoice.source || (originForSource?.name ? `${originForSource.name} Kit` : '') || 'Selected Kit');
      const staticRows = creationStaticGrantSummaryForChoice(this, anchorChoice);
      const outstandingOutsideSource = choices.filter(choice => choiceSourceKey(choice) !== sourceKey && isOutstandingCreationChoice(choice)).length;
      const okLabel = deferApply
        ? (outstandingOutsideSource > 0 ? 'Proceed to Next Kit' : 'Apply All Kit Choices and Continue')
        : 'Apply Kit Choices';
      const fields = [];
      for (let fieldIndex = 0; fieldIndex < group.length; fieldIndex++) {
        const entry = group[fieldIndex];
        const choice = entry.choice;
        const quantity = Math.max(1, Number(choice.quantity || 1));
        const selectedType = creationChoiceEffectiveType(choice, 'gear');
        const resolutionTypes = resolutionTypesForChoice(choice, selectedType);
        const effectiveType = resolutionTypes.includes(selectedType) ? selectedType : resolutionTypes[0];
        const manualAllowed = choiceAllowsManualResolution(choice, effectiveType);
        const requiresCompendium = !manualAllowed;
        const options = await getCompendiumOptionsForChoice(choice);
        const safeOptions = options.filter(o => {
          const uuid = String(o?.uuid || '').trim();
          return uuid && uuid !== 'null' && uuid !== 'undefined';
        });
        if (!safeOptions.length && requiresCompendium) {
          ui.notifications.warn(`No tagged Crichtonis compendium entries matched this ${effectiveType} choice from ${sourceLabel}. Check the item's Creation Searchable, Prompt Types, Category, Item Class, Selection Group, and Choice Tags fields.`);
          return 'cancelled';
        }
        const tierTwoMutationChoice = isTierTwoMutationChoice(choice);
        const tierOneToThreeMutationChoice = isTierOneToThreeMutationChoice(choice);
        let mutationResolverMode = '';
        let mutationResolverData = {};
        if (tierOneToThreeMutationChoice && resolutionTypes.includes('mutation')) {
          const chainPackages = mutationChainPackages(safeOptions, 3);
          if (!chainPackages.length && requiresCompendium) {
            ui.notifications.warn(`No complete tier 1 -> tier 2 -> tier 3 mutation chain was found for ${sourceLabel}. Check mutation family/progression tags.`);
            return 'cancelled';
          }
          mutationResolverMode = 'tier1-3-chain';
          mutationResolverData = { chainPackages };
        } else if (tierTwoMutationChoice && resolutionTypes.includes('feat') && resolutionTypes.includes('mutation')) {
          const featPackages = safeOptions
            .filter(option => sameChoiceOptionType(option, 'feat'))
            .map(option => ({ kind: 'feat', uuids: [option.uuid], label: `Feat: ${option.label || option.name || option.uuid}`, options: [option] }));
          const chainPackages = mutationChainPackages(safeOptions, 2)
            .map(pkg => ({ ...pkg, label: `Level 2 Mutation Chain: ${pkg.label}` }));
          const packages = [...featPackages, ...chainPackages];
          if (!packages.length && requiresCompendium) {
            ui.notifications.warn(`No feat or complete tier 1 -> tier 2 mutation chain was found for ${sourceLabel}. Check feat and mutation compendium tags.`);
            return 'cancelled';
          }
          mutationResolverMode = 'feat-or-tier2-chain';
          mutationResolverData = { packages, featPackages, chainPackages };
        } else if (tierTwoMutationChoice && resolutionTypes.includes('mutation') && quantity >= 2) {
          const tierOneOptions = mutationTierOptions(safeOptions, 1);
          const chainPackages = mutationChainPackages(safeOptions, 2);
          if (!tierOneOptions.length && !chainPackages.length && requiresCompendium) {
            ui.notifications.warn(`No tier 1 mutations or complete tier 1 -> tier 2 mutation chains were found for ${sourceLabel}. Check mutation compendium tags.`);
            return 'cancelled';
          }
          mutationResolverMode = 'tier2-chain-or-two-tier1';
          mutationResolverData = { tierOneOptions, chainPackages };
        }
        let slotOptions = Array.from({ length: quantity }, () => safeOptions);
        if (effectiveType === 'language' && choice.preventDuplicateWithinSource) {
          slotOptions = slotOptions.map((_, slotIndex) => safeOptions.filter(option => true));
        }
        fields.push({ ...entry, fieldIndex, quantity, selectedType, effectiveType, resolutionTypes, safeOptions, slotOptions, manualAllowed, tierTwoMutationChoice, tierOneToThreeMutationChoice, mutationResolverMode, mutationResolverData });
      }

      const staticMarkup = staticRows.length
        ? `<section class="cric-kit-static-grants"><h4>Fixed grants already applied</h4><ul>${staticRows.map(row => `<li>${escapeHtml(row)}</li>`).join('')}</ul></section>`
        : '<p class="hint">This kit has no additional fixed grant text to display in this resolver.</p>';

      for (const field of fields.filter(f => f.mutationResolverMode === 'feat-or-tier2-chain')) {
        const buttons = [];
        if ((field.mutationResolverData.featPackages ?? []).length) {
          buttons.push({ action: 'feat', label: 'Select a Feat', default: true });
        }
        if ((field.mutationResolverData.chainPackages ?? []).length) {
          buttons.push({ action: 'tier2_chain', label: 'Select a Level 2 Mutation' });
        }
        buttons.push({ action: 'cancel', label: 'Cancel' });
        const path = await CricDialogV2.wait({
          window: { title: `${sourceLabel}: Feat or Level 2 Mutation` },
          content: `
            <div class="cric-dialog cric-kit-review-dialog">
              <h3>${escapeHtml(sourceLabel)}</h3>
              <p>Review what this kit has already granted, then choose how you want to resolve its optional choice.</p>
              ${staticMarkup}
              <section class="cric-kit-choice-review">
                <h4>Optional Star Wrangler choice</h4>
                <p>${escapeHtml(field.choice.text)}</p>
                <p class="hint">Choose a feat, or choose a level 2 mutation. Level 2 mutation selections are only available as complete tier 1 -> tier 2 chains, so the lower mutation is included automatically.</p>
              </section>
            </div>`,
          buttons,
          modal: true,
          rejectClose: false
        });
        if (!path || path === 'cancel') return 'cancelled';
        field.mutationResolverData.selectedPath = path;
      }

      for (const field of fields.filter(f => f.mutationResolverMode === 'tier2-chain-or-two-tier1')) {
        const buttons = [];
        if ((field.mutationResolverData.tierOneOptions ?? []).length >= 2) {
          buttons.push({ action: 'two_tier1', label: 'Select 2 Tier 1 Mutations', default: true });
        }
        if ((field.mutationResolverData.chainPackages ?? []).length) {
          buttons.push({ action: 'tier2_chain', label: 'Select a Tier 2 Mutation' });
        }
        buttons.push({ action: 'cancel', label: 'Cancel' });
        const path = await CricDialogV2.wait({
          window: { title: `${sourceLabel}: Mutation Choice` },
          content: `
            <div class="cric-dialog cric-kit-review-dialog">
              <h3>${escapeHtml(sourceLabel)}</h3>
              <p>Review what this kit has already granted, then choose how you want to resolve its mutation selection.</p>
              ${staticMarkup}
              <section class="cric-kit-choice-review">
                <h4>Mutation choice to resolve</h4>
                <p>${escapeHtml(field.choice.text)}</p>
                <p class="hint">You may select two tier 1 mutations, or select one tier 2 mutation. Tier 2 mutation selections automatically include the matching tier 1 mutation in that chain.</p>
              </section>
            </div>`,
          buttons,
          modal: true,
          rejectClose: false
        });
        if (!path || path === 'cancel') return 'cancelled';
        field.mutationResolverData.selectedPath = path;
      }

      const fieldMarkup = fields.map(field => {
        const choice = field.choice;
        if (field.effectiveType === 'mark') {
          return `<fieldset><legend>${escapeHtml(choice.text)}</legend><p class="hint">No player selection is required for this row. Confirming this kit marks the fixed grants above as reviewed and keeps them applied to the actor.</p></fieldset>`;
        }
        if (field.effectiveType === 'attribute') {
          return `<fieldset><legend>${escapeHtml(choice.text)}</legend><p class="hint">Spend this with the stat controls in the wizard. Confirming this kit records the stat grant as reviewed; remaining free stat points are enforced on the Stats step.</p></fieldset>`;
        }
        if (field.mutationResolverMode === 'tier2-chain-or-two-tier1') {
          const selectedPath = String(field.mutationResolverData.selectedPath || '').trim();
          const tierOneMarkup = '<option value="">Select a tier 1 mutation</option>' + optionMarkupForChoice(field.mutationResolverData.tierOneOptions ?? []);
          const chainMarkup = '<option value="">Select a tier 2 mutation chain</option>' + optionMarkupForPackages(field.mutationResolverData.chainPackages ?? []);
          if (selectedPath === 'tier2_chain') {
            return `<fieldset><legend>${escapeHtml(choice.text)}</legend>
              <p class="hint">You chose a tier 2 mutation. Select one complete same-chain package; the matching tier 1 mutation will be applied with the tier 2 mutation.</p>
              <div class="form-group"><label>Complete tier 2 mutation chain</label><select name="choice_${field.fieldIndex}_mutation_chain">${chainMarkup}</select></div>
            </fieldset>`;
          }
          if (selectedPath === 'two_tier1') {
            return `<fieldset><legend>${escapeHtml(choice.text)}</legend>
              <p class="hint">You chose two tier 1 mutations. Select two different tier 1 mutation entries.</p>
              <div class="form-group"><label>Tier 1 mutation selection 1</label><select name="choice_${field.fieldIndex}_tier1_0">${tierOneMarkup}</select></div>
              <div class="form-group"><label>Tier 1 mutation selection 2</label><select name="choice_${field.fieldIndex}_tier1_1">${tierOneMarkup}</select></div>
            </fieldset>`;
          }
          const modeOptions = [
            (field.mutationResolverData.tierOneOptions?.length >= 2 ? '<option value="two_tier1">Take two separate tier 1 mutations</option>' : ''),
            (field.mutationResolverData.chainPackages?.length ? '<option value="tier2_chain">Take a complete tier 2 mutation chain (tier 1 + matching tier 2; counts as both selections)</option>' : '')
          ].join('');
          return `<fieldset><legend>${escapeHtml(choice.text)}</legend>
            <p class="hint">Choose the mutation path first, then choose the matching mutation entries.</p>
            <div class="form-group"><label>Mutation selection mode</label><select name="choice_${field.fieldIndex}_mutation_mode">${modeOptions}</select></div>
            <div class="form-group"><label>Complete tier 2 mutation chain</label><select name="choice_${field.fieldIndex}_mutation_chain">${chainMarkup}</select></div>
            <div class="form-group"><label>Tier 1 mutation selection 1</label><select name="choice_${field.fieldIndex}_tier1_0">${tierOneMarkup}</select></div>
            <div class="form-group"><label>Tier 1 mutation selection 2</label><select name="choice_${field.fieldIndex}_tier1_1">${tierOneMarkup}</select></div>
          </fieldset>`;
        }
        if (field.mutationResolverMode === 'feat-or-tier2-chain') {
          const selectedPath = String(field.mutationResolverData.selectedPath || '').trim();
          const featMarkup = optionMarkupForPackages(field.mutationResolverData.featPackages ?? [], { placeholder: 'Select a feat' });
          const chainMarkup = optionMarkupForPackages(field.mutationResolverData.chainPackages ?? [], { placeholder: 'Select a level 2 mutation chain' });
          if (selectedPath === 'feat') {
            return `<fieldset><legend>${escapeHtml(choice.text)}</legend>
              <p class="hint">You chose a feat from this kit. Select one feat; no mutation will be applied from this Star Wrangler choice.</p>
              <div class="form-group"><label>Feat</label><select name="choice_${field.fieldIndex}_feat">${featMarkup}</select></div>
            </fieldset>`;
          }
          if (selectedPath === 'tier2_chain') {
            return `<fieldset><legend>${escapeHtml(choice.text)}</legend>
              <p class="hint">You chose a level 2 mutation. Select one complete same-chain package; the matching tier 1 mutation will be applied with the level 2 mutation.</p>
              <div class="form-group"><label>Complete level 2 mutation chain</label><select name="choice_${field.fieldIndex}_mutation_chain">${chainMarkup}</select></div>
            </fieldset>`;
          }
          const packageMarkup = optionMarkupForPackages(field.mutationResolverData.packages ?? [], { placeholder: 'Select a feat or mutation chain' });
          return `<fieldset><legend>${escapeHtml(choice.text)}</legend>
            <p class="hint">Tier 2 mutation options are shown only as complete tier 1 -> tier 2 chains. Selecting one applies both mutations.</p>
            <div class="form-group"><label>Feat or complete tier 2 mutation chain</label><select name="choice_${field.fieldIndex}_package">${packageMarkup}</select></div>
          </fieldset>`;
        }
        if (field.mutationResolverMode === 'tier1-3-chain') {
          const packageMarkup = optionMarkupForPackages(field.mutationResolverData.chainPackages ?? [], { placeholder: 'Select a complete mutation sequence' });
          return `<fieldset><legend>${escapeHtml(choice.text)}</legend>
            <p class="hint">Only complete same-family tier 1 -> tier 2 -> tier 3 mutation sequences are offered.</p>
            <div class="form-group"><label>Complete mutation sequence</label><select name="choice_${field.fieldIndex}_package">${packageMarkup}</select></div>
          </fieldset>`;
        }
        const selects = Array.from({ length: field.quantity }, (_, slotIndex) => {
          const label = field.quantity > 1 ? `Selection ${slotIndex + 1} of ${field.quantity}` : 'Selection';
          const slotOptions = field.slotOptions?.[slotIndex] ?? field.safeOptions;
          const optionsMarkup = optionMarkupForChoice(slotOptions, { placeholder: `Select ${label.toLowerCase()}` });
          const minQuantity = Math.max(0, Number(field.choice?.minQuantity ?? field.quantity));
          const optionalText = slotIndex >= minQuantity ? ' (optional)' : '';
          const languageAttrs = field.effectiveType === 'language' && field.choice?.preventDuplicateWithinSource ? ` class="cric-language-choice-select" data-cric-language-source="${escapeHtml(sourceKey)}"` : '';
          return `<div class="form-group"><label>${escapeHtml(label)}${optionalText}</label><select name="choice_${field.fieldIndex}_${slotIndex}"${languageAttrs}>${optionsMarkup}</select></div>`;
        }).join('');
        const typeText = field.resolutionTypes.length > 1
          ? `Allowed: ${field.resolutionTypes.join(', ')}`
          : `Type: ${field.effectiveType}`;
        return `<fieldset><legend>${escapeHtml(choice.text)}</legend><p class="hint">${escapeHtml(typeText)}</p>${selects}</fieldset>`;
      }).join('');

      const content = `
        <form class="cric-dialog cric-kit-resolver-dialog">
          <p>Resolve all pending choices from <strong>${escapeHtml(sourceLabel)}</strong> in this single window.</p>
          ${staticMarkup}
          ${fieldMarkup}
        </form>`;

      const result = await CricDialogV2.input({
        window: { title: `Resolve ${sourceLabel}` },
        content,
        ok: { label: okLabel },
        rejectClose: false
      });

      if (!result) return 'cancelled';

      const selectedUuids = [];
      const selectedDetails = [];
      const selectedSummary = [];
      let deferredStatEntries = 0;
      for (const field of fields) {
        if (field.effectiveType === 'mark') continue;
        if (field.effectiveType === 'attribute') {
          deferredStatEntries += 1;
          selectedSummary.push(`${sourceLabel}: ${field.choice.text} -> spend via Stats step`);
          continue;
        }
        const addSelectionUuid = uuid => {
          const normalized = String(uuid || '').trim().replace(/^(null|undefined)$/i, '');
          if (normalized && !selectedUuids.includes(normalized)) selectedUuids.push(normalized);
          return normalized;
        };
        const labelsForUuids = uuids => uuids.map(uuid => selectedOptionForUuid(field.safeOptions, uuid)?.label || selectedOptionForUuid(field.safeOptions, uuid)?.name || uuid);

        if (field.mutationResolverMode === 'tier2-chain-or-two-tier1') {
          const mode = String(field.mutationResolverData.selectedPath || result[`choice_${field.fieldIndex}_mutation_mode`] || '').trim();
          if (mode === 'tier2_chain') {
            const uuids = parsePackedChoiceValue(result[`choice_${field.fieldIndex}_mutation_chain`]);
            if (uuids.length !== 2) {
              ui.notifications.warn('Choose a complete tier 1 -> tier 2 mutation chain. Loose tier 2 mutations are not valid creation selections.');
              return 'cancelled';
            }
            for (const uuid of uuids) addSelectionUuid(uuid);
            selectedSummary.push(`${sourceLabel}: ${field.choice.text} -> ${labelsForUuids(uuids).join('; ')}`);
            continue;
          }
          const first = String(result[`choice_${field.fieldIndex}_tier1_0`] || '').trim().replace(/^(null|undefined)$/i, '');
          const second = String(result[`choice_${field.fieldIndex}_tier1_1`] || '').trim().replace(/^(null|undefined)$/i, '');
          if (!first || !second) {
            ui.notifications.warn('Choose two tier 1 mutations or a complete tier 2 mutation chain.');
            return 'cancelled';
          }
          if (first === second) {
            ui.notifications.warn('Choose two different tier 1 mutations, or choose one complete tier 2 mutation chain.');
            return 'cancelled';
          }
          const firstOption = selectedOptionForUuid(field.mutationResolverData.tierOneOptions ?? [], first);
          const secondOption = selectedOptionForUuid(field.mutationResolverData.tierOneOptions ?? [], second);
          if (!firstOption || !secondOption) {
            ui.notifications.warn('Both tier 1 mutation selections must be valid tier 1 mutations.');
            return 'cancelled';
          }
          for (const uuid of [first, second]) addSelectionUuid(uuid);
          selectedSummary.push(`${sourceLabel}: ${field.choice.text} -> ${labelsForUuids([first, second]).join('; ')}`);
          continue;
        }

        if (field.mutationResolverMode === 'feat-or-tier2-chain') {
          const selectedPath = String(field.mutationResolverData.selectedPath || '').trim();
          const rawValue = selectedPath === 'feat'
            ? result[`choice_${field.fieldIndex}_feat`]
            : selectedPath === 'tier2_chain'
              ? result[`choice_${field.fieldIndex}_mutation_chain`]
              : result[`choice_${field.fieldIndex}_package`];
          const uuids = parsePackedChoiceValue(rawValue);
          if (selectedPath === 'feat' && uuids.length !== 1) {
            ui.notifications.warn('Choose one feat for this Star Wrangler kit choice.');
            return 'cancelled';
          }
          if (selectedPath === 'tier2_chain' && uuids.length !== 2) {
            ui.notifications.warn('Choose one complete tier 1 -> tier 2 mutation chain for this Star Wrangler kit choice.');
            return 'cancelled';
          }
          if (!selectedPath && !uuids.length) {
            ui.notifications.warn('Choose either one feat or one complete level 2 mutation chain.');
            return 'cancelled';
          }
          for (const uuid of uuids) addSelectionUuid(uuid);
          selectedSummary.push(`${sourceLabel}: ${field.choice.text} -> ${labelsForUuids(uuids).join('; ')}`);
          continue;
        }

        if (field.mutationResolverMode === 'tier1-3-chain') {
          const uuids = parsePackedChoiceValue(result[`choice_${field.fieldIndex}_package`]);
          if (uuids.length < 3) {
            ui.notifications.warn('Choose a valid complete mutation sequence from the resolver list.');
            return 'cancelled';
          }
          for (const uuid of uuids) addSelectionUuid(uuid);
          selectedSummary.push(`${sourceLabel}: ${field.choice.text} -> ${labelsForUuids(uuids).join('; ')}`);
          continue;
        }

        const fieldSelections = [];
        for (let slotIndex = 0; slotIndex < field.quantity; slotIndex++) {
          const key = `choice_${field.fieldIndex}_${slotIndex}`;
          const uuid = String(result[key] || '').trim().replace(/^(null|undefined)$/i, '');
          if (!uuid) {
            const minQuantity = Math.max(0, Number(field.choice?.minQuantity ?? field.quantity));
            if (slotIndex >= minQuantity) continue;
            ui.notifications.warn(`Select a tagged Crichtonis compendium entry for every required ${sourceLabel} kit choice.`);
            return 'cancelled';
          }
          const option = selectedOptionForUuid(field.safeOptions, uuid) || selectedOptionForUuid(field.slotOptions?.[slotIndex] ?? [], uuid);
          fieldSelections.push({ uuid, option, slotIndex });
        }
        if (field.effectiveType === 'language' && field.choice?.preventDuplicateWithinSource) {
          const selectedRoots = new Set();
          for (const selection of fieldSelections) {
            const root = normalizeChoiceText(selection.option?.name || selection.uuid);
            if (selectedRoots.has(root)) {
              ui.notifications.warn('Choose different languages for each language slot in this kit.');
              return 'cancelled';
            }
            selectedRoots.add(root);
          }
        }

        for (const selection of fieldSelections) {
          addSelectionUuid(selection.uuid);
          const label = selection.option?.label || selection.option?.name || selection.uuid;
          selectedDetails.push({
            uuid: selection.uuid,
            effectiveType: field.effectiveType,
            grantMode: field.choice?.grantMode || '',
            localLanguagePrompt: !!field.choice?.localLanguagePrompt,
            optionName: selection.option?.name || '',
            optionLabel: label,
            gmApprovalRequired: !!selection.option?.gmApprovalRequired || field.choice?.gmApprovalRequired === true,
            pendingItemOnSelection: !!field.choice?.pendingItemOnSelection || !!selection.option?.pendingItemOnSelection,
            pendingItemSystem: field.choice?.pendingItemSystem || selection.option?.pendingItemSystem || {},
            choiceType: field.choice?.type || field.choice?.category || '',
            attachToItemName: field.choice?.attachToItemName || ''
          });
          selectedSummary.push(`${sourceLabel}: ${field.choice.text} -> ${label}`);
        }
      }

      const languageRootsForSource = new Set();
      for (const detail of selectedDetails.filter(d => String(d.effectiveType || '').toLowerCase() === 'language')) {
        const root = normalizeChoiceText(String(detail.optionName || detail.optionLabel || '').replace(/^(ancient|modern)\s+/i, ''));
        if (root && languageRootsForSource.has(root)) {
          ui.notifications.warn('Choose different languages within this kit; a language cannot satisfy multiple language prompts from the same origin package.');
          return 'cancelled';
        }
        if (root) languageRootsForSource.add(root);
      }

      const gmApprovalSelections = selectedDetails.filter(detail => detail.gmApprovalRequired);
      if (gmApprovalSelections.length) {
        const currentRequests = Array.isArray(this.getFlag?.('crichtonis', 'optionalApprovalRequests')) ? foundry.utils.deepClone(this.getFlag('crichtonis', 'optionalApprovalRequests')) : [];
        const selectionKey = creationOverrideSelectionKeyForActor(this);
        const nextRequests = currentRequests.filter(r => r.selectionKey !== selectionKey || r.sourceKey !== sourceKey);
        for (const detail of gmApprovalSelections) nextRequests.push({ selectionKey, sourceKey, uuid: detail.uuid, label: detail.optionLabel || detail.optionName || detail.uuid, sourceLabel, requestedBy: game.user?.id || '', requestedAt: new Date().toISOString() });
        await this.setFlag('crichtonis', 'optionalApprovalRequests', nextRequests);
        const approvers = game.users?.filter?.(u => u.active && canApproveCrichtonisCreationOverride(u)).map(u => u.id) ?? [];
        if (approvers.length) await ChatMessage.create({
          whisper: approvers,
          flags: { crichtonis: { optionalApprovalRequest: { actorUuid: this.uuid, actorName: this.name, selections: gmApprovalSelections.map(d => d.optionLabel || d.optionName || d.uuid), requestedBy: game.user?.id || '', requestedAt: new Date().toISOString() } } },
          content: `<p><strong>${foundry.utils.escapeHTML(this.name)}</strong> requests WM approval for optional Crichtonis creation selection(s):</p><ul>${gmApprovalSelections.map(d => `<li>${foundry.utils.escapeHTML(d.optionLabel || d.optionName || d.uuid)}</li>`).join('')}</ul><p>Open the actor and finalize/approve the creation override to allow this selection.</p>`
        });
        ui.notifications.warn('One or more selected options require WM approval before finalization. Active GM/Assistant users have been notified.');
      }

      const uniqueSelectedUuids = Array.from(new Set(selectedUuids));
      if (!deferApply) {
        const resolvingToilerAffinity = fields.some(field => String(field.effectiveType || field.selectedType || field.choice?.category || '').replace(/[\s_-]+/g, '').toLowerCase() === 'toileraffinity');
        for (const uuid of uniqueSelectedUuids) {
          const field = fields.find(f => f.safeOptions?.some(o => o.uuid === uuid) || Object.values(f.slotOptions ?? {}).some(arr => arr?.some?.(o => o.uuid === uuid)));
          const option = field?.safeOptions?.find(o => o.uuid === uuid) || Object.values(field?.slotOptions ?? {}).flat().find(o => o.uuid === uuid);
          const isLanguage = field?.effectiveType === 'language';
          let localName = '';
          if (isLanguage && field?.choice?.localLanguagePrompt && /local language/i.test(String(option?.name || option?.label || ''))) localName = await promptForLocalLanguageName(option?.name || 'Local Language');
          const detail = selectedDetails.find(d => d.uuid === uuid) ?? {};
          const overrides = isLanguage ? { grantMode: field?.choice?.grantMode || 'spokenOnly', nameOverride: localName || undefined, source: sourceLabel } : { source: sourceLabel };
          if (field?.choice?.grantSystem && typeof field.choice.grantSystem === 'object') overrides.system = foundry.utils.mergeObject(overrides.system ?? {}, foundry.utils.deepClone(field.choice.grantSystem), { inplace: false });
          if (detail.gmApprovalRequired || detail.pendingItemOnSelection) {
            overrides.pendingApproval = true;
            overrides.system = foundry.utils.mergeObject(overrides.system ?? {}, { approvalStatus: 'pending', disabled: true, creationPendingApproval: true, active: false, ...(detail.pendingItemSystem ?? {}) }, { inplace: false });
          }
          if (field?.choice?.attachToItemName) {
            overrides.system = { ...(overrides.system ?? {}), attachedTo: field.choice.attachToItemName, inventoryState: 'installed' };
            overrides.linkToItemName = field.choice.attachToItemName;
          }
          if (String(field?.choice?.type || field?.choice?.category || '').toLowerCase() === 'loaderframeupgrade') {
            overrides.system = { ...(overrides.system ?? {}), attachedTo: field.choice?.attachToItemName || 'Loader Frame', loaderFrameUpgrade: true, inventoryState: 'installed' };
            overrides.linkToItemName = field.choice?.attachToItemName || 'Loader Frame';
          }
          const created = await createEmbeddedItemFromUuid(this, uuid, overrides);
          if (resolvingToilerAffinity && created?.type === 'gem') await this.convertGemItemToToilerAffinity(created);
        }
      }

      const resolvedChoiceKeys = new Set((this.system.creation?.resolvedKitChoiceKeys ?? []).map(normalizeHierarchicalChoiceKey).filter(Boolean));
      const groupChoiceKeys = new Set(group.map(entry => entry.choiceKey || creationChoiceKey(entry.choice)).filter(Boolean));
      for (const key of groupChoiceKeys) resolvedChoiceKeys.add(key);
      const currentChoiceSummary = Array.isArray(this.system.creation?.resolvedKitChoiceSummary) ? this.system.creation.resolvedKitChoiceSummary : [];
      const nextChoiceSummary = Array.from(new Set([...currentChoiceSummary, ...selectedSummary, ...(selectedSummary.length ? [] : [`${sourceLabel}: fixed grants reviewed`])])).sort();
      const originalRemaining = choices.filter(choice => !groupChoiceKeys.has(creationChoiceKey(choice)));
      const originalSignatures = new Set(choices.map(creationChoiceSignature));
      const currentChoices = clone(this.system.creation?.pendingChoices ?? []);
      const currentExtras = currentChoices.filter(choice => !groupChoiceKeys.has(creationChoiceKey(choice)) && !originalSignatures.has(creationChoiceSignature(choice)));
      const remainingChoices = mergeCreationChoices(originalRemaining, currentExtras);
      const currentResolved = new Set((this.system.creation?.resolvedKitSources ?? []).map(creationChoiceSourceKey).filter(Boolean));
      if (!remainingChoices.some(choice => choiceSourceKey(choice) === sourceKey && isOutstandingCreationChoice(choice))) currentResolved.add(sourceKey);
      const updateData = {
        'system.creation.pendingChoices': remainingChoices,
        'system.creation.resolvedKitSources': Array.from(currentResolved).filter(Boolean).sort(),
        'system.creation.resolvedKitChoiceKeys': Array.from(resolvedChoiceKeys).filter(Boolean).sort(),
        'system.creation.resolvedKitChoiceSummary': nextChoiceSummary
      };
      if (deferApply) {
        const currentStaged = Array.isArray(this.getFlag?.('crichtonis', 'stagedKitChoices'))
          ? foundry.utils.deepClone(this.getFlag('crichtonis', 'stagedKitChoices'))
          : [];
        const stageRecord = {
          sourceKey,
          sourceLabel,
          choiceKeys: Array.from(groupChoiceKeys).filter(Boolean).sort(),
          uuids: uniqueSelectedUuids,
          selections: selectedDetails,
          summary: selectedSummary,
          createdAt: Date.now()
        };
        const nextStaged = currentStaged.filter(entry => String(entry?.sourceKey || '') !== sourceKey);
        nextStaged.push(stageRecord);
        updateData['flags.crichtonis.stagedKitChoices'] = nextStaged;
      }
      await this.update(updateData);
      if (!deferApply) {
        await this.refreshGemSockets?.();
        await this.syncDerivedMovement?.();
      }
      const reconciledChoices = deferApply ? remainingChoices : (await this.ensureCreationChoiceCoverage?.() ?? remainingChoices);
      const remainingOutstanding = (reconciledChoices ?? remainingChoices).filter(isOutstandingCreationChoice).length;
      const statNote = deferredStatEntries && Number(this.system.creation?.freeStatPoints || 0) > 0 ? ` Spend ${this.system.creation.freeStatPoints} free stat point(s) on the Stats step.` : '';
      const verb = deferApply ? 'selected' : 'resolved';
      const tail = deferApply && remainingOutstanding > 0 ? ' Proceeding to the next kit.' : '';
      ui.notifications.info(`${this.name}: ${verb} ${group.length} kit choice group${group.length === 1 ? '' : 's'} from ${sourceLabel}. ${remainingOutstanding} non-stat kit choice group${remainingOutstanding === 1 ? '' : 's'} remain.${statNote}${tail}`);
      return 'resolved';
    } finally {
      this._crichtonisResolvingPendingChoice = false;
    }
  }



  async applyStagedCreationKitChoices() {
    const stagedRaw = this.getFlag?.('crichtonis', 'stagedKitChoices') ?? this.flags?.crichtonis?.stagedKitChoices ?? [];
    const staged = Array.isArray(stagedRaw) ? foundry.utils.deepClone(stagedRaw) : [];
    const uuids = [];
    const stagedSelections = [];
    const stagedChoiceKeys = new Set();
    const stagedSourceKeys = new Set();
    const stagedSummaries = [];
    for (const entry of staged) {
      const sourceKey = creationChoiceSourceKey(entry?.sourceKey || '');
      if (sourceKey) stagedSourceKeys.add(sourceKey);
      for (const key of entry?.choiceKeys ?? []) {
        const normalized = normalizeHierarchicalChoiceKey(key);
        if (normalized) stagedChoiceKeys.add(normalized);
      }
      for (const summary of entry?.summary ?? []) {
        const text = String(summary || '').trim();
        if (text) stagedSummaries.push(text);
      }
      for (const selection of entry?.selections ?? []) {
        const normalized = String(selection?.uuid || '').trim().replace(/^(null|undefined)$/i, '');
        if (normalized && !uuids.includes(normalized)) uuids.push(normalized);
        if (normalized) stagedSelections.push({ ...selection, uuid: normalized, sourceLabel: entry?.sourceLabel || '' });
      }
      if (!Array.isArray(entry?.selections)) {
        for (const uuid of entry?.uuids ?? []) {
          const normalized = String(uuid || '').trim().replace(/^(null|undefined)$/i, '');
          if (normalized && !uuids.includes(normalized)) uuids.push(normalized);
        }
      }
    }

    const resolvedChoiceKeys = new Set((this.system.creation?.resolvedKitChoiceKeys ?? []).map(normalizeHierarchicalChoiceKey).filter(Boolean));
    for (const key of stagedChoiceKeys) resolvedChoiceKeys.add(key);
    const resolvedSourceKeys = new Set((this.system.creation?.resolvedKitSources ?? []).map(creationChoiceSourceKey).filter(Boolean));
    for (const key of stagedSourceKeys) resolvedSourceKeys.add(key);

    const currentPending = clone(this.system.creation?.pendingChoices ?? []);
    const nextPending = currentPending.filter(choice => {
      const choiceKey = creationChoiceKey(choice);
      const sourceKey = choiceSourceKey(choice);
      if (stagedChoiceKeys.has(choiceKey) || resolvedChoiceKeys.has(choiceKey)) return false;
      if (sourceKey && stagedSourceKeys.has(sourceKey)) return false;
      return true;
    });
    const currentSummary = Array.isArray(this.system.creation?.resolvedKitChoiceSummary) ? this.system.creation.resolvedKitChoiceSummary : [];
    const completionSelectionKey = creationSelectionKeyForActor(this);
    const completionMarker = {
      selectionKey: completionSelectionKey,
      sourceKeys: Array.from(resolvedSourceKeys).filter(Boolean).sort(),
      choiceKeys: Array.from(resolvedChoiceKeys).filter(Boolean).sort(),
      completedAt: Date.now()
    };
    const update = {
      'system.creation.pendingChoices': nextPending,
      'system.creation.resolvedKitChoiceKeys': completionMarker.choiceKeys,
      'system.creation.resolvedKitSources': completionMarker.sourceKeys,
      'system.creation.resolvedKitChoiceSummary': Array.from(new Set([...currentSummary, ...stagedSummaries])).filter(Boolean).sort(),
      'system.creation.kitResolutionComplete': true,
      'system.creation.kitResolutionSelectionKey': completionSelectionKey,
      'flags.crichtonis.creationKitResolutionComplete': completionMarker
    };
    if (Object.keys(update).length) await this.update(update);

    for (const uuid of uuids) {
      const detail = stagedSelections.find(selection => selection.uuid === uuid) ?? {};
      const isLanguage = String(detail.effectiveType || '').toLowerCase() === 'language';
      let localName = '';
      if (isLanguage && detail.localLanguagePrompt && /local language/i.test(String(detail.optionName || detail.optionLabel || ''))) localName = await promptForLocalLanguageName(detail.optionName || 'Local Language');
      const overrides = isLanguage ? { grantMode: detail.grantMode || 'spokenOnly', nameOverride: localName || undefined, source: detail.sourceLabel || 'Creation kit' } : { source: detail.sourceLabel || 'Creation kit' };
      if (detail.gmApprovalRequired || detail.pendingItemOnSelection) {
        overrides.pendingApproval = true;
        overrides.system = foundry.utils.mergeObject(overrides.system ?? {}, { approvalStatus: 'pending', disabled: true, creationPendingApproval: true, active: false, ...(detail.pendingItemSystem ?? {}) }, { inplace: false });
      }
      if (detail.gmApprovalRequired || detail.pendingItemOnSelection) await postPersistentCrichtonisApprovalRequest(this, { type: 'optionalSelection', label: detail.optionName || detail.optionLabel || detail.sourceLabel || 'Optional WM-approved creation selection', reason: 'Selected optional item remains disabled/pending until GM/Assistant approval.', selectionKey: creationOverrideSelectionKeyForActor(this) });
      if (detail.attachToItemName) {
        overrides.system = { ...(overrides.system ?? {}), attachedTo: detail.attachToItemName, inventoryState: 'installed' };
        overrides.linkToItemName = detail.attachToItemName;
      }
      if (String(detail.choiceType || '').toLowerCase() === 'loaderframeupgrade') {
        overrides.system = { ...(overrides.system ?? {}), attachedTo: detail.attachToItemName || 'Loader Frame', loaderFrameUpgrade: true, inventoryState: 'installed' };
        overrides.linkToItemName = detail.attachToItemName || 'Loader Frame';
      }
      await createEmbeddedItemFromUuid(this, uuid, overrides);
    }

    if (this.unsetFlag) await this.unsetFlag('crichtonis', 'stagedKitChoices');
    else await this.update({ 'flags.crichtonis.stagedKitChoices': [] });

    await this.syncCreationAttributesAndFreeStats?.({ includeItems: true, resetSpent: false });
    await this.refreshGemSockets?.();
    await this.syncDerivedMovement?.();
    if (uuids.length) ui.notifications.info(`${this.name}: applied ${uuids.length} staged kit choice item${uuids.length === 1 ? '' : 's'} to the actor.`);
    else if (staged.length) ui.notifications.info(`${this.name}: applied staged kit resolution state to the actor.`);
    return uuids;
  }

  async clearStagedCreationKitChoices() {
    if (this.unsetFlag) return this.unsetFlag('crichtonis', 'stagedKitChoices');
    return this.update({ 'flags.crichtonis.stagedKitChoices': [] });
  }

  async clearKitItems() {
    const kitItems = this.items.filter(i => i.flags?.crichtonis?.fromKit);
    const totalDerived = kitItems.reduce((acc, item) => {
      const applied = item.flags?.crichtonis?.creationDerivedEffects ?? {};
      acc.dynamicPower += Number(applied.dynamicPower ?? applied.power ?? 0);
      acc.corruption += Number(applied.corruption || 0);
      acc.freeStatPoints += Number(applied.freeStatPoints || 0);
      for (const key of Object.keys(acc.stats)) acc.stats[key] += Number(applied.stats?.[key] || 0);
      for (const key of Object.keys(acc.limbMax)) acc.limbMax[key] += Number(applied.limbMax?.[key] || 0);
      return acc;
    }, { dynamicPower: 0, corruption: 0, freeStatPoints: 0, stats: emptyMods(), limbMax: emptyLimbMaxMods() });
    const update = {};
    if (totalDerived.dynamicPower) update['system.resources.dynamicPower'] = Math.max(0, Number(this.system.resources?.dynamicPower ?? this.system.resources?.power ?? 0) - totalDerived.dynamicPower);
    if (totalDerived.corruption) update['system.resources.corruption'] = Math.max(0, Number(this.system.resources?.corruption || 0) - totalDerived.corruption);
    if (totalDerived.freeStatPoints) update['system.creation.freeStatPoints'] = Math.max(0, Number(this.system.creation?.freeStatPoints || 0) - totalDerived.freeStatPoints);
    for (const [key, value] of Object.entries(totalDerived.stats)) if (Number(value || 0)) update[`system.attributes.${key}`] = Math.max(0, Number(this.system.attributes?.[key] || 0) - Number(value || 0));
    for (const [limbKey, value] of Object.entries(totalDerived.limbMax)) {
      const delta = Number(value || 0);
      if (!delta) continue;
      const limb = this.system.limbs?.[limbKey] ?? {};
      const defaultMax = CREATION_LIMB_DEFAULTS[limbKey] ?? 0;
      const currentMax = Number(limb.max || defaultMax);
      const nextMax = Math.max(defaultMax, currentMax - delta);
      const nextHp = Math.min(Number(limb.hp || currentMax), nextMax);
      update[`system.limbs.${limbKey}.max`] = nextMax;
      update[`system.limbs.${limbKey}.hp`] = Math.max(0, nextHp);
      update[`system.limbs.${limbKey}.wounded`] = Math.max(0, nextHp) * 2 < nextMax;
    }
    update['system.creation.resolvedKitChoiceSummary'] = [];
    update['system.creation.freeStatPoints'] = 0;
    update['system.creation.earnedFreeStatPoints'] = 0;
    update['system.creation.spentStatPoints'] = emptyMods();
    update['system.creation.grantedStatPoints'] = emptyMods();
    update['system.creation.spentGrantedStatPoints'] = emptyMods();
    update['system.creation.kitResolutionComplete'] = false;
    update['system.creation.kitResolutionSelectionKey'] = '';
    update['flags.crichtonis.creationKitResolutionComplete'] = null;
    update['system.creation.resolvedKitSources'] = [];
    update['system.creation.resolvedKitChoiceKeys'] = [];
    if (Object.keys(update).length) await this.update(update);
    const ids = kitItems.map(i => i.id);
    if (ids.length) await this.deleteEmbeddedDocuments('Item', ids);
  }

  async promptIconicGearActivation() {
    const iconic = this.items.filter(i => i.system?.finalizationActivationPrompt || (i.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('iconic-worn-kit-item'));
    if (!iconic.length) return true;
    const wornByDefault = [];
    const promptItems = [];
    for (const item of iconic) {
      if (item.system?.equipped || item.system?.activeSocketedEffects) continue;
      const text = `${item.name} ${(item.system?.choiceTags ?? []).join(' ')}`.toLowerCase();
      if (/gem-affixed clothing|crown|diadem|star metal alloy suit|mantled/.test(text) && !/wand/.test(text)) wornByDefault.push(item);
      else promptItems.push(item);
    }
    for (const item of wornByDefault) await item.update({ 'system.equipped': true, 'system.activeSocketedEffects': true, 'system.inventoryState': item.system?.inventoryState || 'worn' });
    if (promptItems.length) {
      const list = promptItems.map(i => `<li>${foundry.utils.escapeHTML(i.name)}</li>`).join('');
      const confirm = await CricDialogV2.confirm({
        window: { title: 'Ready Optional Gem-Bearing Gear?' },
        content: `<p>The following handheld or optional starting items can be equipped/activated now. Activate them only if they are held, worn, or ready; their Gem effects and corruption will count while active.</p><ul>${list}</ul>`,
        modal: true,
        rejectClose: false
      }).catch(() => false);
      if (confirm) for (const item of promptItems) await item.update({ 'system.equipped': true, 'system.activeSocketedEffects': true, 'system.inventoryState': item.system?.inventoryState || 'readied' });
    }
    await this.refreshGemSockets?.();
    return true;
  }

  async finalizeCreation({ force = false } = {}) {
    if (!isCreationKitResolutionTrusted(this)) await this.ensureCreationChoiceCoverage?.();
    else {
      const current = choicesExcludingResolvedSources(this, clone(this.system.creation?.pendingChoices ?? []));
      if (!sameCreationChoiceKeySet(current, this.system.creation?.pendingChoices ?? [])) await this.update({ 'system.creation.pendingChoices': current });
    }
    const syncState = await this.syncCreationAttributesAndFreeStats?.({ includeItems: true, resetSpent: false });
    const blockers = this.getBuildWarnings({ blockingOnly: true });
    if (!force && blockers.length) {
      const overrideBlockers = blockers.filter(isOverridableCreationBlocker);
      const hardBlockers = blockers.filter(b => !isOverridableCreationBlocker(b));
      if (overrideBlockers.length && !hardBlockers.length && canApproveCrichtonisCreationOverride(game.user)) {
        const list = overrideBlockers.map(b => `<li>${foundry.utils.escapeHTML(b.replace(/^GM\/Assistant override required:\s*/i, ''))}</li>`).join('');
        const confirm = await CricDialogV2.confirm({
          window: { title: 'Approve Crichtonis Creation Override?' },
          content: `<p>This build has rules that require GM/Assistant approval before finalization:</p><ul>${list}</ul><p>Approve this exception and finalize now?</p>`,
          modal: true,
          rejectClose: false
        });
        if (!confirm) return false;
        await this.setFlag('crichtonis', 'creationOverrideApproval', { key: creationOverrideSelectionKeyForActor(this), approvedBy: game.user?.id || '', approvedByName: game.user?.name || '', approvedAt: new Date().toISOString(), blockers: overrideBlockers });
        if (this.unsetFlag) await this.unsetFlag('crichtonis', 'optionalApprovalRequests');
      } else {
        if (overrideBlockers.length && !canApproveCrichtonisCreationOverride(game.user)) {
          const approvers = game.users?.filter?.(u => u.active && canApproveCrichtonisCreationOverride(u)).map(u => u.id) ?? [];
          if (approvers.length) await ChatMessage.create({ whisper: approvers, content: `<p><strong>${foundry.utils.escapeHTML(this.name)}</strong> needs Crichtonis creation override approval:</p><ul>${overrideBlockers.map(b => `<li>${foundry.utils.escapeHTML(b)}</li>`).join('')}</ul>` });
        }
        ui.notifications.warn(blockers.join(' | '));
        return false;
      }
    }
    await this.ensureBrokenTradeTalkLanguage?.();
    await this.promptIconicGearActivation?.();
    const finalAttributes = syncState?.attributes ?? this.system.creation?.finalAttributes ?? this.system.attributes ?? emptyMods();
    const finalizeUpdate = { 'system.creation.finalized': true, 'system.creation.finalAttributes': finalAttributes };
    for (const key of Object.keys(emptyMods())) finalizeUpdate[`system.attributes.${key}`] = Math.max(0, Number(finalAttributes?.[key] ?? this.system.attributes?.[key] ?? 3));
    await this.update(finalizeUpdate);
    ui.notifications.info(`${this.name}: creation finalized.`);
    return true;
  }

  async reopenCreation() {
    await this.update({ 'system.creation.finalized': false });
    ui.notifications.info(`${this.name}: creation reopened.`);
  }

  async _ensureCondition(name) {
    const key = String(name || '').toLowerCase();
    const statusId = {
      starvation: 'crichtonis.starving',
      starving: 'crichtonis.starving',
      dehydration: 'crichtonis.dehydrated',
      dehydrated: 'crichtonis.dehydrated',
      dysentery: 'crichtonis.dysentery',
      gangrene: 'crichtonis.gangrene',
      frostbite: 'crichtonis.frostbite',
      burned: 'crichtonis.burned',
      burning: 'crichtonis.on-fire',
      irradiated: 'crichtonis.irradiated'
    }[key] || key;
    return CrichtonisConditionEngine.apply(this, statusId, { source: 'automation' });
  }
  async consumeRation() {
    const rationItem = this.getConsumableItems('ration').sort((a, b) => String(a.name).localeCompare(String(b.name)))[0];
    if (!rationItem) return ui.notifications.warn(`${this.name} has no rations remaining.`);
    const qty = Math.max(0, Number(rationItem.system?.quantity || 0) - 1);
    await rationItem.update({ 'system.quantity': qty });
    await this.update({ 'system.survival.daysWithoutFood': 0 });
    await this.syncConsumableResources();
    ui.notifications.info(`${this.name} consumes a ration.`);
  }

  async consumeWater() {
    const waterItem = this.getConsumableItems('water').sort((a, b) => String(a.name).localeCompare(String(b.name)))[0];
    if (!waterItem) return ui.notifications.warn(`${this.name} has no water remaining.`);
    const qty = Math.max(0, Number(waterItem.system?.quantity || 0) - 1);
    await waterItem.update({ 'system.quantity': qty });
    await this.update({ 'system.survival.daysWithoutWater': 0 });
    await this.syncConsumableResources();
    ui.notifications.info(`${this.name} drinks enough water for the day.`);
  }

  async advanceDay({ consume = true, skipDamage = false, postChat = true } = {}) {
    const updates = {};
    let foodDays = Number(this.system.survival.daysWithoutFood || 0);
    let waterDays = Number(this.system.survival.daysWithoutWater || 0);
    const rationItem = this.getConsumableItems('ration').sort((a, b) => String(a.name).localeCompare(String(b.name)))[0];
    const waterItem = this.getConsumableItems('water').sort((a, b) => String(a.name).localeCompare(String(b.name)))[0];
    const foodParts = [];
    const waterParts = [];
    let torsoDamage = 0;

    if (consume && rationItem) {
      await rationItem.update({ 'system.quantity': Math.max(0, Number(rationItem.system?.quantity || 0) - 1) });
      foodDays = 0;
      updates['system.survival.daysWithoutFood'] = 0;
      foodParts.push(`Consumed ${foundry.utils.escapeHTML(rationItem.name)}.`);
    } else {
      foodDays += 1;
      updates['system.survival.daysWithoutFood'] = foodDays;
      await this._ensureCondition('Starvation');
      const starvation = flipCoins(foodDays);
      const failures = starvation.flips.filter(f => !f).length;
      if (!skipDamage && failures) torsoDamage += failures;
      foodParts.push(`Starvation: ${foodDays} flip(s): ${formatFlips(starvation.flips)}; failures ${failures}${skipDamage ? ' (damage skipped by WM override)' : ''}.`);
    }

    if (consume && waterItem) {
      await waterItem.update({ 'system.quantity': Math.max(0, Number(waterItem.system?.quantity || 0) - 1) });
      waterDays = 0;
      updates['system.survival.daysWithoutWater'] = 0;
      waterParts.push(`Consumed ${foundry.utils.escapeHTML(waterItem.name)}.`);
    } else {
      waterDays += 1;
      updates['system.survival.daysWithoutWater'] = waterDays;
      await this._ensureCondition('Dehydration');
      const dehydration = flipCoins(waterDays * 2);
      const failures = dehydration.flips.filter(f => !f).length;
      if (!skipDamage && failures) torsoDamage += failures;
      waterParts.push(`Dehydration: ${waterDays * 2} flip(s): ${formatFlips(dehydration.flips)}; failures ${failures}${skipDamage ? ' (damage skipped by WM override)' : ''}.`);
    }

    await this.update(updates);
    if (torsoDamage > 0) await this.applyDamageToLimb('torso', torsoDamage, { damageType: 'survival', ignoreArmor: true });
    await this.syncConsumableResources();
    await CrichtonisConditionEngine.advanceClocks(this, { steps: 1, source: 'daily upkeep' });
    if (postChat) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(this.name)} Daily Survival</h3><p>${foodParts.join('<br/>')}</p><p>${waterParts.join('<br/>')}</p><p><strong>Torso damage:</strong> ${torsoDamage}</p><p class="hint">Health, Damage, and Illnesses, pp. 170-171: starvation flips 1 coin per day since ration; dehydration flips 2 coins per day since water; each failed flip deals 1 torso damage.</p></div>` });
    }
  }

  async clearTemporaryCombatState() {
    await this.update({ 'system.combat.cover': 0, 'system.combat.skipNextTurn': false, 'system.combat.actionLockedUntilTurn': '' });
    await this.unsetFlag?.('crichtonis', 'coverState');
    ui.notifications.info(`${this.name}: dodge and cover state cleared.`);
  }

  async clearDodgeCover() {
    await this.update({ 'system.combat.cover': 0 });
    await this.unsetFlag?.('crichtonis', 'coverState');
    ui.notifications.info(`${this.name}: cover cleared.`);
  }

  async setTravelAsset(itemId) {
    const item = this.items.get(itemId);
    if (!item || !['mount', 'vehicle'].includes(item.type)) return;
    await this.update({ 'system.travel.activeMountVehicleId': item.id, 'system.travel.activeMountVehicleName': item.name });
    await this.syncDerivedMovement();
    await CrichtonisConditionEngine.apply(this, 'crichtonis.mounted', { source: 'travel' });
    const tags = [item.name, item.system?.subtype, item.system?.bonuses, ...(item.system?.choiceTags ?? [])].filter(Boolean).join(' ').toLowerCase();
    if (/fly|glider|air|aether|wing/.test(tags)) await CrichtonisConditionEngine.apply(this, 'crichtonis.airborne', { source: 'travel' });
    ui.notifications.info(this.name + ' is now using ' + item.name + '. Effective speed: ' + (this.system.movement?.effectiveSpeed ?? this.system.movement?.speed) + '.');
  }

  async clearTravelAsset() {
    await this.update({ 'system.travel.activeMountVehicleId': '', 'system.travel.activeMountVehicleName': '' });
    await this.syncDerivedMovement();
    await CrichtonisConditionEngine.remove(this, 'crichtonis.mounted');
    await CrichtonisConditionEngine.remove(this, 'crichtonis.airborne');
    ui.notifications.info(this.name + ': travel mount/vehicle cleared.');
  }
  async rollTravelAction(itemId, mode = 'maneuver') {
    const item = this.items.get(itemId ?? this.system.travel.activeMountVehicleId);
    if (!item) return ui.notifications.warn('No active mount or vehicle is set.');

    let attribute = 'precision';
    let skillName = 'Driving';
    let difficulty = mode === 'hard' ? 4 : 2;
    if (item.type === 'mount') {
      attribute = 'mind';
      skillName = 'Animal Husbandry';
    }
    const skill = (this.system.skills ?? []).find(s => s.name?.toLowerCase() === skillName.toLowerCase() || s.name?.toLowerCase() === skillName.replace(' ', '').toLowerCase());
    const rank = Number(skill?.rank || 0);
    return this.rollAttribute(attribute, { difficulty, skillRank: rank, label: `${mode === 'hard' ? 'Hard' : 'Travel'} ${item.type === 'mount' ? 'mount' : 'vehicle'} action: ${item.name}` });
  }

  async rollCraftCheck() {
    const skill = (this.system.skills ?? []).find(s => ['machinist', 'archaeology'].includes(String(s.name).toLowerCase()));
    ui.notifications.info('Crafting project tracker is marked in development for a future release. Use this check as a WasteMaster-controlled reference roll.');
    return this.rollAttribute('mind', { difficulty: 3, skillRank: Number(skill?.rank || 0), label: 'Crafting and Gear Work', context: { type: 'craft', tags: ['craft', 'gear work', 'tool', 'material'] } });
  }

  async openAttackDialog(itemId) {
    const item = this.items.get(itemId);
    if (!item) return ui.notifications.warn('Attack item not found.');
    const target = Array.from(game.user.targets).at(0)?.actor ?? null;
    const limbDefs = Array.isArray(CRIC_LIMB_TARGETS) ? CRIC_LIMB_TARGETS : [
      { id: 'head', label: 'Head' },
      { id: 'torso', label: 'Torso / Core' },
      { id: 'leftArm', label: 'Left Arm' },
      { id: 'rightArm', label: 'Right Arm' },
      { id: 'leftLeg', label: 'Left Leg' },
      { id: 'rightLeg', label: 'Right Leg' }
    ];
    const rawAllowed = Array.isArray(item.system?.allowedLimbTargets) && item.system.allowedLimbTargets.length
      ? item.system.allowedLimbTargets
      : (Array.isArray(item.system?.combatProfile?.allowedLimbs) && item.system.combatProfile.allowedLimbs.length
        ? item.system.combatProfile.allowedLimbs
        : String(item.system?.allowedLimbTargets ?? item.system?.combatProfile?.allowedLimbs ?? '').split(/[,;|]/));
    const allowed = rawAllowed.map((entry) => String(entry ?? '').trim()).filter(Boolean);
    const allowedKeys = allowed.length ? new Set(allowed) : new Set(limbDefs.map((limb) => limb.id));
    const requestedDefault = item.system?.defaultLimbTarget || item.system?.combatProfile?.targetLimb;
    const defaultLimb = allowedKeys.has(requestedDefault)
      ? requestedDefault
      : (allowedKeys.has('torso') ? 'torso' : Array.from(allowedKeys).at(0) ?? 'torso');
    const calledShotEligible = item.system?.calledShotEligible === true || item.system?.combatProfile?.allowCalledShots === true || (item.type === 'weapon' && item.system?.calledShotEligible !== false);
    const limbOptions = limbDefs
      .filter((limb) => allowedKeys.has(limb.id))
      .map((limb) => `<option value="${limb.id}" ${limb.id === defaultLimb ? 'selected' : ''}>${limb.label}</option>`)
      .join('');
    const attackTypes = Array.isArray(item.system?.attackTypes) && item.system.attackTypes.length ? item.system.attackTypes.join(', ') : (item.system?.combatProfile?.attackType ?? '');
    const damageTypes = Array.isArray(item.system?.damageTypes) && item.system.damageTypes.length ? item.system.damageTypes.join(', ') : (Array.isArray(item.system?.combatProfile?.damageTypes) && item.system.combatProfile.damageTypes.length ? item.system.combatProfile.damageTypes.join(', ') : (item.system?.damageType ?? item.system?.combatProfile?.damageType ?? ''));
    const targetClass = item.system?.targetClass || item.system?.combatProfile?.targetClass || item.system?.automation?.targetClass || item.system?.activation?.target || '';
    const mechanicsLine = [attackTypes, damageTypes, targetClass].filter(Boolean).join(' | ');
    const content = `
      <form class="crichtonis-dialog">
        <p><strong>${item.name}</strong>${target ? ` vs ${target.name}` : ' (no token targeted)'}</p>
        ${mechanicsLine ? `<p class="hint">${mechanicsLine}</p>` : ''}
        <label><input type="checkbox" name="calledShot" ${calledShotEligible ? '' : 'disabled'}> Called shot${calledShotEligible ? '' : ' unavailable for this item'}</label>
        <label>Target limb
          <select name="limb">${limbOptions}</select>
        </label>
        <p class="hint">Defense is selected by the defender or WasteMaster after the attack roll: Dodge, Block, Mitigate, or No Defense.</p>
      </form>`;
    const result = await new Promise((resolve) => {
      showCricDialog({
        title: `Attack: ${item.name}`,
        content,
        buttons: {
          roll: {
            label: 'Roll Attack',
            callback: (html) => {
              const form = html[0]?.querySelector('form');
              resolve({
                calledShot: calledShotEligible && !!form?.calledShot?.checked,
                limb: form?.limb?.value || defaultLimb,
                defense: 'prompt'
              });
            }
          },
          cancel: { label: 'Cancel', callback: () => resolve(null) }
        },
        default: 'roll',
        close: () => resolve(null)
      });
    });
    if (!result) return null;
    return this.rollWeapon(item.id, { ...result, targetActor: target });
  }

  async applyDamageToLimb(limbKey, damage, options = {}) {
    return CrichtonisCombatService.applyDamage(this, limbKey, damage, options);
  }

  async restoreLimbHealth(limbKey, amount = null) {
    const limb = foundry.utils.getProperty(this.system, 'limbs.' + limbKey);
    if (!limb) return;
    const max = Math.max(0, Number(limb.max || 0));
    const nextHp = amount == null ? max : Math.min(max, Math.max(0, Number(limb.hp || 0) + Number(amount || 0)));
    const wounded = nextHp * 2 < max;
    await this.update({ ['system.limbs.' + limbKey + '.hp']: nextHp, ['system.limbs.' + limbKey + '.wounded']: wounded });
    await CrichtonisConditionEngine.syncWound(this, limbKey, wounded);
  }

  async restoreAllLimbHealth() {
    const updates = {};
    for (const limbKey of ['head', 'leftArm', 'rightArm', 'torso', 'leftLeg', 'rightLeg', 'handsFeet', 'leftHand', 'rightHand', 'leftFoot', 'rightFoot']) {
      const limb = foundry.utils.getProperty(this.system, 'limbs.' + limbKey);
      if (!limb) continue;
      const max = Math.max(0, Number(limb.max || 0));
      updates['system.limbs.' + limbKey + '.hp'] = max;
      updates['system.limbs.' + limbKey + '.wounded'] = false;
    }
    if (Object.keys(updates).length) await this.update(updates);
    for (const limbKey of ['head', 'leftArm', 'rightArm', 'torso', 'leftLeg', 'rightLeg', 'handsFeet', 'leftHand', 'rightHand', 'leftFoot', 'rightFoot']) await CrichtonisConditionEngine.syncWound(this, limbKey, false);
  }

  async rollWeapon(itemId, { calledShot = false, limb = 'torso', defense = 'none', targetActor = null } = {}) {
    const item = this.items.get(itemId);
    if (!item) return ui.notifications.warn('That Crichtonis weapon could not be found.');
    return CrichtonisCombatService.resolveWeaponAttack(this, item, { calledShot, limb, defense, targetActor });
  }

  async syncDerivedMovement() {
    const updates = CrichtonisMovementService.buildDerivedUpdates(this);
    await this.update(updates, { crichtonisDerived: true });
    await CrichtonisConditionEngine.syncEncumbrance(this);
    return updates;
  }

  async syncAllWounds() {
    for (const limbKey of ['head', 'leftArm', 'rightArm', 'torso', 'leftLeg', 'rightLeg', 'handsFeet', 'leftHand', 'rightHand', 'leftFoot', 'rightFoot']) {
      const limb = foundry.utils.getProperty(this.system, 'limbs.' + limbKey);
      if (!limb) continue;
      const wounded = Number(limb.hp || 0) * 2 < Number(limb.max || 0);
      await CrichtonisConditionEngine.syncWound(this, limbKey, wounded);
    }
  }

  getCurrency() {
    return normalizeCurrency(this.system.resources ?? {});
  }

  async updateCurrency(currency = {}) {
    const next = normalizeCurrency({ currency: { ...this.getCurrency(), ...currency } });
    return this.update({ 'system.resources.currency': next, 'system.resources.tc': next.tc });
  }

  async socketGem(hostItemId, gemItemId) {
    return CrichtonisGemSocketManager.socket(this, hostItemId, gemItemId);
  }

  async unsocketGem(hostItemId, gemItemId) {
    return CrichtonisGemSocketManager.unsocket(this, hostItemId, gemItemId);
  }

  async refreshGemSockets(hostItemId = '') {
    return CrichtonisGemSocketManager.refresh(this, hostItemId);
  }


  async addGemSlot(hostItemId, slotType = 'universal') {
    return CrichtonisGemWorkbenchService.addGemSlot(this, hostItemId, { slotType });
  }

  async repairGem(gemItemId, amount = 1) {
    return CrichtonisGemWorkbenchService.repairGem(this, gemItemId, { amount });
  }

  async combineTinyGems() {
    const gems = this.items.filter(i => i.type === 'gem' && String(i.system?.gemSize || i.system?.size || '').toLowerCase().includes('tiny'));
    if (gems.length < 2) return ui.notifications.warn(`${this.name} needs at least two tiny gems to combine.`);
    return CrichtonisGemWorkbenchService.combineGems(this, gems.map(g => g.id));
  }

  async runOracleManifestationWorkflow(item) {
    if (!item) return null;
    const content = `<div class="cric-chat-card"><h3>Oracle Manifestation Request</h3><p>${foundry.utils.escapeHTML(this.name)} requests a WasteMaster-approved manifestation. Choose or attach a thematically appropriate tier-1 Oracle psy power, or adjudicate a divine manifestation. Near temples or sacred sites, amplify scale, reliability, or clarity.</p><p><button data-action="requestOracleManifestation">Request WM-assigned manifestation</button> <button data-action="approveOracleManifestation">GM/Assistant: Approve and attach</button> <button data-action="rejectOracleManifestation">GM/Assistant: Reject</button> <button data-action="attachApprovedPsyPower">Attach approved psy power</button> <button data-action="toggleSacredSiteAmplification">Mark sacred-site amplification</button></p></div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content, flags: { crichtonis: { oracleManifestationWorkflow: true, actorUuid: this.uuid, itemUuid: item.uuid } } });
    await postPersistentCrichtonisApprovalRequest(this, { type: 'oracleManifestation', label: 'Oracle Manifestation', reason: 'Oracle manifestations are chosen/approved by the WasteMaster.', itemUuid: item.uuid });
    return true;
  }

  async attachApprovedPsyPowerToOracle(powerUuid, { source = 'Oracle Manifestation', pending = false, sacredSiteAmplification = false, sacredSiteNotes = '' } = {}) {
    if (!powerUuid) return null;
    const overrides = { source, system: { oracleManifestation: true, creationSearchable: false, approvalStatus: pending ? 'pending' : 'approved', disabled: !!pending, creationPendingApproval: !!pending, oracleSacredSiteAmplification: !!sacredSiteAmplification, oracleSacredSiteNotes: sacredSiteNotes || '' } };
    if (pending) {
      overrides.pendingApproval = true;
      overrides.system.active = false;
    }
    return createEmbeddedItemFromUuid(this, powerUuid, overrides);
  }

  async runCraftingWorkflow(item) {
    if (!item) return null;
    const fields = item.system?.craftingPromptFields ?? ['source item','consumed materials','difficulty/successes','time','resulting item or socket change'];
    const html = `<form class="cric-crafting-prompt">${fields.map((f, i) => `<label>${foundry.utils.escapeHTML(f)}<input type="text" name="field${i}" /></label>`).join('')}</form>`;
    const result = await CricDialogV2.prompt({
      window: { title: `${item.name}: Crafting Plan` },
      content: html,
      ok: { label: 'Post Crafting Plan', callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
      rejectClose: false
    }).catch(() => null);
    if (!result) return null;
    const rows = fields.map((f, i) => `<li><strong>${foundry.utils.escapeHTML(f)}:</strong> ${foundry.utils.escapeHTML(result[`field${i}`] || '')}</li>`).join('');
    const content = `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(item.name)} Crafting Plan</h3><ul>${rows}</ul><p class="hint">Validation requires a source item, consumed materials, and a numeric difficulty/success target. Final creation remains manual; the GM/Assistant GM must remove consumed materials before adding any crafted result.</p><p><button data-action="createCraftingDraft">GM/Assistant: Validate and Create Draft Item</button></p></div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content, flags: { crichtonis: { craftingWorkflow: true, actorUuid: this.uuid, itemUuid: item.uuid, result, fields } } });
    await postPersistentCrichtonisApprovalRequest(this, { type: 'craftingPlan', label: `${item.name} crafting plan`, reason: 'Review the shared plan and create the draft resulting item/socket change if approved.', itemUuid: item.uuid, result, fields });
    if (canApproveCrichtonisCreationOverride(game.user)) {
      const create = await CricDialogV2.confirm({ window: { title: 'Create Draft Item from Crafting Plan?' }, content: `${content}<p>Create a new draft item sheet populated with these notes?</p>`, modal: false, rejectClose: false }).catch(() => false);
      if (create) {
        const [created] = await this.createEmbeddedDocuments('Item', [{ name: result.field4 || `Draft: ${item.name} Result`, type: 'gear', img: item.img, system: { description: content, notes: 'Draft item created from semi-automated crafting prompt. Review and finalize fields.', category: 'crafted-draft', itemClass: 'gear', selectionGroup: 'gear', choiceTags: ['crafted','draft'], creationSearchable: false, creationSearchableScope: 'gmReferenceOnly' } }]);
        created?.sheet?.render?.(true);
      }
    }
    return result;
  }

  async approvePsychshowPsyUpgrade(itemId, successorUuid, { threshold = 0, requestId = '' } = {}) {
    const current = this.items.get(itemId);
    if (!current || current.type !== 'psypower' || !successorUuid) return null;
    const successor = await fromUuid(successorUuid).catch(() => null);
    if (!successor) return null;
    const existing = this.items.find(i => i.type === 'psypower' && (i.uuid === successorUuid || i.name === successor.name));
    const nextItem = existing || await createEmbeddedItemFromUuid(this, successorUuid, { source: 'Psychshow corruption advancement', system: { fromPsychshowAdvancement: true } });
    const history = Array.isArray(current.system?.progression?.upgradeHistory) ? foundry.utils.deepClone(current.system.progression.upgradeHistory) : [];
    history.push({ threshold, fromItemId: current.id, fromName: current.name, advancedTo: nextItem?.uuid || successorUuid, advancedToName: nextItem?.name || successor.name, approvedBy: game.user?.id || '', approvedAt: new Date().toISOString() });
    await current.update({ 'system.progression.advanced': true, 'system.progression.advancedTo': nextItem?.uuid || successorUuid, 'system.progression.advancedToName': nextItem?.name || successor.name, 'system.progression.upgradeHistory': history });
    if (requestId) await this.updatePersistentApprovalRequest({ id: requestId }, 'applied', { fromItemId: current.id, successorUuid: nextItem?.uuid || successorUuid });
    if (threshold > 0) await this.setFlag?.('crichtonis', 'psychshowPsyUpgradeThreshold', Math.max(Number(this.getFlag?.('crichtonis', 'psychshowPsyUpgradeThreshold') || 0), Number(threshold || 0)));
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<div class="cric-chat-card"><h3>Psychshow Psy Power Advanced</h3><p>${foundry.utils.escapeHTML(current.name)} remains available as a lower-tier ability and is marked advanced to ${foundry.utils.escapeHTML(nextItem?.name || successor.name)}.</p></div>` });
    return nextItem;
  }

  async payItemActivationCost(item) {
    if (!item) return true;
    if (isPendingOrDisabledItem(item)) {
      ui.notifications?.warn?.(`${item.name} is pending approval or disabled and cannot pay activation costs.`);
      return false;
    }
    const system = item.system ?? {};
    const profile = system.combatProfile ?? {};
    const auto = system.automation ?? {};
    const text = [profile.resourceCost, auto.resourceCost, system.activation?.cost, item.type === 'psypower' && system.corruptionCost ? `${system.corruptionCost} corruption` : '']
      .filter(Boolean).join('; ');
    let corruption = Number(system.corruptionCost || 0);
    const match = String(text).match(/(\d+(?:\.\d+)?)\s*(?:corruption|corr)/i);
    if (match) corruption += Number(match[1]);
    if (corruption > 0) {
      const current = Number(this.system.resources?.corruption || 0);
      await this.update({ 'system.resources.corruption': current + corruption });
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<div class="cric-chat-card"><h3>Resource Cost Paid</h3><p>${foundry.utils.escapeHTML(this.name)} gains <strong>${corruption}</strong> corruption to use ${foundry.utils.escapeHTML(item.name)}.</p></div>` });
    }
    return true;
  }

  async startConcentration(item) {
    const profile = item?.system?.combatProfile ?? {};
    const auto = item?.system?.automation ?? {};
    if (!(profile.requiresConcentration || auto.requiresConcentration)) return null;
    const existing = this.effects.filter(e => e.flags?.crichtonis?.concentration);
    if (existing.length) await this.deleteEmbeddedDocuments('ActiveEffect', existing.map(e => e.id));
    const [effect] = await this.createEmbeddedDocuments('ActiveEffect', [{
      name: `Concentrating: ${item.name}`,
      img: item.img,
      origin: item.uuid,
      disabled: false,
      duration: {},
      changes: [],
      flags: { crichtonis: { concentration: true, itemId: item.id, itemName: item.name, sustain: profile.sustain || auto.sustain || '', duration: profile.duration || auto.duration || '' } }
    }]);
    return effect;
  }

  async endConcentration() {
    const existing = this.effects.filter(e => e.flags?.crichtonis?.concentration);
    if (existing.length) await this.deleteEmbeddedDocuments('ActiveEffect', existing.map(e => e.id));
    return existing.length;
  }

  async advanceConditionClocks() {
    return CrichtonisConditionEngine.advanceClocks(this, { steps: 1, source: 'manual' });
  }

  async resolveConditionClock(clockId) {
    return CrichtonisConditionEngine.resolveClock(this, clockId);
  }

  async installMountModule(moduleItemId, hostId = '') {
    const moduleItem = this.items.get(moduleItemId);
    if (!moduleItem || moduleItem.type !== 'mountModule') return ui.notifications.warn('Choose a mount module to install.');
    const host = hostId ? this.items.get(hostId) : (this.items.get(this.system.travel?.activeMountVehicleId || '') ?? this.items.find(i => ['mount', 'vehicle'].includes(i.type)));
    if (!host || !['mount', 'vehicle'].includes(host.type)) return ui.notifications.warn('Set or own a mount/vehicle before installing a module.');
    const installed = Array.isArray(host.system?.installedModules) ? [...host.system.installedModules] : [];
    if (installed.includes(moduleItem.name)) return ui.notifications.info(`${moduleItem.name} is already installed on ${host.name}.`);
    const slots = Math.max(0, Number(host.system?.moduleSlots || 0));
    if (slots && installed.length >= slots) return ui.notifications.warn(`${host.name} has no open module slots.`);
    installed.push(moduleItem.name);
    const updates = { 'system.installedModules': installed };
    const speedBonus = String(moduleItem.system?.module?.speedBonus || '').match(/-?\d+/)?.[0];
    const capacityBonus = String(moduleItem.system?.module?.capacityBonus || '').match(/-?\d+/)?.[0];
    if (speedBonus && /^\d+$/.test(String(host.system?.speed || ''))) updates['system.speed'] = String(Number(host.system.speed) + Number(speedBonus));
    if (capacityBonus && /^\d+$/.test(String(host.system?.capacity || ''))) updates['system.capacity'] = String(Number(host.system.capacity) + Number(capacityBonus));
    updates['system.bonuses'] = [host.system?.bonuses, `${moduleItem.name}: speed ${moduleItem.system?.module?.speedBonus || '0'}, capacity ${moduleItem.system?.module?.capacityBonus || '0'}, component HP ${moduleItem.system?.module?.componentHp || moduleItem.system?.module?.componentHpBonus || '0'}`].filter(Boolean).join('\n');
    await host.update(updates);
    const actionGrants = Array.isArray(moduleItem.system?.module?.actionGrants) ? moduleItem.system.module.actionGrants : [];
    for (const actionName of actionGrants.filter(Boolean)) {
      if (!this.items.find(i => i.type === 'action' && i.name === actionName)) await this.createEmbeddedDocuments('Item', [{ name: actionName, type: 'action', img: moduleItem.img, system: { description: `Granted by installed module ${moduleItem.name}.`, category: 'mount-module-action', activation: moduleItem.system?.activation ?? {}, automation: moduleItem.system?.automation ?? {} } }]);
    }
    await this.syncDerivedMovement?.();
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<div class="cric-chat-card"><h3>Module Installed</h3><p>${foundry.utils.escapeHTML(moduleItem.name)} installed on ${foundry.utils.escapeHTML(host.name)}.</p></div>` });
    return host;
  }

  async installSpellbrand(spellbrandId, hostItemId = '') {
    const spellbrand = this.items.get(spellbrandId);
    if (!spellbrand || spellbrand.type !== 'spellbrand') return ui.notifications.warn('Choose a spellbrand item to install.');
    const slotType = String(spellbrand.system?.spellbrand?.slotType || '').toLowerCase();
    const host = hostItemId ? this.items.get(hostItemId) : this.items.find(i => Number(i.system?.engravingSlots || 0) > (Array.isArray(i.system?.embeddedSpellbrands) ? i.system.embeddedSpellbrands.length : 0));
    if (!host && ['body', 'flesh', 'skin'].includes(slotType)) {
      await spellbrand.update({ 'system.spellbrand.installedHostId': this.id, 'system.spellbrand.installedHostName': this.name, 'system.spellbrand.installed': true });
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<div class="cric-chat-card"><h3>Body Spellbrand Installed</h3><p>${foundry.utils.escapeHTML(spellbrand.name)} is recorded on ${foundry.utils.escapeHTML(this.name)} as a body/flesh engraving.</p></div>` });
      return spellbrand;
    }
    if (!host) return ui.notifications.warn('No item with an open engraving/body/grip slot was found.');
    const embedded = Array.isArray(host.system?.embeddedSpellbrands) ? foundry.utils.deepClone(host.system.embeddedSpellbrands) : [];
    const slots = Math.max(0, Number(host.system?.engravingSlots || 0));
    if (slots && embedded.length >= slots) return ui.notifications.warn(`${host.name} has no open spellbrand engraving slots.`);
    embedded.push({ id: spellbrand.id, name: spellbrand.name, slotType: spellbrand.system?.spellbrand?.slotType || 'grip', automation: spellbrand.system?.automation ?? {}, combatProfile: spellbrand.system?.combatProfile ?? {} });
    await host.update({ 'system.embeddedSpellbrands': embedded });
    await spellbrand.update({ 'system.spellbrand.installedHostId': host.id, 'system.spellbrand.installedHostName': host.name });
    ui.notifications.info(`${spellbrand.name} engraved/installed on ${host.name}.`);
    return host;
  }

  async usePrintPlate(printPlateId) {
    const plate = this.items.get(printPlateId);
    if (!plate || plate.type !== 'printPlate') return ui.notifications.warn('Choose a print plate.');
    const uses = Math.max(0, Number(plate.system?.printPlate?.uses ?? plate.system?.quantity ?? 1));
    if (uses <= 0) return ui.notifications.warn(`${plate.name} has already been used.`);
    await plate.update({ 'system.printPlate.uses': uses - 1, 'system.printPlate.consumed': uses - 1 <= 0, 'system.quantity': Math.max(0, Number(plate.system?.quantity || uses) - 1) });
    if (game.crichtonis?.combat?.resolveAutomatedAction && (plate.system?.combatProfile?.enabled || plate.system?.automation?.enabled)) return game.crichtonis.combat.resolveAutomatedAction(this, plate);
    ui.notifications.info(`${plate.name} triggered. Remaining uses: ${uses - 1}.`);
    return plate;
  }

  async bondSynapsearm(itemId) {
    const item = this.items.get(itemId);
    if (!item || item.type !== 'synapsearm') return ui.notifications.warn('Choose a synapsearm.');
    await item.update({ 'system.synapsearm.bondedActorId': this.id, 'system.synapsearm.bondedActorName': this.name });
    ui.notifications.info(`${item.name} is now bonded to ${this.name}.`);
    return item;
  }

  async installSynapseRailComponent(componentId, synapsearmId = '') {
    const component = this.items.get(componentId);
    const synapsearm = synapsearmId ? this.items.get(synapsearmId) : this.items.find(i => i.type === 'synapsearm');
    if (!component || !synapsearm) return ui.notifications.warn('Choose a component and an owned synapsearm.');
    const installed = Array.isArray(synapsearm.system?.synapsearm?.installedRailComponents) ? foundry.utils.deepClone(synapsearm.system.synapsearm.installedRailComponents) : [];
    const slots = Math.max(0, Number(synapsearm.system?.synapsearm?.railSlots || 0));
    if (slots && installed.length >= slots) return ui.notifications.warn(`${synapsearm.name} has no open rail slots.`);
    installed.push({ id: component.id, name: component.name, type: component.type });
    await synapsearm.update({ 'system.synapsearm.installedRailComponents': installed });
    ui.notifications.info(`${component.name} installed on ${synapsearm.name}.`);
    return synapsearm;
  }
  getAmmoItems() {
    return this.items.filter(i => i.type === 'ammo');
  }

  getLinkedAmmoForWeapon(weapon) {
    if (!weapon || weapon.type !== 'weapon') return null;
    const linkedId = String(weapon.system.linkedAmmoItemId || '').trim();
    if (linkedId) return this.items.get(linkedId) || null;
    const ammoKind = String(weapon.system.ammoKind || inferAmmoKindFromWeaponName(weapon.name) || '').trim().toLowerCase();
    if (!ammoKind) return null;
    return this.getAmmoItems().find(i => String(i.system.ammoKind || '').trim().toLowerCase() === ammoKind) || null;
  }

  async consumeAmmoForWeapon(weapon) {
    if (!weapon?.system?.consumesAmmo) return { ok: true, message: 'No ammunition required.' };
    const ammo = this.getLinkedAmmoForWeapon(weapon);
    const shots = Math.max(1, Number(weapon.system.shotsPerUse || 1));
    const ammoLabel = weapon.system.ammoItemName || weapon.system.ammoKind || 'ammunition';
    if (!ammo) return { ok: false, message: `${weapon.name} is not linked to a usable ${ammoLabel} item.` };
    const qty = Number(ammo.system.quantity || 0);
    if (qty < shots) return { ok: false, message: `${this.name} does not have enough ${ammo.name}.` };
    const spent = Number(ammo.system.spent || 0);
    const recoverable = weapon.system.recoverableAmmo ?? ammo.system.recoverable ?? true;
    await ammo.update({ 'system.quantity': qty - shots, 'system.spent': recoverable ? spent + shots : spent, 'system.consumable': true, 'system.category': ammo.system.category || 'consumable' });
    return { ok: true, ammo, spent: shots, message: `${shots} ${ammo.name} consumed.` };
  }

  async recoverAmmo(ammoItemId = '') {
    const ammoItems = ammoItemId ? [this.items.get(ammoItemId)].filter(Boolean) : this.getAmmoItems();
    let total = 0;
    for (const ammo of ammoItems) {
      const spent = Number(ammo.system.spent || 0);
      if (spent <= 0) continue;
      const qty = Number(ammo.system.quantity || 0);
      await ammo.update({ 'system.quantity': qty + spent, 'system.spent': 0 });
      total += spent;
    }
    if (!total) return ui.notifications.info(`${this.name}: no spent ammunition to recover.`);
    ui.notifications.info(`${this.name}: recovered ${total} spent ammunition.`);
  }

  getTrackedStatuses() {
    const effects = Array.from(CONFIG.statusEffects ?? []);
    const allowed = new Set(effects.map((entry) => entry.id));
    const active = [];
    for (const effect of this.effects) {
      for (const statusId of Array.from(effect.statuses || [])) {
        if (!allowed.has(statusId) && !String(statusId).startsWith('crichtonis.wounded-')) continue;
        const config = (CONFIG.statusEffects ?? []).find((entry) => entry?.id === statusId || entry?._id === statusId) ?? CrichtonisConditionEngine.conditionForStatus(statusId);
        if (config) active.push({
          id: config.id || statusId,
          name: config.name,
          img: config.img,
          effectId: effect.id,
          severity: effect.flags?.crichtonis?.severity ?? config.severity ?? 0,
          duration: effect.flags?.crichtonis?.duration ?? config.duration ?? '',
          curable: effect.flags?.crichtonis?.curable ?? config.curable ?? ''
        });
      }
    }
    return active.sort((a, b) => a.name.localeCompare(b.name));
  }

  async setTrackedStatus(statusId, enabled = true) {
    if (!statusId) return ui.notifications.warn('No Crichtonis status effect was selected.');
    return enabled ? CrichtonisConditionEngine.apply(this, statusId, { source: 'manual' }) : CrichtonisConditionEngine.remove(this, statusId);
  }

  async toggleTrackedStatus(statusId) {
    if (!statusId) return ui.notifications.warn('No Crichtonis status effect was selected.');
    return CrichtonisConditionEngine.toggle(this, statusId);
  }

}
