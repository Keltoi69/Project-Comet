import { showCricDialog } from '../utils/dialog-v14.mjs';
import { confirmedNaturalDamage } from './comet-natural-service.mjs';
import { CometMutationService } from './comet-mutation-service.mjs';
import { CometCreatureService } from './comet-creature-service.mjs';
import { CometCoverService } from './comet-cover-service.mjs';
import { CometRoundService } from './comet-round-service.mjs';
import { CometPsychicService } from './comet-psychic-service.mjs';
import { CrichtonisWoundService } from './wound-service.mjs';
import { CrichtonisConditionEngine } from './condition-engine.mjs';
import { CrichtonisMovementService } from './movement-service.mjs';
import { CrichtonisAreaTemplateService } from './area-template-service.mjs';
import { conditionForDamageType } from '../data/mechanics-taxonomy.mjs';

function formatFlips(flips) {
  return (flips ?? []).map(f => (f ? 'Heads' : 'Tails')).join(', ') || 'None';
}

function limbDifficulty(limb) {
  return { torso: 1, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2, head: 3, leftHand: 3, rightHand: 3, leftFoot: 3, rightFoot: 3, handsFeet: 3, eye: 4, finger: 4, component: 4 }[limb] ?? 1;
}


const CRICHTONIS_CORE_ROLL_ATTRIBUTES = new Set(['mind', 'power', 'resistance', 'precision', 'tact']);
const CRICHTONIS_ROLL_ATTRIBUTE_ALIASES = { will: 'mind', willpower: 'mind', awareness: 'mind', perception: 'mind', insight: 'mind', charisma: 'tact', presence: 'tact', agility: 'precision', dexterity: 'precision', strength: 'power', endurance: 'resistance', stamina: 'resistance' };
function normalizeCrichtonisRollAttribute(value, fallback = 'precision') {
  const key = String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (CRICHTONIS_CORE_ROLL_ATTRIBUTES.has(key)) return key;
  return CRICHTONIS_ROLL_ATTRIBUTE_ALIASES[key] || fallback;
}
function isPendingOrDisabledItem(item) {
  const system = item?.system ?? {};
  return system.disabled === true || system.creationPendingApproval === true || String(system.approvalStatus || '').toLowerCase() === 'pending';
}

function armorCandidates(actor) {
  return actor.items.filter(i => i.type === 'armor' && (i.system?.equipped ?? true)).sort((a, b) => Number(b.system?.itemHealth || 0) - Number(a.system?.itemHealth || 0));
}

function firstTargetActor() {
  const targets = Array.from(game.user?.targets ?? []);
  return targets[0]?.actor ?? null;
}

let lastTurnTriggerKey = '';

function numberFrom(value, fallback = 0) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const match = String(value ?? '').match(/-?\d+/);
  return match ? Number.parseInt(match[0], 10) : fallback;
}

