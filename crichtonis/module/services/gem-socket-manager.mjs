import {mk2Rail,gemSocketCapacity,gemCorruption} from './comet-v35-contract.mjs';
import {escapeMarkup} from '../utils/comet-safe-markup.mjs';
import {itemDenied,serialFor} from './comet-integrity.mjs';
import { confirmCricDialog } from '../utils/dialog-v14.mjs';
function normalize(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function gemCompatibilityTags(item) {
  return [item?.type, item?.system?.category, item?.system?.subtype, item?.system?.itemClass, ...(item?.system?.choiceTags ?? []), ...(item?.system?.gemSlotTypes ?? [])]
    .filter(Boolean)
    .map(normalize);
}

function gemTags(gem) {
  return [gem?.system?.gemType, gem?.system?.gemSize, ...(gem?.system?.compatibleSlots ?? []), ...(gem?.system?.choiceTags ?? [])]
    .filter(Boolean)
    .map(normalize);
}


function isPendingOrDisabledItem(item) {
  if(item?.flags?.crichtonis?.lootSuggestion)return true;
  const system = item?.system ?? {};
  return itemDenied(item);
}

function canSocket(item, gem) {
  if (!item || !gem || gem.type !== 'gem') return { ok: false, reason: 'A gem item is required.' };
  if (isPendingOrDisabledItem(item) || isPendingOrDisabledItem(gem)) return { ok: false, reason: 'Pending approval or disabled items cannot be socketed.' };
  if(item.type==='synapsearm' && !mk2Rail(item) && !(item.system?.rareGemIntegration===true||item.system?.synapsearm?.rareGemIntegration===true))return {ok:false,reason:'D179: Rail-only Synapsearm; use an explicit Gem-integrated variant or a separate WM-confirmed modification.'};
  const slots = gemSocketCapacity(item);
  const embedded = item.system?.embeddedGems ?? [];
  if (slots <= 0) return { ok: false, reason: `${item.name} has no gem slots.` };
  if (embedded.length >= slots) return { ok: false, reason: `${item.name} has no open gem slots.` };
  if(gem.system?.encapsulated===true)return {ok:false,reason:'An encapsulated Gem must be unsealed by the WasteMaster before mounting.'};
  if(gem.flags?.crichtonis?.toilerShard)return {ok:false,reason:'A body-grown Toiler Gem is not removable equipment.'};
  if(mk2Rail(item))return {ok:true,reason:''};
  const allowed = gemTags(gem);
  if (!allowed.length) return { ok: true, reason: '' };
  const targetTags = gemCompatibilityTags(item);
  if (allowed.some(tag => targetTags.includes(tag))) return { ok: true, reason: '' };
  return { ok: false, reason: `${gem.name} is not compatible with ${item.name}.` };
}


function hostSocketEffectsActive(hostItem) {
  if (!hostItem) return false;
  if (isPendingOrDisabledItem(hostItem)) return false;
  const sys = hostItem.system ?? {};
  if (sys.activeSocketedEffects === true) return true;
  if (sys.equipped === true || sys.installed === true) return true;
  if (['active','operational','installed'].includes(String(sys.functionalStatus || sys.inventoryState || '').toLowerCase())) return true;
  return false;
}

function activeEffectChangesFromContext(effect = {}) {
  const changes = [];
  if(effect.wmAdjudicated===true||effect.actionProfile?.wmAdjudicated===true)return changes;
  const automation = effect.automation?.activeEffect ?? effect.activeEffect ?? effect.actionProfile?.activeEffect ?? {};
  for (const ch of automation.changes ?? []) if (ch?.key) changes.push(ch);
  return changes;
}

function effectChangesForGem(gem) {
  const changes = [];
  const grants = gem.system?.grants ?? {};
  const stats = grants.stats ?? {};
  for (const key of ['mind', 'precision', 'tact', 'power', 'resistance']) {
    const delta = Number(stats[key] ?? 0);
    if (delta) changes.push({ key: `system.attributes.${key}`, type: "add", phase: "initial", value: String(delta), priority: 15 });
  }
  const power = Number(gem.system?.powerLevel || 0);
  if (power) changes.push({ key: 'system.resources.dynamicPower', type: "add", phase: "initial", value: String(power), priority: 15 });
  const corruption = gemCorruption(gem);
  if (corruption) changes.push({ key: 'system.resources.corruption', type: "add", phase: "initial", value: String(corruption), priority: 15 });
  return changes;
}

function canonicalGemContextKey(context) {
  const key = String(context || '').trim();
  const aliases = game.crichtonis?.data?.reference?.gemContextAliases ?? {};
  return aliases[key] || key;
}

function contextEffectForGem(gem, contextKey) {
  const canonical = canonicalGemContextKey(contextKey);
  return gem.system?.contextualGemEffects?.[canonical] ?? gem.system?.contextualGemEffects?.[contextKey] ?? (canonical === 'loaderFrameUpgrade' ? gem.system?.contextualGemEffects?.vehicleMechSocket : null) ?? {};
}

function contextKeyForHost(hostItem) {
  const type = String(hostItem?.type || '').toLowerCase();
  const tags = gemCompatibilityTags(hostItem);
  if (hostItem?.system?.upgradeMode === 'installedUpgradesOnly' || /loader frame/i.test(String(hostItem?.name || '')) || tags.includes('loader-frame') || tags.includes('loader frame')) return canonicalGemContextKey('loaderFrameUpgrade');
  if (type === 'synapsearm') return (mk2Rail(hostItem) || hostItem?.system?.synapsearm?.rareGemIntegration || hostItem?.system?.rareGemIntegration) ? 'synapsearmGemSocket' : 'synapsearmRail';
  if (tags.some(t => ['gem wand','gem-wand','wand'].includes(t))) return 'gemWandSocket';
  if (tags.some(t => ['arcane focus','arcane-focus','diadem','crown','amplifier'].includes(t))) return 'arcaneFocusSocket';
  if (type === 'weapon') return tags.some(t => ['ranged','firearm','bow','gun','launcher'].includes(t)) ? 'rangedWeaponSocket' : 'meleeWeaponSocket';
  if (type === 'armor') return tags.some(t => ['clothing','robe','cloak','garment'].includes(t)) ? 'clothingSocket' : 'armorSocket';
  if (['mount','vehicle'].includes(type) || tags.some(t => ['mechsuit','mech','vehicle','mount','robot','golem'].includes(t))) return 'vehicleMechSocket';
  if (type === 'augmentation') return 'augmentationSocket';
  if (['tool','gear','container','trinket'].includes(type)) return 'toolUse';
  return 'toolUse';
}

function socketEffectSummary(gem, hostItem = null) {
  const parts = [];
  const power = Number(gem.system?.powerLevel || 0);
  const corruption = gemCorruption(gem);
  if (power) parts.push(`Dynamic Power +${power}`);
  if (corruption) parts.push(`Corruption +${corruption}`);
  const contextKey = contextKeyForHost(hostItem);
  const contextEffect = contextEffectForGem(gem, contextKey);
  const suggested = contextEffect?.suggestedEffect || gem.system?.gemEffectSummary || '';
  if (suggested) parts.push(`Suggested ${contextEffect?.context || canonicalGemContextKey(contextKey)}: ${suggested}`);
  for (const ability of gem.system?.grantedAbilities ?? []) if (ability) parts.push(String(ability));
  return parts.length ? `${gem.name}: ${parts.join('; ')}` : `${gem.name}: socketed`;
}

function socketDetail(gem) {
  return {
    id: gem.id, uuid: gem.uuid, name: gem.name, img: gem.img || '',
    gemType: gem.system?.gemType || '', gemSize: gem.system?.gemSize || '',
    powerLevel: Number(gem.system?.powerLevel || 0), corruption: gemCorruption(gem),
    grantedAbilities: gem.system?.grantedAbilities ?? [],
    notes: gem.system?.notes || ''
  };
}

function derivedAbilityData(gem, hostItem) {
  const contextKey = contextKeyForHost(hostItem);
  const effect = contextEffectForGem(gem, contextKey);
  const actions = [];
  const baseName = `${hostItem.name}: ${gem.name}`;
  const mkAction = (mode, text) => {
    const profile = effect.actionProfile ?? {};
    const damageType = profile.damageType ? String(profile.damageType) : '';
    const damageAmount = Number(profile.damageAmount || 0);
    const condition = profile.conditionApplied ? String(profile.conditionApplied) : '';
    return {
      name: `${baseName} (${mode})`,
      type: 'action',
      img: gem.img,
      system: {
        description: `<p><strong>${escapeMarkup(mode)} socket action.</strong> Generated from ${escapeMarkup(gem.name)} socketed into active ${escapeMarkup(hostItem.name)}.</p><p>${escapeMarkup(text || effect.suggestedEffect || 'Contextual gem effect; WM adjudication.')}</p><ul><li><strong>Context:</strong> ${escapeMarkup(effect.context || contextKey)}</li><li><strong>Range:</strong> ${escapeMarkup(profile.range || 'WM adjudicated')}</li><li><strong>Area:</strong> ${escapeMarkup(profile.area || 'single target or fitted output')}</li><li><strong>Duration:</strong> ${escapeMarkup(profile.duration || 'WM adjudicated')}</li>${damageAmount ? `<li><strong>Damage:</strong> ${escapeMarkup(damageAmount)} ${escapeMarkup(damageType)}</li>` : ''}${condition ? `<li><strong>Condition:</strong> ${escapeMarkup(condition)}</li>` : ''}</ul>`,
        category: 'gem-socket-action',
        subtype: contextKey,
        selectionGroup: 'actions',
        choiceTags: ['action','gem-socket','generated-action', String(gem.system?.gemType || '').toLowerCase(), contextKey],
        itemClass: 'gem_socket_action',
        activation: { actionType: 'action', cost: '1 action', range: profile.range || 'WM adjudicated', target: profile.target || 'WM adjudicated', duration: profile.duration || 'WM adjudicated', trigger: 'activated', requirements: `${hostItem.name} equipped/active with ${gem.name} socketed` },
        automation: { ...(effect.automation ?? {}), ...(profile ? { actionProfile: profile } : {}), generatedFromGem: true, contextKey, uses: profile.usesPerDay || 0, maxUses: profile.usesPerDay || 0, singleUse: false, damage: damageAmount, damageType, condition },
        combatProfile: { enabled: !!(damageAmount || condition || profile.bonusToHit || profile.bonusToDodge), attackTypes: ['gem'], damage: damageAmount || '', damageType, damageTypes: damageType ? [damageType] : [], targetClass: profile.targetClass || 'WM adjudicated', conditionApplication: condition, appliesCondition: !!condition, conditionName: condition, defenseInteraction: profile.savingOrResistanceCheck || '', rangeTemplate: profile.range || '', resolutionModel: profile.resolutionModel || 'coin-flip action; WM adjudicated' },
        sourcePageRef: 'Gem Contextual Effect Tables'
      },
      flags: { crichtonis: { gemGranted: true, gemId: gem.id, hostItemId: hostItem.id, contextKey, mode } }
    };
  };
  if (effect.offensiveEffect) actions.push(mkAction('Offensive', effect.offensiveEffect));
  if (effect.defensiveEffect) actions.push(mkAction('Defensive', effect.defensiveEffect));
  if (!actions.length && effect.suggestedEffect) actions.push(mkAction('Context', effect.suggestedEffect));
  return actions;
}

const refreshQueues=new WeakMap();
export class CrichtonisGemSocketManager {
  static canSocket(item, gem) { return canSocket(item, gem); }

  static socketedGems(actor, item) {
    const ordinary = Array.from(item?.system?.embeddedGems ?? []);
    const capacity = gemSocketCapacity(item);
    // Do not arbitrarily select an active Gem after a capacity reduction.
    // Physical Gems and explicit installed upgrade associations are preserved.
    const validOrdinary = Number.isInteger(capacity) && capacity > 0 && ordinary.length <= capacity && new Set(ordinary).size === ordinary.length ? ordinary : [];
    const ids = new Set(validOrdinary);
    const installed = Array.isArray(item?.system?.installedUpgrades) ? item.system.installedUpgrades : [];
    for (const record of installed) {
      if (record?.ownedItemId) ids.add(record.ownedItemId);
      else if (record?.ownedItemUuid) {
        const id = String(record.ownedItemUuid).split('.').pop();
        if (id) ids.add(id);
      }
    }
    const hosts=Array.from(actor.items.values?.()??actor.items);
    const associated=(host,id)=>(host.system?.embeddedGems??[]).includes(id)||(host.system?.installedUpgrades??[]).some(r=>r.ownedItemId===id||String(r.ownedItemUuid??'').split('.').pop()===id);
    return Array.from(ids).filter(id=>!hosts.some(host=>host.id!==item.id&&associated(host,id))).map(id => actor.items.get(id)).filter(gem => gem && gem.type === 'gem' && gem.system?.encapsulated!==true && !isPendingOrDisabledItem(gem));
  }

  static async socket(actor, hostItemId, gemItemId) {
    return serialFor('gem-rail:'+actor.uuid,()=>this.#socketNow(actor,hostItemId,gemItemId));
  }
  static async #socketNow(actor, hostItemId, gemItemId) {
    const host = actor.items.get(hostItemId);
    const gem = actor.items.get(gemItemId);
    if (actor.items.some(i=>i.id!==hostItemId && ((i.system?.embeddedGems??[]).includes(gemItemId) || (i.system?.installedUpgrades??[]).some(r=>r.ownedItemId===gemItemId || String(r.ownedItemUuid??'').split('.').pop()===gemItemId)))) return ui.notifications.warn('This physical Gem is already installed in another host. Remove it first.');
    if ((host?.system?.embeddedGems??[]).includes(gemItemId)) return host;
    const check = canSocket(host, gem);
    if (!check.ok) return ui.notifications.warn(check.reason);
    const next = [...new Set([...(host.system?.embeddedGems ?? []), gem.id])];
    await host.update({ 'system.embeddedGems': next });
    await this.refresh(actor, host.id);
    ui.notifications.info(`${gem.name} socketed into ${host.name}.`);
    return host;
  }

  static async unsocket(actor, hostItemId, gemItemId) {
    return serialFor('gem-rail:'+actor.uuid,()=>this.#unsocketNow(actor,hostItemId,gemItemId));
  }
  static async #unsocketNow(actor, hostItemId, gemItemId) {
    const host = actor.items.get(hostItemId);
    if (!host) return null;
    if(host.type==='toilerAffinity'||actor.items.get(gemItemId)?.flags?.crichtonis?.toilerShard)return ui.notifications.warn('A body-grown Toiler Gem cannot be unsocketed. Removal is a separate lethal story event.');
    const context = contextKeyForHost(host);
    const coreLocked = host.system?.assetSystems?.coreGemLocked === true || host.system?.vehicleSystems?.coreGemLocked === true || /robot|golem/.test(String(context || '').toLowerCase());
    if (coreLocked && !game.user?.isGM) return ui.notifications.warn('Only the WasteMaster can remove an identity-critical robot/golem core gem.');
    if (coreLocked) {
      const ok = await confirmCricDialog({ title: 'Remove Identity-Critical Core Gem?', content: `<p>${foundry.utils.escapeHTML(host.name)} treats this gem as an identity-critical core. Removing it can disable the actor, wipe memory/direction, destroy the body, or require Wastemaster adjudication.</p>` });
      if (!ok) return host;
      const notes = [host.system?.notes, 'WM removed identity-critical core gem; adjudicate wipe/disable/destroy consequence.'].filter(Boolean).join('\n');
      await host.update({ 'system.notes': notes, 'system.assetSystems.coreGemRemoved': true });
    }
    const next = (host.system?.embeddedGems ?? []).filter(id => id !== gemItemId);
    await host.update({ 'system.embeddedGems': next });
    await this.refresh(actor, host.id);
    ui.notifications.info(`Gem removed from ${host.name}.`);
    return host;
  }

  static async refresh(actor, hostItemId = '') {
    const prior=refreshQueues.get(actor)??Promise.resolve();
    const next=prior.catch(()=>{}).then(()=>this.#refreshNow(actor,hostItemId));
    refreshQueues.set(actor,next);
    try{return await next;}finally{if(refreshQueues.get(actor)===next)refreshQueues.delete(actor);}
  }
  static async #refreshNow(actor, hostItemId) {
    // Deleted hosts have no loop iteration below. Remove only generated
    // effects/actions, never the physical Gem inventory.
    const orphanEffects = actor.effects.filter(e => e.flags?.crichtonis?.gemHostItemId && !actor.items.get(e.flags.crichtonis.gemHostItemId)).map(e => e.id);
    const orphanActions = actor.items.filter(i => i.flags?.crichtonis?.gemGranted && i.flags?.crichtonis?.hostItemId && !actor.items.get(i.flags.crichtonis.hostItemId)).map(i => i.id);
    if(orphanEffects.length) await actor.deleteEmbeddedDocuments('ActiveEffect', orphanEffects);
    if(orphanActions.length) await actor.deleteEmbeddedDocuments('Item', orphanActions);
    const hosts = hostItemId
      ? [actor.items.get(hostItemId)].filter(Boolean)
      : actor.items.filter(item =>
          gemSocketCapacity(item) > 0
          || (item.system?.embeddedGems??[]).length > 0
          || (item.system?.installedUpgrades??[]).length > 0
          || actor.effects.some(e => e.flags?.crichtonis?.gemHostItemId === item.id)
          || actor.items.some(i => i.flags?.crichtonis?.gemGranted && i.flags?.crichtonis?.hostItemId === item.id)
        );
    for (const host of hosts) {
      const oldEffects = actor.effects.filter(e => e.flags?.crichtonis?.gemHostItemId === host.id).map(e => e.id);
      if (oldEffects.length) await actor.deleteEmbeddedDocuments('ActiveEffect', oldEffects);
      const oldAbilities = actor.items.filter(i => i.flags?.crichtonis?.gemGranted && i.flags?.crichtonis?.hostItemId === host.id).map(i => i.id);
      if (oldAbilities.length) await actor.deleteEmbeddedDocuments('Item', oldAbilities);

      const gems = this.socketedGems(actor, host);
      const activeHost = hostSocketEffectsActive(host);
      const overCapacity = (host.system?.embeddedGems??[]).length > gemSocketCapacity(host);
      const reconciliation = overCapacity ? 'Ordinary socket capacity exceeded: effects suspended until Gems are removed or slots restored.' : '';
      const socketSummary = gems.map(g => `${g.name}${g.system?.gemSize ? ` (${g.system.gemSize})` : ''}`).join(', ');
      await host.update({
        'system.gemPowerSource': socketSummary ? `${activeHost ? 'Powered/enhanced' : 'Socketed inactive'} by ${socketSummary}` : '',
        'system.socketedGemSummary': socketSummary,
        'system.socketedGemEffects': [...(reconciliation?[reconciliation]:[]), ...gems.map(gem => `${activeHost ? '' : '[Inactive host] '}${socketEffectSummary(gem, host)}`)],
        'system.socketedGemDetails': gems.map(socketDetail)
      });
      const effectsToCreate = [];
      const abilitiesToCreate = [];
      if (!activeHost) continue;
      for (const gem of gems) {
        const contextKey = contextKeyForHost(host);
        const contextChanges = activeEffectChangesFromContext(contextEffectForGem(gem, contextKey) ?? {});
        const changes = [...effectChangesForGem(gem), ...contextChanges];
        if (changes.length) {
          effectsToCreate.push({
            name: `${host.name} + ${gem.name}`,
            img: gem.img,
            origin: gem.uuid,
            disabled: false,
            changes,
            flags: { crichtonis: { gemEffect: true, gemId: gem.id, gemHostItemId: host.id, contextKey } }
          });
        }
        abilitiesToCreate.push(...derivedAbilityData(gem, host));
      }
      if (effectsToCreate.length) await actor.createEmbeddedDocuments('ActiveEffect', effectsToCreate);
      if (abilitiesToCreate.length) await actor.createEmbeddedDocuments('Item', abilitiesToCreate);
    }
  }
}
