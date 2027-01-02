import {immatureAffinityIssue} from '../services/comet-v35-effects.mjs';
import {mutationAcquisitionBlocked} from '../data/v3-occupation-contract.mjs';
import {receiptFor} from '../ui/comet-coin-renderer.mjs';
import {itemDenied} from '../services/comet-integrity.mjs';
import {CometProfileEngine,abilityRoute} from '../services/comet-profile-engine.mjs';
import {CrichtonisItemEffectService} from '../services/item-effect-service.mjs';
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

// Two source-identified equipment records are deliberately untiered, not missing progression data.
const untieredEquipment={
 'crichtonis.crichtonis-core-equipment.ryftoav5b6qf45xl':'Liquid Metal Augment',
 'crichtonis.crichtonis-example-vendors.0b7935d865615d5d.222c0ca806cf59d8':'Recovered Augment Part'
};
function isUntieredEquipment(item){
 const id=item?.flags?.crichtonis?.cometProfileId;
 return item?.type==='augmentation'&&Object.hasOwn(untieredEquipment,id)&&untieredEquipment[id]===String(item.name??'').trim();
}
function requiresTier(item){return ['mutation','augmentation','psypower','toilerAffinity'].includes(item?.type)&&!isUntieredEquipment(item);}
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
  if (requiresTier(itemLike) && !hasRecognitionValue(system.tier)) missing.push('Tier');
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
  return itemDenied(item);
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

export class CrichtonisItem extends foundry.documents.Item {
  async _preCreate(data, options, user) {
    const result = await super._preCreate(data, options, user);
    if (result === false) return false;
    if(this.type==='mutation'&&mutationAcquisitionBlocked(this.actor)){
      ui.notifications.warn('GeneLock prevents new mutations after character creation.');return false;
    }
    const sourceSystem = foundry.utils.deepClone(this._source?.system ?? data?.system ?? {});
    const maturityIssue=immatureAffinityIssue(this.actor,{type:this.type,system:sourceSystem});
    if(maturityIssue){ui.notifications.warn(maturityIssue);return false;}
    if(this.type==='toilerAffinity'&&this.actor&&sourceSystem.referenceOnly===true){ui.notifications.warn('Archived affinity expression: select the current affinity parent.');return false;}
    if(this.type==='toilerAffinity'&&sourceSystem.affinity?.parentRecord&&this.actor?.type==='character'&&this.actor.system?.species&& !/^toilers?$/i.test(String(this.actor.system.species))){ui.notifications.warn('A body-grown Toiler affinity requires Toiler species.');return false;}
    if(this.type==='toilerAffinity'&&this.actor?.items?.some(i=>i.type==='toilerAffinity')&&!options?.cometAdvancement){ui.notifications.warn('One affinity parent per actor. Reconcile existing affinity first.');return false;}
    const defaults = getCrichtonisRecognitionDefaults(this.type, sourceSystem, this.name);
    const system=fillRecognitionDefaults(sourceSystem, defaults);
    if(['augmentation','toilerAffinity'].includes(this.type)&&requiresTier(this)&&!hasRecognitionValue(system.tier)){system.active=false;system.creationSearchable=false;}
    this.updateSource({ system });
    return result;
  }

