import {projectedConditionChanges,groupStatus} from './comet-condition-stack.mjs';
import {activeWM,serialFor} from './comet-integrity.mjs';
import {sameActor} from './comet-token-instances.mjs';
import { CrichtonisWoundService } from './wound-service.mjs';
const LIMB_LABELS = {
  head: 'Head',
  leftArm: 'Left Arm',
  rightArm: 'Right Arm',
  torso: 'Torso',
  leftLeg: 'Left Leg',
  rightLeg: 'Right Leg',
  handsFeet: 'Hands / Feet', leftHand: 'Left Hand', rightHand: 'Right Hand', leftFoot: 'Left Foot', rightFoot: 'Right Foot'
};

const LIMB_ATTRIBUTE_PENALTIES = {
  head: ['mind', 'precision', 'tact'],
  leftArm: ['power'],
  rightArm: ['power'],
  torso: ['resistance'],
  leftLeg: ['power'],
  rightLeg: ['power'],
  handsFeet: ['tact'], leftHand: ['tact'], rightHand: ['tact'], leftFoot: ['tact'], rightFoot: ['tact']
};

export const CRIC_CONDITION_DEFINITIONS = {
  'crichtonis.on-fire': { id: 'crichtonis.on-fire', name: 'On Fire / Burning', img: 'icons/svg/fire.svg', severity: 1, duration: 'until extinguished', curable: 'Extinguish flames or receive treatment.', automationMode: 'prompt', modifiers: {} },
  'crichtonis.starving': { id: 'crichtonis.starving', name: 'Starving', img: 'icons/svg/chest.svg', severity: 1, duration: 'until fed', curable: 'Eat sufficient rations and rest.', modifiers: { resistance: -1 } },
  'crichtonis.dehydrated': { id: 'crichtonis.dehydrated', name: 'Dehydrated', img: 'systems/crichtonis/assets/icons/status/droplet.svg', severity: 1, duration: 'until watered', curable: 'Drink sufficient clean water and rest.', modifiers: { resistance: -1, speedPenalty: 5 } },
  'crichtonis.irradiated': { id: 'crichtonis.irradiated', name: 'Irradiated / Glowing Plague', img: 'icons/svg/biohazard.svg', severity: 1, duration: 'ongoing', curable: 'Wastemaster adjudicated treatment.', modifiers: {} },
  'crichtonis.dysentery': { id: 'crichtonis.dysentery', name: 'Dysentery', img: 'icons/svg/blood.svg', severity: 1, duration: 'ongoing', curable: 'Medicine, clean water, and rest.', modifiers: { resistance: -1 } },
  'crichtonis.gangrene': { id: 'crichtonis.gangrene', name: 'Gangrene', img: 'icons/svg/acid.svg', severity: 2, duration: 'ongoing', curable: 'Surgery, medicine, or amputation.', modifiers: { resistance: -2 } },
  'crichtonis.frostbite': { id: 'crichtonis.frostbite', name: 'Frostbite', img: 'systems/crichtonis/assets/icons/status/ice-aura.svg', severity: 1, duration: 'until treated', curable: 'Warmth, shelter, and medicine.', modifiers: { precision: -1, speedPenalty: 5 } },
  'crichtonis.burned': { id: 'crichtonis.burned', name: 'Burned', img: 'icons/svg/fire.svg', severity: 1, duration: 'until treated', curable: 'Medicine and rest.', modifiers: {} },
  'crichtonis.concussed': { id: 'crichtonis.concussed', name: 'Concussed', img: 'systems/crichtonis/assets/icons/status/daze.svg', severity: 1, duration: 'scene/rest', curable: 'Rest or medical treatment.', modifiers: { mind: -1, tact: -1 } },
  'crichtonis.head-trauma': { id: 'crichtonis.head-trauma', name: 'Head Trauma', img: 'systems/crichtonis/assets/icons/status/daze.svg', severity: 2, duration: 'ongoing', curable: 'Medicine and Wastemaster adjudication.', modifiers: {} },
  'crichtonis.blinded': { id: 'crichtonis.blinded', name: 'Blinded', img: 'icons/svg/blind.svg', severity: 1, duration: 'until sight restored', curable: 'Remove cause or treat injury.', modifiers: { precision: -2, tact: -1 } },
  'crichtonis.invisible': { id: 'crichtonis.invisible', name: 'Invisible', img: 'icons/svg/invisible.svg', severity: 0, duration: 'scene/effect', curable: 'Effect ends.', modifiers: { defenseBonus: 1 } },
  'crichtonis.obscured-by-smoke': { id: 'crichtonis.obscured-by-smoke', name: 'Obscured by Smoke', img: 'systems/crichtonis/assets/icons/status/smoke.svg', severity: 0, duration: 'scene', curable: 'Leave smoke or clear air.', modifiers: { precision: -1 } },
  'crichtonis.in-darkness': { id: 'crichtonis.in-darkness', name: 'In Darkness', img: 'systems/crichtonis/assets/icons/status/daze.svg', severity: 0, duration: 'scene', curable: 'Add light or leave darkness.', modifiers: { precision: -1, tact: -1 } },
  'crichtonis.electrocuted': { id: 'crichtonis.electrocuted', name: 'Electrocuted', img: 'icons/svg/lightning.svg', severity: 1, duration: 'instant/scene', curable: 'End current and recover.', modifiers: { skipTurn: true } },
  'crichtonis.stunned': { id: 'crichtonis.stunned', name: 'Stunned', img: 'systems/crichtonis/assets/icons/status/daze.svg', severity: 1, duration: 'round/scene', curable: 'Recover at the end of the effect or with aid.', automationMode: 'automatic', modifiers: { skipTurn: true, precision: -1, tact: -1 } },
  'crichtonis.paralyzed': { id: 'crichtonis.paralyzed', name: 'Paralyzed', img: 'icons/svg/paralysis.svg', severity: 2, duration: 'ongoing', curable: 'Remove the toxin, injury, or effect causing paralysis.', automationMode: 'automatic', modifiers: { skipTurn: true, speedPenalty: 999 } },
  'crichtonis.poisoned': { id: 'crichtonis.poisoned', name: 'Poisoned', img: 'icons/svg/poison.svg', severity: 1, duration: 'ongoing', curable: 'Antitoxin, medicine, or Wastemaster adjudicated recovery.', automationMode: 'automatic', modifiers: { resistance: -1, damageOverTime: 1 } },
  'crichtonis.bleeding': { id: 'crichtonis.bleeding', name: 'Bleeding', img: 'icons/svg/blood.svg', severity: 1, duration: 'until bandaged', curable: 'Bandage, surgery, or appropriate medicine.', automationMode: 'automatic', modifiers: { damageOverTime: 1 } },
  'crichtonis.acid-burned': { id: 'crichtonis.acid-burned', name: 'Acid-Burned', img: 'icons/svg/acid.svg', severity: 1, duration: 'until neutralized', curable: 'Neutralize acid and treat burns.', automationMode: 'prompt', modifiers: { damageOverTime: 1 } },
  'crichtonis.mounted': { id: 'crichtonis.mounted', name: 'Mounted', img: 'icons/svg/wing.svg', severity: 0, duration: 'while mounted', curable: 'Dismount.', modifiers: { mounted: true } },
  'crichtonis.airborne': { id: 'crichtonis.airborne', name: 'Airborne', img: 'icons/svg/wing.svg', severity: 0, duration: 'while airborne', curable: 'Land.', modifiers: { airborne: true } },
  'crichtonis.overburdened': { id: 'crichtonis.overburdened', name: 'Overburdened', img: 'systems/crichtonis/assets/icons/defaults/feature-icons/weight.svg', severity: 1, duration: 'while overloaded', curable: 'Reduce carried load or use a mount/vehicle.', modifiers: { speedPenalty: 5 } },
  'crichtonis.non-lethal-trauma': { id: 'crichtonis.non-lethal-trauma', name: 'Non-Lethal Trauma', img: 'systems/crichtonis/assets/icons/status/daze.svg', severity: 1, duration: 'until rested/treated', curable: 'Rest, aid, or Wastemaster adjudicated recovery.', modifiers: {} },
  'crichtonis.dying': { id: 'crichtonis.dying', name: 'Dying', img: 'icons/svg/skull.svg', severity: 3, duration: 'until stabilized or dead', curable: 'Stabilize with medical care, healing, or Wastemaster adjudicated aid.', automationMode: 'prompt', modifiers: { dying: true, skipTurn: true } }
};