function normalizeText(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function listFrom(value) {
  if (Array.isArray(value)) return value.map(v => normalizeText(v)).filter(Boolean);
  return String(value ?? '').split(/[,;|/]+|\band\b/).map(v => normalizeText(v)).filter(Boolean);
}

function limbAliases(limb) {
  const key = String(limb || 'torso');
  const base = {
    head: ['head', 'helmet', 'face', 'skull'],
    torso: ['torso', 'core', 'body', 'chest', 'abdomen', 'trunk'],
    leftArm: ['left arm', 'arm', 'arms', 'hand', 'hands'],
    rightArm: ['right arm', 'arm', 'arms', 'hand', 'hands'],
    leftLeg: ['left leg', 'leg', 'legs', 'foot', 'feet'],
    rightLeg: ['right leg', 'leg', 'legs', 'foot', 'feet'],
    handsFeet: ['hands feet', 'hands', 'feet', 'hand', 'foot']
  }[key] ?? [key];
  return new Set([...base.map(normalizeText), 'all', 'any', 'full body', 'body']);
}

function coversLimb(item, limb) {
  const aliases = limbAliases(limb);
  const values = [
    ...(Array.isArray(item.system?.limbCoverage) ? item.system.limbCoverage : []),
    item.system?.coverage, item.system?.bodyPart, item.system?.slot, item.system?.notes, item.system?.bonuses
  ];
  const tokens = values.flatMap(listFrom);
  if (!tokens.length) return String(item.system?.slot || '').toLowerCase() === 'body' || limb === 'torso';
  return tokens.some(token => aliases.has(token) || [...aliases].some(a => token.includes(a) || a.includes(token)));
}

function damageTypeMatches(values, damageType) {
  const target = normalizeText(damageType);
  if (!target) return false;
  return listFrom(values).some(v => v === target || target.includes(v) || v.includes(target));
}

function blockerCandidates(actor, limb = 'torso') {
  return actor.items.filter(i => ['armor', 'gear', 'weapon', 'shield', 'container', 'tool'].includes(i.type) && Number(i.system?.itemHealth || 0) > 0 && (i.type !== 'armor' || coversLimb(i, limb))).sort((a, b) => Number(b.system?.itemHealth || 0) - Number(a.system?.itemHealth || 0));
}



async function applyDyingIfNeeded(actor, limbKey, hp, max, options = {}) {
  if (!actor || Number(hp) > 0) return;
  const vital = ['head','torso'].includes(String(limbKey));
  const mode = (() => { try { return game.settings.get('crichtonis', 'dyingAutomationMode'); } catch (err) { return 'vital-or-total'; } })();
  if (mode === 'manual') return;
  if (!vital && mode === 'vital-only') return;
  await actor.update?.({ 'system.combat.dying': true });
  await game.crichtonis?.conditions?.apply?.(actor, 'crichtonis.dying', { source: options.source || 'Damage', targetLimb: limbKey });
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="cric-chat-card cric-warning"><h3>${foundry.utils.escapeHTML(actor.name)} is Dying</h3><p>${foundry.utils.escapeHTML(limbKey)} has reached 0 HP. Apply stabilization, medical intervention, healing, or Wastemaster adjudication.</p></div>`, flags: { crichtonis: { dyingWorkflow: true, actorUuid: actor.uuid, limb: limbKey } } });
}

function blockSelectHtml(actor, limb) {
  const options = blockerCandidates(actor, limb).map(item => `<option value="${item.id}">${foundry.utils.escapeHTML(item.name)} (${item.type}, HP ${Number(item.system?.itemHealth || 0)})</option>`).join('');
  return `<label>Block with item, armor, shield, cover, or gear<select data-cric-blocker-select name="blockerId"><option value="">Auto / none</option>${options}</select></label>`;
}


function attackAttributeFor(item, profile = {}) {
  const explicit = profile.rollAttribute || profile.linkedAttribute || item?.system?.automation?.rollAttribute;
  if (explicit) return normalizeCrichtonisRollAttribute(explicit);
  const text = [item?.type, item?.name, item?.system?.weaponClass, item?.system?.combatProfile?.attackType, item?.system?.damageType, item?.system?.category, item?.system?.subtype]
    .filter(Boolean).join(' ').toLowerCase();
  if (/psy|psychic|gem|divine|miracle|faith|mind/.test(text)) return 'mind';
  if (/melee|unarmed|natural|claw|bite|spear|sword|axe|club|hammer|power/.test(text)) return 'power';
  if (/fear|command|social|tact|song|speech/.test(text)) return 'tact';
  if (/toxin|poison|body|resist|disease|mutation/.test(text)) return 'resistance';
  return 'precision';
}

function actionProfile(item) {
  const system = item?.system ?? {};
  const auto = system.automation ?? {};
  const profile = system.combatProfile ?? {};
  const damageText = profile.damage ?? auto.attackDamage ?? auto.damage ?? system.damage ?? 0;
  const condition = profile.conditionName || auto.conditionName || auto.condition || '';
  const damageType = profile.damageType || auto.attackDamageType || auto.damageType || system.damageType || 'damage';
  const targetDisposition = profile.targetDisposition || (profile.targetClass ? 'enemy' : 'self');
  const rawDifficulty = Number(auto.difficulty || profile.difficulty || 1);
  return {
    enabled: !!(profile.enabled || auto.enabled || profile.attackType || auto.attackType || damageText || condition || profile.targetClass),
    attackType: profile.attackType || auto.attackType || system.weaponClass || item?.type || 'action',
    attackProfileName: profile.attackProfileName || auto.attackProfileName || item?.name || 'Action',
    damage: parseFixedDamage(damageText),
    damageType,
    targetClass: profile.targetClass || auto.targetClass || '',
    targetDisposition,
    targetLimb: profile.targetLimb || 'torso',
    allowCalledShots: profile.allowCalledShots !== false,
    calledShotMultiplier: 1,
    defenseInteraction: profile.defenseInteraction || auto.defenseInteraction || 'standard',
    conditionName: condition,
    appliesCondition: !!(profile.appliesCondition || auto.appliesCondition || condition),
    conditionApplication: profile.conditionApplication || auto.conditionApplication || '',
    rollAttribute: auto.rollAttribute || profile.linkedAttribute || '',
    difficulty: Number.isFinite(rawDifficulty) && rawDifficulty > 0 ? rawDifficulty : 1,
    templateShape: profile.templateShape || auto.templateShape || '',
    rangeTemplate: profile.rangeTemplate || auto.rangeTemplate || system.range || '',
    maxTargets: Number(profile.maxTargets || auto.maxTargets || 0),
    templateDistance: Number(profile.templateDistance || auto.templateDistance || 0),
    templateWidth: Number(profile.templateWidth || auto.templateWidth || 0),
    templateAngle: Number(profile.templateAngle || auto.templateAngle || 0),
    templateColor: profile.templateColor || auto.templateColor || '',
    templatePlaceable: !!(profile.templatePlaceable || auto.templatePlaceable),
    areaAffectsAllies: !!(profile.areaAffectsAllies || auto.areaAffectsAllies),
    areaAffectsEnemies: profile.areaAffectsEnemies !== false && auto.areaAffectsEnemies !== false,
    bonus: Number(auto.bonus || profile.bonus || 0),
    output: auto.output || system.output || profile.sheetImpactType || '',
    effect: auto.effect || system.bonuses || profile.effectSummary || ''
  };
}


// D24–25: ordinary attacks require actual coins and an explicit eligibility
// threshold; a legacy dice expression is never silently converted to damage.
export function parseFixedDamage(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  const text = String(value ?? '').trim();
  if (!text) return 0;
  return /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : null;
}
function applicableSkill(actor, attribute, item, explicitRank) {
  if (Number.isFinite(explicitRank)) return Math.max(0, explicitRank);
  const name = item?.system?.combatProfile?.skill || item?.system?.automation?.skill;
  const weaponClass = String(item?.system?.weaponClass || item?.system?.combatProfile?.attackType || '').toLowerCase();
  const pattern = /ranged|firearm|bow|gun/.test(weaponClass) ? /^(marksman|marksmanship)$/i
    : /melee|unarmed|natural/.test(weaponClass) ? /^(melee combat|melee|unarmed combat)$/i : null;
  const skills = actor.system?.skills ?? [];
  return Math.max(0, ...Array.from(skills).filter(skill =>
    skill.attribute === attribute && (name ? String(skill.name).toLowerCase() === String(name).toLowerCase() : pattern?.test(skill.name)))
    .map(skill => Number(skill.rank) || 0));
}
export function absorbBlockingLayers(incoming, layers) {
  let remaining = Math.max(0, Number(incoming) || 0);
  const seen = new Set(), changes = [];
  for (const layer of layers ?? []) {
    if (!layer?.id || seen.has(layer.id) || layer.applicable !== true) continue;
    seen.add(layer.id);
    const hp = Math.max(0, Number(layer.hp) || 0);
    const block = Math.max(0, Number(layer.block) || 0);
    const absorbed = Math.min(remaining, hp, block);
    remaining -= absorbed;
    changes.push({id:layer.id, absorbed, hp:hp-absorbed, block});
  }
  return {remaining, changes};
}
const fallbackDodgeState = new WeakMap();
async function consumeDodge(actor) {
  const combat = game.combat;
  // Outside a tracked encounter the WM must determine round availability.
  if (!combat?.id) return true;
  const round = String(combat.id) + ':' + String(combat.round ?? 0);
  if (actor.getFlag?.('crichtonis','lastDodgeRound') === round || fallbackDodgeState.get(actor) === round) return false;
  await actor.setFlag?.('crichtonis','lastDodgeRound',round);
  fallbackDodgeState.set(actor,round);
  return true;
}

const pendingDefenseLocks=new Set();
export class CrichtonisCombatService {
  static async resolveWeaponAttack(actor, item, { calledShot = false, limb = 'torso', defense = 'prompt', targetActor = null, blockerId = '', skillRank = null, calledShotThreshold = null } = {}) {
    if (!actor || !item) return null;
    if (CometCreatureService.decision(item)) return CometCreatureService.activate(actor,item);
    if (CometPsychicService.tier(item)) return CometPsychicService.open(actor,item);
    if (item.flags?.crichtonis?.profileRequiresWM) { ui.notifications.warn('Confirm this item-specific profile with the WM before use.'); return null; }
    const natural = await confirmedNaturalDamage(actor,item);
    if(natural===null)return null;
    const damage = natural ?? parseFixedDamage(item.system?.damage);
    if (damage === null) { ui.notifications.warn('This attack requires a WM-confirmed fixed HP damage profile.'); return null; }
    const ammoUse = await actor.consumeAmmoForWeapon(item);
    if (!ammoUse.ok) {
      ui.notifications.warn(ammoUse.message);
      return null;
    }

    const movement = CrichtonisMovementService.calculate(actor);
    const mountedBonus = 0; // D26: only explicit feature bonuses, via roll modifiers.
    const attackDifficulty = calledShot ? (Number.isInteger(calledShotThreshold) && calledShotThreshold > 0 && game.user?.isGM ? calledShotThreshold : limbDifficulty(limb)) : 1;
    const attackAttribute = attackAttributeFor(item, item.system?.combatProfile ?? {});
    const attackRoll = actor.flipCheck(attackAttribute, 1, applicableSkill(actor, attackAttribute, item, skillRank), { forceFlip: true, context: { type: 'attack', item, mounted: !!movement.activeRide, tags: [item.system?.weaponClass, item.system?.damageType, item.system?.combatProfile?.attackType].filter(Boolean) } });
    attackRoll.target = attackDifficulty;
    attackRoll.pass = attackRoll.successes >= attackDifficulty;
    const hit = attackRoll.pass;
    const baseDamage = hit ? damage : 0;

    const result = {
      actor, item, targetActor, calledShot, limb, defense, blockerId,
      attackRoll, hit, mountedBonus, attackAttribute, baseDamage, finalDamage: baseDamage,
      defenseSummary: 'No defense declared.', consequences: [], cometNoAutoCondition: natural!==undefined, damageType: item.system?.damageType ?? 'damage'
    };

    if (targetActor && hit) {
      const defenseState = await this.requestDefense(result);
      if (defenseState === 'pending') return result;
    }
    if (targetActor && hit) await this.applyResolvedDamage(result, targetActor, item, item.system?.damageType ?? 'damage');

    await this.postAttackCard(result, ammoUse);
    return result;
  }

  static async requestDefense(result) {
    const targetActor = result.targetActor;
    if (!targetActor) return 'none';
    const defenderControlled = (() => { try { return game.settings.get('crichtonis', 'defenderControlledDefense'); } catch (err) { return true; } })();
    if (result.defense && result.defense !== 'prompt') {
      await this.resolveDefense(result);
      return 'resolved';
    }
    const shouldPostPlayerDefense = defenderControlled && targetActor.hasPlayerOwner && (game.user?.isGM || !targetActor.isOwner);
    if (shouldPostPlayerDefense) {
      await this.postPendingDefenseCard(result);
      return 'pending';
    }
    const choice = await this.promptDefenseDialog(result);
    if (!choice) {
      result.defense = 'none';
      return 'resolved';
    }
    result.defense = choice.defense;
    result.blockerId = choice.blockerId || '';
    result.useSharedCover=choice.useSharedCover;result.followupDefense=choice.followupDefense;
    await this.resolveDefense(result);
    return 'resolved';
  }

  static async promptDefenseDialog(result) {
    const targetActor = result.targetActor;
    const content = `<form class="crichtonis-dialog"><p><strong>${foundry.utils.escapeHTML(result.actor.name)}</strong> attacks <strong>${foundry.utils.escapeHTML(targetActor.name)}</strong>.</p><p>Attack successes: <strong>${result.attackRoll.successes}</strong>; limb: <strong>${foundry.utils.escapeHTML(result.limb)}</strong>; incoming damage before defense: <strong>${result.baseDamage}</strong>.</p><label>Defense<select name="defense"><option value="dodge">Dodge</option><option value="block">Block</option><option value="mitigation">Mitigate</option><option value="none">No defense</option></select></label>${blockSelectHtml(targetActor, result.limb)}${game.user?.isGM?'<label><input type="checkbox" name="sharedCover"> Confirm intervening shared cover applies</label>':''}<label>Failed dodge follow-up<select name="followup"><option value="none">None</option><option value="mitigation">Mitigation</option><option value="block">Block then mitigate</option></select></label><p class="hint">One dodge attempt per round; a failed dodge permits further defense. A successful dodge does not grant automatic cover or forfeit a turn. Blocking requires a confirmed Block rating; Resistance rolls actual coins.</p></form>`;
    return new Promise(resolve => showCricDialog({
      title: `Defense: ${targetActor.name}`,
      content,
      buttons: {
        apply: { label: 'Resolve Defense', callback: html => { const form = html?.[0]?.querySelector?.('form') ?? html?.querySelector?.('form'); resolve({ defense: form?.defense?.value || 'none', blockerId: form?.blockerId?.value || '', useSharedCover: !!form?.sharedCover?.checked, followupDefense:form?.followup?.value||'none' }); } },
        none: { label: 'No Defense', callback: () => resolve({ defense: 'none', blockerId: '' }) }
      },
      default: 'apply',
      close: () => resolve(null)
    }));
  }

  static async postPendingDefenseCard(result) {
    const targetActor = result.targetActor;
    const content = `<div class="cric-chat-card cric-defense-card"><h3>Defense Needed: ${foundry.utils.escapeHTML(targetActor.name)}</h3><p>${foundry.utils.escapeHTML(result.actor.name)} attacks with <strong>${foundry.utils.escapeHTML(result.item.name)}</strong>.</p><p>Attack successes: <strong>${result.attackRoll.successes}</strong> vs needed <strong>${result.attackRoll.target}</strong>. Incoming damage before defense: <strong>${result.baseDamage}</strong> ${foundry.utils.escapeHTML(result.damageType)} to <strong>${foundry.utils.escapeHTML(result.limb)}</strong>.</p>${blockSelectHtml(targetActor, result.limb)}<label>Failed dodge follow-up<select data-cric-followup><option value="none">None</option><option value="mitigation">Mitigate</option><option value="block">Block then mitigate</option></select></label><label><input type="checkbox" data-cric-cover> Shared cover applies (WM confirms)</label><div class="cric-row-actions"><button type="button" data-cric-defense="dodge">Dodge</button><button type="button" data-cric-defense="block">Block</button><button type="button" data-cric-defense="mitigation">Mitigate</button><button type="button" data-cric-defense="none">No Defense</button></div><p class="hint">Only the defender owner or WasteMaster should click this defense choice.</p></div>`;
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: result.actor }), content, flags: { crichtonis: { pendingDefense: true, actorUuid: result.actor.uuid, itemUuid: result.item.uuid, targetActorUuid: targetActor.uuid, actorId: result.actor.id, itemId: result.item.id, targetActorId: targetActor.id, targetTokenUuid: targetActor.getActiveTokens?.()[0]?.document?.uuid || '', calledShot: result.calledShot, cometNoAutoCondition: result.cometNoAutoCondition, limb: result.limb, attackRoll: result.attackRoll, baseDamage: result.baseDamage, damageType: result.damageType, mountedBonus: result.mountedBonus, attackAttribute: result.attackAttribute } } });
  }

  static async resolvePendingDefenseMessage(message, defense = 'none', blockerId = '',followupDefense='none',useSharedCover=false) {
    const data = message?.flags?.crichtonis;
    if (!data?.pendingDefense) return ui.notifications.warn('This chat card does not contain a pending Crichtonis defense.');
    const tokenDoc = data.targetTokenUuid ? await fromUuid(data.targetTokenUuid).catch(() => null) : null;
    const actor = data.actorUuid ? await fromUuid(data.actorUuid).catch(() => null) : game.actors.get(data.actorId);
    const targetActor = tokenDoc?.actor ?? (data.targetActorUuid ? await fromUuid(data.targetActorUuid).catch(() => null) : game.actors.get(data.targetActorId));
    const item = data.itemUuid ? await fromUuid(data.itemUuid).catch(() => null) : (actor?.items?.get(data.itemId) ?? { name: 'Attack', system: { damageType: data.damageType } });
    if (!targetActor || (!targetActor.isOwner && !game.user?.isGM)) return ui.notifications.warn('Only the defender owner or WasteMaster can resolve this defense.');
    if(!['none','dodge','block','mitigation'].includes(defense)||!['none','block','mitigation'].includes(followupDefense))return ui.notifications.warn('Invalid defense choice.');
    if(!game.user?.isGM){
      await ChatMessage.create({whisper:Array.from(game.users).filter(u=>u.isGM).map(u=>u.id),speaker:ChatMessage.getSpeaker({actor:targetActor}),content:'<p>Defense requested for '+foundry.utils.escapeHTML(targetActor.name)+'; card '+foundry.utils.escapeHTML(message.id)+': '+defense+', follow-up '+followupDefense+'; blocker '+foundry.utils.escapeHTML(blockerId)+'; cover '+String(useSharedCover)+'. WM resolves original card.</p>'});return null;
    }
    if(pendingDefenseLocks.has(message.id))return ui.notifications.warn('Defense already being resolved by this WM.');
    pendingDefenseLocks.add(message.id);
    try {
    // Reserve on the original message before changing HP, so failure cannot silently replay.
    await message.update({flags:{crichtonis:{...data,pendingDefense:false,resolvingDefense:true}}});
    const result = { actor, item, targetActor, calledShot: data.calledShot,followupDefense,useSharedCover, cometNoAutoCondition: data.cometNoAutoCondition, limb: data.limb, defense, blockerId, attackRoll: data.attackRoll, hit: true, mountedBonus: data.mountedBonus || 0, attackAttribute: data.attackAttribute || 'precision', baseDamage: data.baseDamage || 0, finalDamage: data.baseDamage || 0, defenseSummary: 'No defense declared.', consequences: [], damageType: data.damageType || 'damage' };
    await this.resolveDefense(result);
    await this.applyResolvedDamage(result, targetActor, item, data.damageType || item.system?.damageType || 'damage');
    await this.postAttackCard(result, {});
    await message.update?.({ content: `${message.content}<p><em>Resolved by ${foundry.utils.escapeHTML(game.user.name)}: ${foundry.utils.escapeHTML(defense)}.</em></p>`, flags: { crichtonis: { ...data, pendingDefense: false, resolvingDefense:false,resolvedDefense: defense } } });
    return result;
    }finally{pendingDefenseLocks.delete(message.id)}
  }

  static async resolveDefense(result) {
    const { targetActor, attackRoll } = result;
    const defense = String(result.defense || 'none');
    if(result.useSharedCover && !result.sharedCoverResolved && game.user?.isGM && defense!=='dodge'){
      const a=result.actor?.getActiveTokens?.()??[], b=targetActor?.getActiveTokens?.()??[];
      if(a.length===1&&b.length===1&&canvas?.scene){const c=await CometCoverService.resolve(canvas.scene,result.baseDamage,a[0].center,b[0].center);result.coverRemaining=c.remaining;result.finalDamage=c.remaining;result.sharedCoverResolved=true;result.consequences?.push(...c.changes.map(x=>x.name+' absorbed '+x.absorbed+'; '+x.hp+' HP remains.'));}
      else ui.notifications.warn('Shared cover requires unambiguous token positions; adjudicate manually.');
    }
    if (defense === 'dodge') {
      if (!await consumeDodge(targetActor)) {
        result.defenseSummary = 'Dodge already attempted this round. Blocking or mitigation remains available.';
      } else {
        const dodgeRoll = targetActor.flipCheck('precision', 1, 0, { forceFlip: true, context: { type: 'defense', tags: ['dodge'] } });
        if (dodgeRoll.successes >= attackRoll.successes) {
          result.finalDamage = 0;
          result.avoided = true;
          if(Number.isFinite(result.dodgeDistance)&&result.dodgeDistance>0) await CometRoundService.spend(targetActor,result.dodgeDistance,{dodge:true});
          result.defenseSummary = `${targetActor.name} dodged with ${dodgeRoll.successes} successes. Optional legal movement toward cover requires confirmation; no automatic cover or lost turn.`;
          return result;
        }
        result.defenseSummary = `${targetActor.name} failed to dodge (${dodgeRoll.successes} vs ${attackRoll.successes}).`;
      }
      if (['block','mitigation'].includes(result.followupDefense)) {
        const prior = result.defenseSummary;
        result.defense = result.followupDefense;
        await this.resolveDefense(result);
        result.defenseSummary = prior + ' ' + result.defenseSummary;
      }
      return result;
    }

    if (defense === 'mitigation' || defense === 'block') {
      let remaining = result.coverRemaining ?? result.baseDamage;
      let sacrificed = 0;
      if (defense === 'block') {
        const blocker = result.blockerId ? targetActor.items.get?.(result.blockerId) : null;
        const block = Number(blocker?.system?.blockRating ?? blocker?.system?.block ?? 0);
        if (blocker && blockerCandidates(targetActor, result.limb).includes(blocker) && block > 0) {
          const resolved = absorbBlockingLayers(remaining, [{id:blocker.id,hp:blocker.system.itemHealth,block,applicable:true}]);
          const change = resolved.changes[0];
          if(change) await blocker.update({'system.itemHealth':change.hp});
          remaining = resolved.remaining;
          sacrificed = change?.absorbed??0;
        }
        result.blockerId = blocker?.id || '';
        result.blockSacrifice = sacrificed;
      }
      const mitigationRoll = targetActor.flipCheck('resistance', 1, 0, { forceFlip: true, context: { type: 'defense', tags: ['mitigation'] } });
      result.finalDamage = Math.max(0, remaining - mitigationRoll.successes);
      result.defenseSummary = `${targetActor.name} blocks ${sacrificed} damage and mitigates ${mitigationRoll.successes} with Resistance.`;
      return result;
    }

    result.defenseSummary = `${targetActor.name} takes the attack with no defensive action.`;
    return result;
  }

  static async resolveArmorCoverage(actor, limb, damage, damageType, { excludeItemId = '' } = {}) {
    let finalDamage = Math.max(0, Number(damage || 0));
    const notes = [];
    const armor = actor.items.filter(i => i.type === 'armor' && (i.system?.equipped ?? true) && i.id !== excludeItemId && coversLimb(i, limb));
    for (const item of armor) {
      const reduction = Math.max(0, Number(item.system?.damageReduction || 0) + Number(item.system?.armorBonus || 0));
      if (reduction) {
        finalDamage = Math.max(0, finalDamage - reduction);
        notes.push(`${item.name} covers ${limb} and reduces damage by ${reduction}.`);
      }
      if (damageTypeMatches(item.system?.resistDamageTypes, damageType)) {
        finalDamage = Math.max(0, finalDamage - 1);
        notes.push(`${item.name} resists ${damageType}: -1 damage.`);
      }
      if (damageTypeMatches(item.system?.vulnerableDamageTypes, damageType)) {
        finalDamage += 1;
        notes.push(`${item.name} is vulnerable to ${damageType}: +1 damage.`);
      }
    }
    return { finalDamage, notes, armor: armor.map(i => i.name) };
  }

  static async applyResolvedDamage(result, targetActor, source, damageType = 'damage') {
    if (!targetActor || result.finalDamage <= 0) return result;
    const armorResult = await this.resolveArmorCoverage(targetActor, result.limb, result.finalDamage, damageType, { excludeItemId: result.blockerId || '' });
    const dermal = await CometMutationService.confirmDermal(targetActor,result.limb,damageType,armorResult.finalDamage);
    result.finalDamage = Math.max(0,armorResult.finalDamage-dermal);
    if(dermal)result.consequences.push(`D65-M03: ${dermal} HP passive protection.`);
    result.armorSummary = armorResult.notes.join(' ');
    if (result.armorSummary) result.consequences.push(result.armorSummary);
    if (result.finalDamage > 0) {
      await targetActor.applyDamageToLimb(result.limb, result.finalDamage, { source, damageType, skipDamageCondition: result.cometNoAutoCondition, cometAttack:true });
      result.consequences.push(`${targetActor.name} takes ${result.finalDamage} ${damageType || 'damage'} to the ${result.limb}.`);
    } else {
      result.consequences.push(`${targetActor.name}'s armor, block, resistance, or cover absorbs the remaining damage.`);
    }
    return result;
  }

  static async resolveAutomatedAction(actor, item, { calledShot = false, limb = '', defense = 'none', targetActor = null } = {}) {
    if (!actor || !item) return null;
    if (CometCreatureService.decision(item)) return CometCreatureService.activate(actor,item);
    if (CometPsychicService.tier(item)) return CometPsychicService.open(actor,item);
    if (item.flags?.crichtonis?.profileRequiresWM) { ui.notifications.warn('Confirm this action profile with the WM before use.'); return null; }
    const profile = actionProfile(item);
    if (!profile.enabled) return null;
    if (profile.damage === null) { ui.notifications.warn('This action requires a WM-confirmed fixed HP damage profile.'); return null; }
    if (profile.templatePlaceable || CrichtonisAreaTemplateService.isAreaProfile(profile)) await CrichtonisAreaTemplateService.createAreaRegion(actor, item, profile);
    const targets = CrichtonisAreaTemplateService.targetActorsForProfile(actor, profile, targetActor ?? firstTargetActor());
    const targetRequired = profile.targetDisposition !== 'self' && (profile.targetClass || profile.damage || profile.appliesCondition);
    const resolvedTargets = targets.length ? targets : (targetRequired ? [] : [actor]);
    const resolvedLimb = limb || profile.targetLimb || 'torso';
    const difficulty = profile.difficulty;
    const rollAttribute = attackAttributeFor(item, profile);
    const damaging = profile.damage > 0;
    const attackRoll = actor.flipCheck(rollAttribute, difficulty, damaging ? applicableSkill(actor, rollAttribute, item, null) : profile.bonus, { forceFlip: damaging, context: { type: 'action', item, tags: [profile.attackType, profile.damageType, profile.templateShape, profile.rangeTemplate].filter(Boolean) } });
    if (damaging && calledShot && profile.allowCalledShots) {
      attackRoll.target = Math.max(attackRoll.target, limbDifficulty(resolvedLimb));
      attackRoll.pass = attackRoll.successes >= attackRoll.target;
    }
    const hit = attackRoll.pass;
    const baseDamage = hit ? profile.damage : 0;

    const result = {
      actor, item, targetActor: resolvedTargets[0] ?? null, targets: resolvedTargets, calledShot, limb: resolvedLimb, defense,
      attackRoll, attackAttribute: rollAttribute, hit, mountedBonus: 0, baseDamage, finalDamage: baseDamage,
      defenseSummary: resolvedTargets.length ? 'No defense declared.' : (targetRequired ? 'No target selected.' : 'Self/utility action.'),
      consequences: [], actionProfile: profile, templateSummary: CrichtonisAreaTemplateService.templateSummary(profile)
    };

    if (hit) {
      for (const oneTarget of resolvedTargets) {
        const perTarget = { ...result, targetActor: oneTarget, finalDamage: baseDamage, defenseSummary: oneTarget ? 'No defense declared.' : result.defenseSummary, consequences: [] };
        if (oneTarget && oneTarget.id !== actor.id && baseDamage > 0) {
          const defenseState = await this.requestDefense(perTarget);
          if (defenseState === 'pending') continue;
        }
        if (oneTarget && perTarget.finalDamage > 0) {
          await this.applyResolvedDamage(perTarget, oneTarget, item, profile.damageType);
          result.consequences.push(...(perTarget.consequences ?? []));
        }
        if (oneTarget && !perTarget.avoided && profile.appliesCondition && profile.conditionName) {
          await CrichtonisConditionEngine.apply(oneTarget, profile.conditionName, { source: item.name, damageType: profile.damageType, conditionApplication: profile.conditionApplication });
          result.consequences.push(`${oneTarget.name} gains ${profile.conditionName}.`);
        }
      }
    }
    await this.postActionCard(result);
    return result;
  }

  static async postActionCard(result) {
    const { item, actor, targetActor, attackRoll, hit, actionProfile: profile } = result;
    const consequencesHtml = result.consequences.length ? `<ul>${result.consequences.map(c => `<li>${foundry.utils.escapeHTML(c)}</li>`).join('')}</ul>` : '';
    const content = `
      <div class="cric-chat-card cric-combat-card">
        <h3>${foundry.utils.escapeHTML(item.name)}</h3>
        <p>Action profile: <strong>${foundry.utils.escapeHTML(profile.attackProfileName || profile.attackType || item.type)}</strong></p>
        <p>Target: <strong>${(result.targets ?? []).length ? foundry.utils.escapeHTML((result.targets ?? []).map(t => t.name).join(', ')) : (targetActor ? foundry.utils.escapeHTML(targetActor.name) : (profile.targetDisposition === 'self' ? foundry.utils.escapeHTML(actor.name) : 'None selected'))}</strong></p>
        <p>Area/Template: <strong>${foundry.utils.escapeHTML(result.templateSummary || 'single selected target')}</strong></p>
        <p>Called shot: <strong>${result.calledShot ? foundry.utils.escapeHTML(result.limb) : 'No'}</strong></p>
        <p>${foundry.utils.escapeHTML(result.attackAttribute || profile.rollAttribute)} flips: ${formatFlips(attackRoll.flips)}</p>
        <p>Successes: <strong>${attackRoll.successes}</strong> vs needed <strong>${attackRoll.target}</strong></p>
        <p><strong>${hit ? 'Success' : 'Failure'}</strong></p>
        ${hit && result.baseDamage ? `<p>Damage: <strong>${result.finalDamage}</strong> ${foundry.utils.escapeHTML(profile.damageType || 'damage')}</p>` : ''}
        ${profile.appliesCondition ? `<p>Condition: <strong>${foundry.utils.escapeHTML(profile.conditionName || 'unspecified')}</strong></p>` : ''}
        <p>${foundry.utils.escapeHTML(result.defenseSummary)}</p>
        ${profile.output ? `<p>${foundry.utils.escapeHTML(profile.output)}</p>` : ''}
        ${profile.effect ? `<p>${foundry.utils.escapeHTML(profile.effect)}</p>` : ''}
        ${consequencesHtml}
      </div>`;
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { crichtonis: { automatedActionResult: true, itemId: item.id } } });
  }

  static async postAttackCard(result, ammoUse = {}) {
    const { item, actor, targetActor, attackRoll, hit } = result;
    const ammoHtml = ammoUse?.ammo
      ? `<p>Ammunition: <strong>${ammoUse.ammo.name}</strong> | Spent: <strong>${ammoUse.spent || 0}</strong></p>`
      : (item.system?.consumesAmmo ? `<p>${ammoUse.message}</p>` : '');
    const consequencesHtml = result.consequences.length ? `<ul>${result.consequences.map(c => `<li>${foundry.utils.escapeHTML(c)}</li>`).join('')}</ul>` : '';
    const content = `
      <div class="cric-chat-card cric-combat-card">
        <h3>${foundry.utils.escapeHTML(item.name)}</h3>
        <p>Target: <strong>${targetActor ? foundry.utils.escapeHTML(targetActor.name) : 'None selected'}</strong></p>
        <p>Called shot: <strong>${result.calledShot ? foundry.utils.escapeHTML(result.limb) : 'No'}</strong></p>
        <p>${foundry.utils.escapeHTML(result.attackAttribute || 'precision')} flips: ${formatFlips(attackRoll.flips)}</p>
        <p>Attack successes: <strong>${attackRoll.successes}</strong> vs needed <strong>${attackRoll.target}</strong></p>
        <p>Mounted/vehicle bonus: <strong>${result.mountedBonus}</strong></p>
        ${ammoHtml}
        <p><strong>${hit ? 'Hit' : 'Miss'}</strong></p>
        ${hit ? `<p>Base damage: <strong>${result.baseDamage}</strong> ${foundry.utils.escapeHTML(item.system?.damageType || 'damage')} | Final damage: <strong>${result.finalDamage}</strong></p>` : ''}
        <p>${foundry.utils.escapeHTML(result.defenseSummary)}</p>
        ${result.armorSummary ? `<p>${foundry.utils.escapeHTML(result.armorSummary)}</p>` : ''}
        ${consequencesHtml}
      </div>`;
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { crichtonis: { combatResult: true } } });
  }


  static initiativeCheck(actor) {
    const precision = CrichtonisWoundService.effectiveAttribute(actor, 'precision');
    const roll = actor.flipCheck('precision', 1, 0, { forceFlip: true, context: { type: 'initiative', forceFlip: true, tags: ['initiative', 'precision'] } });
    const subtotal = Number(roll.successes || 0) + precision;
    const enemyTieBump = 0; // D27b: no NPC tie advantage; tracker tie workflow pending.
    return { roll, precision, subtotal, initiative: subtotal + enemyTieBump, enemyTieBump };
  }

  static async rollInitiativeForSelected() {
    let combat = game.combat ?? null;
    const selectedTokens = canvas?.tokens?.controlled?.length ? canvas.tokens.controlled : [];
    if (!combat && selectedTokens.length && canvas?.scene?.id) combat = await Combat.create({ scene: canvas.scene.id, active: true });
    const tokens = selectedTokens.length ? selectedTokens : (combat?.combatants?.map(c => c.token?.object).filter(Boolean) ?? []);
    if (!tokens.length) return ui.notifications.warn('Select tokens on an active scene or create a combat encounter before rolling Crichtonis initiative.');
    if (!combat) return ui.notifications.warn('An active scene is required to create a Combat Tracker encounter for selected tokens.');
    const ids=[];
    for (const token of tokens) {
      const actor=token.actor;
      if(!actor?.flipCheck)continue;
      let combatant=combat.combatants.find(c=>c.tokenId===token.id);
      if(!combatant && game.user.isGM) {
        const created=await combat.createEmbeddedDocuments('Combatant',[{tokenId:token.id,sceneId:canvas.scene?.id,actorId:actor.id,hidden:token.document?.hidden??false}]);
        combatant=created[0];
      }
      if(combatant?.initiative==null&&combatant)ids.push(combatant.id);
    }
    if(ids.length)await combat.rollInitiative(ids);
    return ids.length;
  }

  static async onCombatTurn(combat) {
    // Post-update workflow is executed by the single designated active WM only.
    if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;
    const combatant = combat?.combatant;
    if (!combatant) return;
    const turnKey = `${combat?.id ?? ''}:${combat?.round ?? 0}:${combat?.turn ?? 0}`;
    if (turnKey !== lastTurnTriggerKey) {
      lastTurnTriggerKey = turnKey;
      const combatants = Array.from(combat?.turns ?? combat?.combatants ?? []);
      const currentIndex = Number(combat?.turn ?? -1);
      const shouldProcessPrevious = combatants.length && (currentIndex > 0 || Number(combat?.round || 0) > 1);
      const previous = shouldProcessPrevious ? combatants[(currentIndex - 1 + combatants.length) % combatants.length] : null;
      if (previous?.actor && previous !== combatant) { await CometPsychicService.endTurn(previous.actor,combat,turnKey); await CometCreatureService.endTurn(previous.actor,combat); await CrichtonisConditionEngine.processTurnConditions?.(previous.actor, { phase: 'endTurn', combat }); await game.crichtonis?.modifiers?.processTurnTriggers?.(previous.actor, { phase: 'endTurn', combat }); }
      if (combatant.actor) { await CometCreatureService.startTurn(combatant.actor,combat); await CrichtonisConditionEngine.processTurnConditions?.(combatant.actor, { phase: 'startTurn', combat }); await game.crichtonis?.modifiers?.processTurnTriggers?.(combatant.actor, { phase: 'startTurn', combat }); }
    }
    const skip = combatant.getFlag?.('crichtonis', 'skipNextTurn') || combatant.actor?.system?.combat?.skipNextTurn;
    if (!skip || !combatant.actor) return;
    const enforcement = (() => { try { return game.settings.get('crichtonis', 'skipTurnEnforcement'); } catch (err) { return 'actionLock'; } })();
    await combatant.actor.update({ 'system.combat.skipNextTurn': false, 'system.combat.actionLockedUntilTurn': '' });
    await combatant.unsetFlag?.('crichtonis', 'skipNextTurn');
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: combatant.actor }), content: `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(combatant.actor.name)} skips this turn</h3><p>Skip-turn state has been cleared. Any cover remains until the actor leaves it or the Wastemaster clears it.</p><p class="hint">Skip-turn enforcement mode: ${foundry.utils.escapeHTML(enforcement)}.</p></div>` });
    if (enforcement === 'advanceTracker' && game.user?.isGM && combat?.nextTurn) await combat.nextTurn();
  }

  static async applyDamage(actor, limb, damage, options = {}) {
    if(actor.type!=='vehicle' && limb==='handsFeet' && actor.type==='character') {ui.notifications.warn('Choose the specific hand or foot. Legacy combined injury is retained for WM review.');return null;}
    const limbData = foundry.utils.getProperty(actor.system, `limbs.${limb}`);
    if (!limbData) return null;
    const previousHp=Number(limbData.hp||0);
    const newHp = Math.max(0, previousHp - Number(damage || 0));
    const wounded = newHp * 2 < Number(limbData.max || 0);
    await actor.update({ [`system.limbs.${limb}.hp`]: newHp, [`system.limbs.${limb}.wounded`]: wounded });
    if(options.cometAttack) await CometMutationService.onAttackDamage(actor,Math.max(0,previousHp-newHp));
    await CrichtonisConditionEngine.syncWound(actor, limb, wounded);
    await applyDyingIfNeeded(actor, limb, newHp, Number(limbData.max || 0), options);
    const statusId = options?.skipDamageCondition ? null : options?.condition || conditionForDamageType(options?.damageType);
    if (statusId) await CrichtonisConditionEngine.apply(actor, statusId, { source: 'damage', damageType: options?.damageType || '', targetLimb: options?.targetLimb || limb });
    return { limb, hp: newHp, wounded, statusId, dying: newHp <= 0 };
  }
}
