import { confirmCricDialog } from '../utils/dialog-v14.mjs';
import { D65_GUIDANCE, CometMutationService } from '../services/comet-mutation-service.mjs';

const CRIC_CREATION_RECOGNITION_TYPES = new Set([
  'weapon', 'armor', 'gear', 'ammo', 'feat', 'toilerAffinity', 'psypower', 'mutation', 'augmentation',
  'mount', 'vehicle', 'trinket', 'gem', 'consumable', 'material', 'tool', 'container', 'mountModule',
  'kit', 'language', 'action', 'armorMod', 'skill', 'spellbrand', 'printPlate', 'synapsearm'
]);

function normalizeRecognitionTag(value) {
  return String(value ?? '').toLowerCase().replaceAll('_', '-').replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').trim();
}

function listRecognitionValues(value) {
  if (Array.isArray(value)) return value.map(normalizeRecognitionTag).filter(Boolean);
  return String(value ?? '').split(/[,;/|]+/).map(normalizeRecognitionTag).filter(Boolean);
}

function inferRecognitionTags(type, system = {}, name = '') {
  const tags = new Set([normalizeRecognitionTag(type)]);
  for (const field of ['category', 'subtype', 'itemClass', 'selectionGroup', 'quality', 'weaponClass', 'gemSize', 'bodySlot', 'materialType']) {
    if (system?.[field]) tags.add(normalizeRecognitionTag(system[field]));
  }
  for (const tag of listRecognitionValues(system.choiceTags)) tags.add(tag);
  for (const tag of listRecognitionValues(system.creationPromptTypes)) tags.add(tag);
  const lower = `${name} ${system?.description ?? ''} ${system?.notes ?? ''} ${system?.subtype ?? ''} ${system?.category ?? ''}`.toLowerCase();
  const heuristics = [
    ['small', /\b(small|tiny|minor)\b/], ['tiny', /\btiny\b/], ['minor', /\bminor\b/],
    ['tech', /\b(tech|technical|cybernetic|implant|old-world|machine)\b/],
    ['magic', /\b(magic|magical|arcane|mystic|crystal|gem)\b/],
    ['relic', /\b(relic|trinket|token|keepsake|curio)\b/],
    ['survival', /\b(survival|ration|water|shelter|camp|firestarter|forage)\b/],
    ['ranged', /\b(ranged|bow|rifle|gun|pistol|sling|throwing)\b/],
    ['melee', /\b(melee|sword|knife|club|axe|spear|staff)\b/],
    ['simple', /\b(simple|basic|improvised|handmade)\b/],
    ['armor', /\b(armor|armour|mail|shield|suit|clothes|clothing)\b/],
    ['weapon', /\b(weapon|blade|gun|bow|lance|claw|bite|horn)\b/],
    ['tool', /\b(tool|kit|tools|instrument|implement)\b/],
    ['companion', /\b(companion|beast|animal|mount|pet|burden)\b/],
    ['language', /\b(language|tongue|dialect)\b/],
    ['feat', /\b(feat|talent|training)\b/]
  ];
  for (const [tag, rx] of heuristics) if (rx.test(lower)) tags.add(tag);
  const tier = Number(system?.tier || system?.level || system?.progression?.currentTier || 0);
  if (tier > 0) tags.add(`tier-${tier}`);
  return Array.from(tags).filter(Boolean).sort();
}

export function getCrichtonisRecognitionDefaults(type, system = {}, name = '') {
  const normalizedType = String(type || '').trim();
  const category = String(system?.category || normalizedType || 'item').trim();
  const selectionGroup = String(system?.selectionGroup || normalizedType || category || 'item').trim();
  const itemClass = String(system?.itemClass || normalizedType || category || 'item').trim();
  const promptTypes = listRecognitionValues(system?.creationPromptTypes).length ? listRecognitionValues(system.creationPromptTypes) : [normalizeRecognitionTag(normalizedType || category)];
  const seed = {
    ...system,
    category,
    selectionGroup,
    itemClass,
    creationPromptTypes: promptTypes
  };
  const tags = inferRecognitionTags(normalizedType, seed, name);
  return {
    category,
    selectionGroup,
    itemClass,
    creationSearchable: system?.creationSearchable !== false,
    applyOnDrop: system?.applyOnDrop !== false,
    creationLabel: String(system?.creationLabel || '').trim(),
    creationPromptTypes: promptTypes,
    choiceTags: tags
  };
}

function hasRecognitionValue(value) {
  return Array.isArray(value) ? value.map(v => String(v ?? '').trim()).filter(Boolean).length > 0 : !!String(value ?? '').trim();
}