  async _preUpdate(changed, options, user) {
    const result = await super._preUpdate(changed, options, user);
    if (result === false) return false;
    if(this.type==='mutation'&&mutationAcquisitionBlocked(this.actor)){
      const flat=foundry.utils.flattenObject(changed??{});
      if(changed.system instanceof foundry.data.operators.ForcedReplacement||changed.system instanceof foundry.data.operators.ForcedDeletion||
        Object.keys(flat).some(k=>k==='name'||k==='type'||/^system\.(?:tier|progression|mutation|chain|familyKey)(?:\.|$)/.test(k))){
        ui.notifications.warn('GeneLock prevents altering or developing inherited mutations.');return false;
      }
    }
    if(this.type==='toilerAffinity'&&this.actor?.type!=='npc'&&this.actor){
      const flat=foundry.utils.flattenObject(changed??{});
      if(Object.keys(flat).some(k=>/^system\.(?:affinity|tier)(?:\.|$)/.test(k))||changed.system instanceof foundry.data.operators.ForcedReplacement){
        const merged=foundry.utils.mergeObject(this.toObject(),foundry.utils.expandObject(changed),{inplace:false});
        const issue=immatureAffinityIssue(this.actor,merged);
        if(issue){ui.notifications.warn(issue);return false;}
      }
    }
    if (options?.crichtonisSkipRecognitionValidation) return result;
    if(this.actor){
      const actor=this.actor, updater=typeof user==='string'?game.users?.get(user):user;
      if(!updater?.isGM){
        const protectedFields=['approvalStatus','creationPendingApproval','disabled','active','creationSearchable','tier','gemHost','sourceStatus','sourcePageRef','itemHealthMax','maxItemHealth'];
        const paths=Object.keys(foundry.utils.flattenObject(changed??{}));
        if(changed.system instanceof foundry.data.operators.ForcedReplacement||changed.system instanceof foundry.data.operators.ForcedDeletion)return false;
        if(paths.some(path=>protectedFields.some(k=>path==='system.'+k||path.startsWith('system.'+k+'.')||path==='system.-='+k)||/^flags\.crichtonis\.(?:approvalStatus|creationPendingApproval|cometProfileId|cometSpecialDecision|cometLauriencianMultitool)(?:\.|$)/.test(path)))return false;
      }
      if(!['augmentation','toilerAffinity'].includes(this.type))return result;
    }
    if (!game.user?.isGM) return result;
    const merged = this.toObject ? this.toObject() : { name: this.name, type: this.type, system: foundry.utils.deepClone(this.system ?? {}) };
    foundry.utils.mergeObject(merged, changed ?? {}, { inplace: true, overwrite: true });
    const validation = validateCrichtonisRecognitionMetadata(merged);
    if (validation.required && validation.missing.length) {
      // Incomplete tiered custom records may be edited as drafts, never activated or offered during creation.
      if(['augmentation','toilerAffinity'].includes(this.type)&&merged.system.active===false&&merged.system.creationSearchable===false&&validation.missing.every(k=>k==='Tier'))return result;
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
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { crichtonis: { automationRoll: true, itemId: this.id, coinVisualReceipt:receiptFor(roll,label) } } });
    return roll;
  }

  async postActionReferenceCard({ actor = this.actor } = {}) {
    const classification = this.system?.actionClassification || 'reference-only';
    const notes = this.system?.humanReviewNotes || this.system?.notes || '';
    const profile=abilityRoute(this,actor);
    const output = profile.guidance || this.system?.automation?.output || this.system?.description || '';
    const safeName = foundry.utils.escapeHTML(this.name);
    const safeClass = foundry.utils.escapeHTML(classification);
    const safeOutput = output ? `<p>${foundry.utils.escapeHTML(output)}</p>` : '';
    const safeNotes = notes ? `<p class="hint">${foundry.utils.escapeHTML(notes)}</p>` : '';
    const content = `<div class="cric-chat-card"><h3>${safeName}</h3><p><strong>Action classification:</strong> ${safeClass}</p><p>This approved action profile is a passive, reference, or non-automated helper entry. It is shown for sheet context and rules reference rather than rolled as an attack or check.</p>${safeOutput}${safeNotes}</div>`;
    await ChatMessage.create({ speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(), content, flags: { crichtonis: { actionReferenceCard: true, itemId: this.id, classification } } });
    return { referenceOnly: true, classification };
  }

  async useConsumable({ actor = this.actor, authority = false } = {}) {
    if (!actor || !this.actor || this.actor.uuid !== actor.uuid || (!game.user?.isGM && !actor.isOwner)) return null;
    if (!authority) {
      const { consumeConsumable } = await import('../services/comet-equipment-service.mjs');
      return consumeConsumable(actor,this);
    }
    if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) return null;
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
    if(!actor || (actor.isOwner===false && !game.user?.isGM) || (this.actor && this.actor.uuid!==actor.uuid)) return ui.notifications.warn('Use an owned item on its own actor.');
    const route=abilityRoute(this,actor),source=route.sourceItem??this;
    if(route.route==='blocked')return ui.notifications.warn(route.reason);
    if(route.route==='reference'||route.route==='passive')return this.postActionReferenceCard({actor});
    if(route.route==='guided'||route.route==='gem-context')return CometProfileEngine.guided(actor,this,route);
    if(route.route==='creature'){
      if(!game.user?.isGM)return CometProfileEngine.request(actor,this,route);
      return game.crichtonis.creature.activate(actor,source);
    }
    if(route.route==='psychic-vampirism'){
      if(!game.user?.isGM)return CometProfileEngine.request(actor,this,route);
      return game.crichtonis.psychic.open(actor,source);
    }
    if(route.route==='mutation'){
      if(!game.user?.isGM)return CometProfileEngine.request(actor,this,route);
      return CometMutationService.activate(actor,source);
    }
    const workflowKey = `${this.system?.actionKey || ''} ${this.system?.workflowKey || ''} ${this.system?.subtype || ''} ${this.name || ''}`.toLowerCase();
    if(route.route==='workflow'){
      if (/oracle.*manifestation/.test(workflowKey) && actor?.runOracleManifestationWorkflow) return actor.runOracleManifestationWorkflow(this);
      if (/(mechanic.*add.*gem.*capacity|mechanic.*repair.*damaged.*gem|mechanic.*combine.*small.*gems|spellbrand.*engrave.*gem.*effect|spellbrand.*create.*print.*plate|add-gem-capacity|repair-damaged-gem|combine-small-gems|spellbrand-engraving|spellbrand-print-plate)/.test(workflowKey) && actor?.runCraftingWorkflow) return actor.runCraftingWorkflow(this);
    }
    if (this.type === 'mountModule' && actor?.installMountModule) return actor.installMountModule(this.id);
    if (this.type === 'spellbrand' && actor?.installSpellbrand && !hasTargetAwareAction(this)) return actor.installSpellbrand(this.id);
    if (this.type === 'printPlate' && actor?.usePrintPlate) return actor.usePrintPlate(this.id);
    if (this.type === 'synapsearm' && actor?.bondSynapsearm && !this.system?.synapsearm?.bondedActorId) await actor.bondSynapsearm(this.id);
    if (this.type === 'weapon' && actor?.openAttackDialog) return actor.openAttackDialog(this.id);
    if ((this.type === 'weapon' || this.type === 'synapsearm') && actor?.openAttackDialog) return actor.openAttackDialog(this.id);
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
      const roll=await this.rollAutomation({actor,label:`${this.name} Affinity`});if(roll){await actor.payItemActivationCost?.(this);if(roll.pass)await CrichtonisItemEffectService.applyActivationEffects(actor,this);}return roll;
    }
    const roll=await this.rollAutomation({actor});if(roll){await actor.payItemActivationCost?.(this);if(roll.pass){await CrichtonisItemEffectService.applyActivationEffects(actor,this);await actor.startConcentration?.(this);}}return roll;
  }
}