function normalizeStatusText(value) {
  return String(value ?? '').toLowerCase().replace(/^crichtonis\./, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const CONDITION_ALIASES = {
  'on-fire-burning': 'crichtonis.on-fire',
  'burning': 'crichtonis.on-fire',
  'on-fire': 'crichtonis.on-fire',
  'burn': 'crichtonis.burned',
  'burned': 'crichtonis.burned',
  'starvation': 'crichtonis.starving',
  'starving': 'crichtonis.starving',
  'dehydration': 'crichtonis.dehydrated',
  'dehydrated': 'crichtonis.dehydrated',
  'irradiated-glowing-plague': 'crichtonis.irradiated',
  'glowing-plague': 'crichtonis.irradiated',
  'glow': 'crichtonis.irradiated',
  'shock': 'crichtonis.electrocuted',
  'electric': 'crichtonis.electrocuted',
  'acid': 'crichtonis.acid-burned',
  'acid-burn': 'crichtonis.acid-burned',
  'acid-burned': 'crichtonis.acid-burned',
  'concussion': 'crichtonis.concussed',
  'head-trauma': 'crichtonis.head-trauma',
  'in-darkness': 'crichtonis.in-darkness',
  'darkness': 'crichtonis.in-darkness',
  'smoke': 'crichtonis.obscured-by-smoke',
  'obscured': 'crichtonis.obscured-by-smoke',
  'disease': 'crichtonis.dysentery',
  'diseased': 'crichtonis.dysentery',
  'poison': 'crichtonis.poisoned',
  'poisoned': 'crichtonis.poisoned',
  'bleed': 'crichtonis.bleeding',
  'bleeding': 'crichtonis.bleeding',
  'frost': 'crichtonis.frostbite',
  'frostbite': 'crichtonis.frostbite',
  'non-lethal': 'crichtonis.non-lethal-trauma',
  'nonlethal': 'crichtonis.non-lethal-trauma',
  'non-lethal-trauma': 'crichtonis.non-lethal-trauma'
};

function resolveStatusId(statusId) {
  const raw = String(statusId ?? '').trim();
  if (!raw) return '';
  if (CRIC_CONDITION_DEFINITIONS[raw]) return raw;
  const key = normalizeStatusText(raw);
  if (CONDITION_ALIASES[key]) return CONDITION_ALIASES[key];
  for (const [id, def] of Object.entries(CRIC_CONDITION_DEFINITIONS)) {
    if (normalizeStatusText(id) === key || normalizeStatusText(def.name) === key) return id;
  }
  return raw.startsWith('crichtonis.') ? raw : `crichtonis.${key}`;
}

function getStatusConfig(statusId) {
  const resolved = resolveStatusId(statusId);
  const effects = CONFIG.statusEffects ?? [];
  if (Array.isArray(effects)) return effects.find(entry => entry?.id === resolved || entry?._id === resolved) ?? CRIC_CONDITION_DEFINITIONS[resolved];
  return effects[resolved] ?? CRIC_CONDITION_DEFINITIONS[resolved];
}

function effectByStatus(actor, statusId) {
  return actor.effects.find(effect => Array.from(effect.statuses || []).includes(statusId));
}

function activeEffectData(def, { origin = '', duration = null, severity = null, flags = {} } = {}) {
  const modifiers = def.modifiers ?? {};
  const changes = []; // source ledger; projection reconciles strongest groups once
  return {
    name: def.name,
    img: def.img,
    statuses: [def.id],
    origin,
    disabled: false,
    duration: duration ?? {},
    changes,
    flags: {
      crichtonis: {
        coreStatus: true,
        statusId: def.id,
        severity: Number(severity ?? def.severity ?? 1),
        duration: def.duration ?? '',
        curable: def.curable ?? '',
        automationMode: def.automationMode || (modifiers.damageOverTime || modifiers.skipTurn ? 'prompt' : 'manual'),
        modifiers,
        ...flags
      }
    }
  };
}


const CLOCK_DEFAULTS = {
  'crichtonis.gangrene': { max: 3, nextEffect: 'Apply Gangrene if the wound remains untreated.' },
  'crichtonis.poisoned': { max: 1, nextEffect: 'Resolve poison consequences and damage-over-time.' },
  'crichtonis.dysentery': { max: 1, nextEffect: 'Resolve disease consequences.' },
  'crichtonis.burned': { max: 2, nextEffect: 'Burn worsens or leaves lasting injury if untreated.' },
  'crichtonis.on-fire': { max: 1, nextEffect: 'Burning persists until extinguished.' },
  'crichtonis.frostbite': { max: 2, nextEffect: 'Frostbite worsens if not warmed and treated.' },
  'crichtonis.concussed': { max: 1, nextEffect: 'Concussion symptoms persist until rest/treatment.' },
  'crichtonis.head-trauma': { max: 2, nextEffect: 'Head trauma worsens without medicine or rest.' },
  'crichtonis.non-lethal-trauma': { max: 1, nextEffect: 'Non-lethal trauma may become real injury if ignored.' },
  'crichtonis.bleeding': { max: 1, nextEffect: 'Bleeding continues until bandaged.' },
  'crichtonis.acid-burned': { max: 1, nextEffect: 'Acid burn continues until neutralized.' }
};

function normalizeClock(clock = {}) {
  return {
    id: String(clock.id || foundry.utils.randomID?.() || Math.random().toString(36).slice(2)),
    statusId: resolveStatusId(clock.statusId || ''),
    name: String(clock.name || clock.statusId || 'Condition Clock'),
    source: String(clock.source || ''),
    clockType: String(clock.clockType || 'manual'),
    lastEvent: String(clock.lastEvent || ''),
    limb: String(clock.limb || ''),
    current: Math.max(0, Number(clock.current || 0)),
    max: Math.max(1, Number(clock.max || 3)),
    severity: Math.max(0, Number(clock.severity || 1)),
    nextEffect: String(clock.nextEffect || ''),
    notes: String(clock.notes || ''),
    active: clock.active !== false,
    resolved: !!clock.resolved
  };
}

export class CrichtonisConditionEngine {
  static definitions() {
    return foundry.utils.deepClone(CRIC_CONDITION_DEFINITIONS);
  }

  static conditionForStatus(statusId) {
    const resolved = resolveStatusId(statusId);
    return CRIC_CONDITION_DEFINITIONS[resolved] ?? getStatusConfig(resolved);
  }

  static async apply(actor, statusId, options = {}) {
    const resolved = resolveStatusId(statusId);
    const def = this.conditionForStatus(resolved);
    if (!actor || !def) return null;
    const source=String(options.source||def.name), limb=String(options.targetLimb||options.limb||options.defaultLimbTarget||'');
    const existing = actor.effects.find(e=>!e.disabled && (e.flags?.crichtonis?.statusId===def.id || Array.from(e.statuses??[]).includes(def.id)) && String(e.flags?.crichtonis?.source||'')===source && String(e.flags?.crichtonis?.targetLimb||'')===limb);
    if (existing) return existing;
    const [created] = await actor.createEmbeddedDocuments('ActiveEffect', [activeEffectData(def, { origin: actor.uuid, ...options, flags: { ...(options.flags ?? {}), source, targetLimb: options.targetLimb || options.limb || options.defaultLimbTarget || '' } })]);
    await this.ensureConditionItem(actor, def, options);
    await this.reconcile(actor);
    if (!options.noClock && CLOCK_DEFAULTS[def.id]) await this.startClock(actor, def.id, { source, limb, clockType:options.clockType||'manual', severity: options.severity ?? def.severity, notes: def.curable || '' });
    return created;
  }

  static async remove(actor, statusId) {
    if (!actor) return null;
    const resolved = resolveStatusId(statusId);
    const matching = actor.effects.filter(effect => Array.from(effect.statuses || []).includes(resolved));
    if (matching.length) await actor.deleteEmbeddedDocuments('ActiveEffect', matching.map(effect => effect.id));
    const autoItems = actor.items.filter(item => item.type === 'condition' && item.flags?.crichtonis?.autoCondition && (item.flags?.crichtonis?.statusId === resolved || item.system?.statusId === resolved));
    if (autoItems.length) await actor.deleteEmbeddedDocuments('Item', autoItems.map(item => item.id));
    await this.reconcile(actor);
    return null;
  }

  static async reconcile(actor) {
    if(!actor?.isOwner&&!game.user?.isGM)return;
    return serialFor('condition-projection:'+(actor.uuid||actor.id),async()=>{
      const updates=[];
      for(const [id,changes] of projectedConditionChanges(actor.effects)){
        const e=actor.effects.get(id);if(!e)continue;
        const actual=Array.from(e.changes??[]).map(c=>({key:c.key,type:c.type,phase:c.phase,value:String(c.value),priority:c.priority}));
        if(JSON.stringify(actual)!==JSON.stringify(changes))updates.push({_id:id,changes});
      }
      if(updates.length)await actor.updateEmbeddedDocuments('ActiveEffect',updates,{cometConditionProjection:true});
    });
  }
  static async removeInstance(actor,id){
    if(!activeWM())throw Error('Active WasteMaster confirms condition treatment.');
    const e=actor.effects.get(id);if(!e?.flags?.crichtonis?.coreStatus||e.flags.crichtonis.wound)throw Error('Not a removable condition source.');
    const status=e.flags.crichtonis.statusId;await actor.deleteEmbeddedDocuments('ActiveEffect',[id]);
    if(!actor.effects.some(e=>e.flags?.crichtonis?.statusId===status))await this.remove(actor,status);else await this.reconcile(actor);
  }

  static async toggle(actor, statusId) {
    const resolved = resolveStatusId(statusId);
    return effectByStatus(actor, resolved) ? this.remove(actor, resolved) : this.apply(actor, resolved);
  }

  static async ensureConditionItem(actor, def, options = {}) {
    const { source = 'automation' } = options;
    const existing = actor.items.find(i => i.type === 'condition' && (i.system?.statusId === def.id || i.name === def.name));
    if (existing) return existing;
    const [created] = await actor.createEmbeddedDocuments('Item', [{
      name: def.name,
      type: 'condition',
      img: def.img,
      system: {
        description: def.description ?? def.name,
        category: 'condition',
        statusId: def.id,
        severity: Number(def.severity ?? 1),
        duration: def.duration ?? '',
        curable: def.curable ?? '',
        modifiers: def.modifiers ?? {},
        automationMode: def.automationMode || ((def.modifiers?.damageOverTime || def.modifiers?.skipTurn) ? 'prompt' : 'manual'),
        passiveEffects: {},
        activationEffects: {}, // display mirror only
        notes: `Added by ${source}.`
      },
      flags: { crichtonis: { autoCondition: true, statusId: def.id } }
    }]);
    return created;
  }

  static woundStatusId(limbKey) {
    return `crichtonis.wounded-${String(limbKey || '').replace(/[A-Z]/g, m => '-' + m.toLowerCase())}`;
  }

  static woundDefinition(limbKey) {
    const id = this.woundStatusId(limbKey);
    const label = LIMB_LABELS[limbKey] ?? limbKey;
    const attributes = LIMB_ATTRIBUTE_PENALTIES[limbKey] ?? [];
    return {
      id,
      name: `Wounded ${label}`,
      img: 'icons/svg/blood.svg',
      severity: 1,
      duration: 'until healed to at least half limb HP',
      curable: 'Restore the limb to at least half HP.',
      modifiers: { woundedLimb: limbKey, halveAttributes: attributes }
    };
  }

  static async syncWound(actor, limbKey, wounded) {
    const def = this.woundDefinition(limbKey);
    const existing = effectByStatus(actor, def.id);
    if (!wounded) {
      if (existing) await actor.deleteEmbeddedDocuments('ActiveEffect', [existing.id]);
      const clocks = foundry.utils.deepClone(actor.system?.conditionClocks ?? []).map(normalizeClock);
      let changed = false;
      for (const clock of clocks) {
        if (clock.statusId === 'crichtonis.gangrene' && String(clock.limb || '') === String(limbKey || '') && !clock.resolved) {
          clock.active = false;
          clock.resolved = true;
          clock.notes = [clock.notes, 'Resolved because the limb is no longer wounded.'].filter(Boolean).join(' ');
          changed = true;
        }
      }
      if (changed) await actor.update({ 'system.conditionClocks': clocks });
      return null;
    }
    const created = await CrichtonisWoundService.syncWound(actor, limbKey, true);
    const label = LIMB_LABELS[limbKey] ?? limbKey;
    if (actor.getFlag?.('crichtonis','openWounds')?.[limbKey]) await this.startClock(actor, 'crichtonis.gangrene', { clockType:'daily', name: `Gangrene Risk: ${label}`, limb: limbKey, source: 'untreated wound', max: 3, nextEffect: 'Apply gangrene if this wound is not treated before the clock fills.', notes: 'Advance during daily upkeep or when the Wastemaster escalates untreated wounds.' });
    return created;
  }


  static async processTurnConditions(actor, { phase = 'startTurn', combat = null } = {}) {
    if (!actor) return [];
    const events = [];
    const key = String(phase || 'startTurn').toLowerCase();
    const dotSeen=new Set();
    const effects = Array.from(actor.effects ?? []).filter(effect => !effect.disabled && !effect.isSuppressed && effect.active!==false && (effect.flags?.crichtonis?.coreStatus || effect.flags?.crichtonis?.statusId));
    effects.sort((a,b)=>Number(b.flags?.crichtonis?.modifiers?.damageOverTime??0)-Number(a.flags?.crichtonis?.modifiers?.damageOverTime??0));
    for (const effect of effects) {
      const flags = effect.flags?.crichtonis ?? {};
      const statusId = flags.statusId || Array.from(effect.statuses || [])[0];
      const def = this.conditionForStatus(statusId) ?? { id: statusId, name: effect.name, modifiers: flags.modifiers ?? {} };
      const modifiers = { ...(def.modifiers ?? {}), ...(flags.modifiers ?? {}) };
      const mode = String(flags.automationMode || def.automationMode || (modifiers.damageOverTime || modifiers.skipTurn ? 'prompt' : 'manual'));
      const clearAutomaticDamage = ['crichtonis.poisoned', 'crichtonis.bleeding'].includes(def.id || statusId);
      if(key.includes('end')&&statusId==='crichtonis.on-fire')events.push(effect.name+': WM confirms exposed limb(s), ongoing consequence and extinguishing.');
      const clearSkip = ['crichtonis.stunned', 'crichtonis.paralyzed', 'crichtonis.electrocuted'].includes(def.id || statusId);
      if (key.includes('start') && modifiers.skipTurn && (mode === 'automatic' || clearSkip)) {
        const enforcement = (() => { try { return game.settings.get('crichtonis', 'skipTurnEnforcement'); } catch (err) { return 'actionLock'; } })();
        const updateData = { 'system.combat.skipNextTurn': true };
        if (enforcement !== 'manual') updateData['system.combat.actionLockedUntilTurn'] = `${combat?.id || 'combat'}:${combat?.round ?? 0}:${combat?.turn ?? 0}`;
        await actor.update(updateData);
        const tokenIds = new Set(actor.getActiveTokens?.().map(t => t.id) ?? []);
        const combatant = combat?.combatants?.find?.(c => sameActor(c.actor,actor) || tokenIds.has(c.tokenId));
        await combatant?.setFlag?.('crichtonis', 'skipNextTurn', true);
        events.push(`${effect.name}: turn/action is denied or severely restricted.`);
      }
      if (key.includes('end') && Number(modifiers.damageOverTime || 0) > 0) {
        if (mode === 'automatic' || clearAutomaticDamage) {
          const dmg = Math.max(1, Number(modifiers.damageOverTime || 1));
          let limb = flags.targetLimb || flags.limb || flags.defaultLimbTarget || effect.getFlag?.('crichtonis','targetLimb') || '';
          if (!limb) limb = 'torso';
          const tick=String(combat?.id??'')+':'+String(combat?.round??0)+':'+String(combat?.turn??0)+':end';
          const group=groupStatus(statusId)+':'+limb;
          if(dotSeen.has(group))continue;
          dotSeen.add(group);if(effect.getFlag('crichtonis','cometLastConditionTick')===tick)continue;await effect.setFlag('crichtonis','cometLastConditionTick',tick);
          await actor.applyDamageToLimb?.(limb, dmg, { source: effect.name, damageType: def.id || statusId, skipDamageCondition:true, targetLimb: limb });
          events.push(`${effect.name}: ${dmg} ongoing damage to ${limb}.`);
        } else if (mode === 'prompt') {
          events.push(`${effect.name}: resolve ongoing damage or recovery prompt manually.`);
        }
      }
    }
    if (events.length) {
      const list = events.map(e => `<li>${foundry.utils.escapeHTML(e)}</li>`).join('');
      await ChatMessage.create({ whisper:game.users.filter(u=>u.isGM).map(u=>u.id), speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(actor.name)} Condition ${foundry.utils.escapeHTML(phase)} Effects</h3><ul>${list}</ul></div>`, flags: { crichtonis: { conditionTurnEffects: true, phase, combatId: combat?.id ?? '' } } });
    }
    return events;
  }


  static async startClock(actor, statusId, options = {}) {
    if (!actor?.update) return null;
    const resolved = resolveStatusId(statusId);
    const def = this.conditionForStatus(resolved) ?? { id: resolved, name: resolved };
    const defaults = CLOCK_DEFAULTS[resolved] ?? {};
    const clocks = foundry.utils.deepClone(actor.system?.conditionClocks ?? []).map(normalizeClock);
    const existing = clocks.find(clock => clock.active && !clock.resolved && clock.statusId === resolved && String(clock.limb || '') === String(options.limb || '') && String(clock.source || '') === String(options.source || ''));
    if (existing) return existing;
    const clock = normalizeClock({
      statusId: resolved,
      name: options.name || def.name,
      source: options.source || 'condition',
      clockType: options.clockType || 'manual',
      limb: options.limb || '',
      current: options.current ?? 0,
      max: options.max ?? defaults.max ?? 3,
      severity: options.severity ?? def.severity ?? 1,
      nextEffect: options.nextEffect || defaults.nextEffect || `Apply ${def.name}.`,
      notes: options.notes || def.curable || ''
    });
    clocks.push(clock);
    await actor.update({ 'system.conditionClocks': clocks });
    return clock;
  }

  static async advanceClocks(actor, { steps = 1, source = 'Wastemaster', clockType = /daily|upkeep/i.test(source)?'daily':'manual', eventId='' } = {}) {
    if (!actor?.update||!activeWM()||!Number.isSafeInteger(steps)||steps<=0) return [];
    return serialFor('condition-clock:'+(actor.isToken?actor.token.uuid:actor.uuid),async()=>{
    const clocks = foundry.utils.deepClone(actor.system?.conditionClocks ?? []).map(normalizeClock);
    const triggered = [];
    for (const clock of clocks) {
      if (!clock.active || clock.resolved || clock.clockType!==clockType || (eventId && clock.lastEvent===eventId)) continue;
      if(eventId) clock.lastEvent=eventId;
      clock.current = Math.min(clock.max, Math.max(0, Number(clock.current || 0) + Number(steps || 1)));
      if (clock.current >= clock.max) {
        clock.active = false;
        clock.resolved = true;
        triggered.push(clock);
      }
    }
    await actor.update({ 'system.conditionClocks': clocks });
    for (const clock of triggered) await this.apply(actor, clock.statusId, { source: clock.source || source, targetLimb:clock.limb, severity: clock.severity, noClock: true });
    if (triggered.length) {
      const list = triggered.map(clock => `<li>${foundry.utils.escapeHTML(clock.name)}: ${foundry.utils.escapeHTML(clock.nextEffect || 'condition triggered')}</li>`).join('');
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="cric-chat-card"><h3>Condition Clocks Advanced</h3><ul>${list}</ul></div>` });
    }
    return triggered;
    });
  }

  static async resolveClock(actor, clockId) {
    const clocks = foundry.utils.deepClone(actor?.system?.conditionClocks ?? []).map(normalizeClock);
    const target = clocks.find(clock => clock.id === clockId);
    if (!target) return null;
    target.active = false;
    target.resolved = true;
    await actor.update({ 'system.conditionClocks': clocks });
    return target;
  }

  static async syncEncumbrance(actor) {
    const overburdened = !!actor?.system?.encumbrance?.overburdened;
    return overburdened ? this.apply(actor, 'crichtonis.overburdened', { source: 'encumbrance' }) : this.remove(actor, 'crichtonis.overburdened');
  }
}