export function validateCrichtonisRecognitionMetadata(itemLike) {
  const type = String(itemLike?.type || '').trim();
  if (!CRIC_CREATION_RECOGNITION_TYPES.has(type)) return { required: false, missing: [] };
  const system = itemLike?.system ?? {};
  const missing = [];
  if (!hasRecognitionValue(system.category)) missing.push('Category');
  if (!hasRecognitionValue(system.selectionGroup)) missing.push('Selection Group');
  if (!hasRecognitionValue(system.itemClass)) missing.push('Item Class');
  if (!hasRecognitionValue(system.choiceTags)) missing.push('Choice Tags');
  if (!hasRecognitionValue(system.creationPromptTypes)) missing.push('Prompt Types');
  if (['mutation', 'augmentation', 'psypower', 'toilerAffinity'].includes(type) && !hasRecognitionValue(system.tier)) missing.push('Tier');
  return { required: true, missing };
}

function fillRecognitionDefaults(system = {}, defaults = {}) {
  const next = foundry.utils.deepClone(system ?? {});
  for (const [key, value] of Object.entries(defaults)) {
    const current = next[key];
    if (Array.isArray(value)) {
      const merged = new Set([...listRecognitionValues(current), ...value.map(normalizeRecognitionTag)].filter(Boolean));
      next[key] = Array.from(merged).sort();
    } else if (typeof value === 'boolean') {
      if (current === undefined) next[key] = value;
    } else if (!String(current ?? '').trim() && String(value ?? '').trim()) {
      next[key] = value;
    }
  }
  return next;
}
function hasTargetAwareAction(item) {
  const system = item?.system ?? {};
  const auto = system.automation ?? {};
  const profile = system.combatProfile ?? {};
  return !!(profile.enabled || auto.enabled || profile.attackType || auto.attackType || profile.damage || auto.attackDamage || auto.damage || profile.conditionName || auto.conditionName || auto.condition || profile.targetClass || auto.targetClass);
}

function listValues(value) {
  if (Array.isArray(value)) return value.map(v => String(v ?? '').trim()).filter(Boolean);
  return String(value ?? '').split(/[,;|]+/).map(v => v.trim()).filter(Boolean);
}


const CRICHTONIS_CORE_ROLL_ATTRIBUTES = new Set(['mind', 'power', 'resistance', 'precision', 'tact']);
const CRICHTONIS_ROLL_ATTRIBUTE_ALIASES = {
  will: 'mind', willpower: 'mind', awareness: 'mind', perception: 'mind', insight: 'mind', focus: 'mind', intelligence: 'mind', knowledge: 'mind',
  agility: 'precision', dexterity: 'precision', aim: 'precision', accuracy: 'precision', speed: 'precision',
  charisma: 'tact', presence: 'tact', social: 'tact', empathy: 'tact', leadership: 'tact',
  strength: 'power', might: 'power', endurance: 'resistance', stamina: 'resistance', fortitude: 'resistance', resilience: 'resistance'
};
function normalizeCrichtonisRollAttribute(value, { fallback = 'mind' } = {}) {
  const key = String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (CRICHTONIS_CORE_ROLL_ATTRIBUTES.has(key)) return key;
  return CRICHTONIS_ROLL_ATTRIBUTE_ALIASES[key] || fallback;
}
function isCrichtonisPendingOrDisabled(item) {
  const system = item?.system ?? {};
  return system.disabled === true || system.creationPendingApproval === true || String(system.approvalStatus || '').toLowerCase() === 'pending';
}

function actionClassification(item) {
  return String(item?.system?.actionClassification ?? '').toLowerCase().trim();
}

function isReferenceOnlyAction(item) {
  if (item?.type !== 'action') return false;
  const classification = actionClassification(item);
  const profile = item.system?.combatProfile ?? {};
  const auto = item.system?.automation ?? {};
  if (classification.includes('passive') || classification.includes('reference')) return true;
  if (classification.includes('generated helper') && !(profile.enabled || auto.enabled)) return true;
  return false;
}

export class CrichtonisItem extends (globalThis.foundry?.documents?.Item ?? globalThis.Item) {
  async _preCreate(data, options, user) {
    const result = await super._preCreate(data, options, user);
    if (result === false) return false;
    const sourceSystem = foundry.utils.deepClone(this._source?.system ?? data?.system ?? {});
    const defaults = getCrichtonisRecognitionDefaults(this.type, sourceSystem, this.name);
    this.updateSource({ system: fillRecognitionDefaults(sourceSystem, defaults) });
    return result;
  }

  async _preUpdate(changed, options, user) {
    const result = await super._preUpdate(changed, options, user);
    if (result === false) return false;
    if (options?.crichtonisSkipRecognitionValidation) return result;
    if (this.actor) return result;
    if (!game.user?.isGM) return result;
    const merged = this.toObject ? this.toObject() : { name: this.name, type: this.type, system: foundry.utils.deepClone(this.system ?? {}) };
    foundry.utils.mergeObject(merged, changed ?? {}, { inplace: true, overwrite: true });
    const validation = validateCrichtonisRecognitionMetadata(merged);
    if (validation.required && validation.missing.length) {
      ui.notifications.error(`${merged.name || this.name}: fill required Crichtonis recognition fields before saving: ${validation.missing.join(', ')}.`);
      return false;
    }
    return result;
  }

  async rollAutomation({ actor = this.actor, label = this.name } = {}) {
    if (isCrichtonisPendingOrDisabled(this)) {
      ui.notifications?.warn?.(`${this.name} is pending approval or disabled and cannot be used.`);
      return null;
    }
    const auto = this.system?.automation ?? {};
    const attribute = normalizeCrichtonisRollAttribute(auto.rollAttribute || this.system?.combatProfile?.rollAttribute || (this.type === 'psypower' ? 'mind' : 'precision'), { fallback: this.type === 'psypower' ? 'mind' : 'precision' });
    const difficulty = Number(auto.difficulty || 1);
    const bonus = Number(auto.bonus || 0);
    if (!actor?.flipCheck) return null;
    const roll = actor.flipCheck(attribute, difficulty, bonus, { context: { type: this.type, item: this, tags: [auto.attackType, auto.damageType, auto.condition, auto.sheetImpactType].filter(Boolean) } });
    const content = `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(label)}</h3><p>${foundry.utils.escapeHTML(attribute)} flips: <strong>${roll.successes}</strong> vs <strong>${roll.target}</strong></p><p>${roll.pass ? 'Success' : 'Failure'}</p>${auto.output ? `<p>${foundry.utils.escapeHTML(auto.output)}</p>` : ''}${auto.effect ? `<p>${foundry.utils.escapeHTML(auto.effect)}</p>` : ''}</div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { crichtonis: { automationRoll: true, itemId: this.id } } });
    return roll;
  }

  async postActionReferenceCard({ actor = this.actor } = {}) {
    const classification = this.system?.actionClassification || 'reference-only';
    const notes = this.system?.humanReviewNotes || this.system?.notes || '';
    const output = this.system?.automation?.output || this.system?.description || '';
    const safeName = foundry.utils.escapeHTML(this.name);
    const safeClass = foundry.utils.escapeHTML(classification);
    const safeOutput = output ? `<p>${foundry.utils.escapeHTML(output)}</p>` : '';
    const safeNotes = notes ? `<p class="hint">${foundry.utils.escapeHTML(notes)}</p>` : '';
    const content = `<div class="cric-chat-card"><h3>${safeName}</h3><p><strong>Action classification:</strong> ${safeClass}</p><p>This approved action profile is a passive, reference, or non-automated helper entry. It is shown for sheet context and rules reference rather than rolled as an attack or check.</p>${safeOutput}${safeNotes}</div>`;
    await ChatMessage.create({ speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(), content, flags: { crichtonis: { actionReferenceCard: true, itemId: this.id, classification } } });
    return { referenceOnly: true, classification };
  }

  async useConsumable({ actor = this.actor } = {}) {
    if (isCrichtonisPendingOrDisabled(this)) {
      ui.notifications?.warn?.(`${this.name} is pending approval or disabled and cannot be consumed.`);
      return null;
    }
    if (!actor) return null;
    const uses = Number(this.system?.consumableData?.uses ?? this.system?.quantity ?? 0);
    if (uses <= 0) {
      ui.notifications.warn(`${this.name} has no remaining uses.`);
      return null;
    }
    const updates = {};
    if (this.system?.consumableData) updates['system.consumableData.uses'] = Math.max(0, uses - 1);
    else updates['system.quantity'] = Math.max(0, Number(this.system?.quantity || 0) - 1);
    await this.update(updates);
    const auto = this.system?.automation ?? {};
    const cdata = this.system?.consumableData ?? {};
    const cures = listValues(cdata.conditionCures);
    const applies = listValues(cdata.conditionApplies);
    if (auto.condition) applies.push(auto.condition);
    if (auto.conditionName) applies.push(auto.conditionName);
    for (const status of cures) if (game.crichtonis?.conditions?.remove) await game.crichtonis.conditions.remove(actor, status);
    for (const status of applies) if (game.crichtonis?.conditions?.apply) await game.crichtonis.conditions.apply(actor, status, { source: this.name });
    const content = `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(this.name)}</h3><p>Used by <strong>${foundry.utils.escapeHTML(actor.name)}</strong>. Remaining uses: <strong>${Math.max(0, uses - 1)}</strong></p>${this.system?.consumableData?.effect ? `<p>${foundry.utils.escapeHTML(this.system.consumableData.effect)}</p>` : ''}${auto.output ? `<p>${foundry.utils.escapeHTML(auto.output)}</p>` : ''}</div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { crichtonis: { consumableUse: true, itemId: this.id } } });
    return { uses: Math.max(0, uses - 1) };
  }

  async activate({ actor = this.actor } = {}) {
    if (isCrichtonisPendingOrDisabled(this)) {
      ui.notifications?.warn?.(`${this.name} is pending approval or disabled and cannot be activated.`);
      return null;
    }
    const enforcement = (() => { try { return game.settings.get('crichtonis', 'skipTurnEnforcement'); } catch (err) { return 'actionLock'; } })();
    if (actor?.system?.combat?.skipNextTurn && enforcement !== 'manual') {
      ui.notifications?.warn?.(`${actor.name} is locked by a skip-turn condition and cannot activate items until that skipped turn is resolved.`);
      return null;
    }
    const workflowKey = `${this.system?.actionKey || ''} ${this.system?.workflowKey || ''} ${this.system?.subtype || ''} ${this.name || ''}`.toLowerCase();
    if (/oracle.*manifestation/.test(workflowKey) && actor?.runOracleManifestationWorkflow) return actor.runOracleManifestationWorkflow(this);
    if (/(mechanic.*add.*gem.*capacity|mechanic.*repair.*damaged.*gem|mechanic.*combine.*small.*gems|spellbrand.*engrave.*gem.*effect|spellbrand.*create.*print.*plate|add-gem-capacity|repair-damaged-gem|combine-small-gems|spellbrand-engraving|spellbrand-print-plate)/.test(workflowKey) && actor?.runCraftingWorkflow) return actor.runCraftingWorkflow(this);
    if (game.crichtonis?.creature?.decision(this)) return game.crichtonis.creature.activate(actor,this);
    if (isReferenceOnlyAction(this)) return this.postActionReferenceCard({ actor });
    if (game.crichtonis?.psychic?.tier(this)) return game.crichtonis.psychic.open(actor,this);
    if(/^Bioelectric Command Tier [123]$/i.test(this.name)){
      if(!game.user?.isGM||Array.from(game.user.targets??[]).length!==1)return ui.notifications.warn('D177: WM must confirm one eligible target and compatible biological nerves or cybernetic interface.');
      if(!await confirmCricDialog({title:this.name,content:'<p>Confirm eligible connected biological nerves or compatible cybernetic interface and the explicit tier effect. No generic stun or limb replacement; the WM adjudicates the consequence.</p>'}))return null;
    }
    if (this.type==='mutation' && D65_GUIDANCE[this.name]) {
      return CometMutationService.activate(actor,this);
    }
    if (actor?.payItemActivationCost) await actor.payItemActivationCost(this);
    await CrichtonisItemEffectService.applyActivationEffects(actor, this);
    if (actor?.startConcentration) await actor.startConcentration(this);
    if (this.type === 'mountModule' && actor?.installMountModule) return actor.installMountModule(this.id);
    if (this.type === 'spellbrand' && actor?.installSpellbrand && !hasTargetAwareAction(this)) return actor.installSpellbrand(this.id);
    if (this.type === 'printPlate' && actor?.usePrintPlate) return actor.usePrintPlate(this.id);
    if (this.type === 'synapsearm' && actor?.bondSynapsearm && !this.system?.synapsearm?.bondedActorId) await actor.bondSynapsearm(this.id);
    if (this.type === 'weapon' && actor?.openAttackDialog) return actor.openAttackDialog(this.id);
    if ((this.type === 'weapon' || this.type === 'synapsearm') && actor && game.crichtonis?.combat?.resolveWeaponAttack) return game.crichtonis.combat.resolveWeaponAttack(actor, this);
    if (this.type === 'consumable') {
      const profile = this.system?.combatProfile ?? {};
      const targetNeeded = profile.targetDisposition && profile.targetDisposition !== 'self';
      if (targetNeeded && hasTargetAwareAction(this) && actor && game.crichtonis?.combat?.resolveAutomatedAction) {
        return game.crichtonis.combat.resolveAutomatedAction(actor, this);
      }
      return this.useConsumable({ actor });
    }
    if (hasTargetAwareAction(this) && actor && game.crichtonis?.combat?.resolveAutomatedAction) {
      return game.crichtonis.combat.resolveAutomatedAction(actor, this);
    }
    if (this.type === 'toilerAffinity') {
      const usesPerDay = Number(this.system?.affinity?.usesPerDay || 0);
      const usesSpent = Number(this.system?.affinity?.usesSpent || 0);
      if (usesPerDay > 0 && usesSpent >= usesPerDay) {
        ui.notifications.warn(`${this.name} has no Toiler affinity uses remaining today.`);
        return null;
      }
      if (usesPerDay > 0) await this.update({ 'system.affinity.usesSpent': usesSpent + 1 });
      return this.rollAutomation({ actor, label: `${this.name} Affinity` });
    }
    return this.rollAutomation({ actor });
  }
}
