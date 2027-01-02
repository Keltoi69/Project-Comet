import {isInstalledDraft,heartRescueEligible} from './comet-v35-effects.mjs';
import {defenseReceipt,advanceDefenseReceipt} from './comet-defense-receipt.mjs';
import {combatParticipantsIssue,combatTargetIssue} from './comet-combat-target.mjs';
import {escapeMarkup} from '../utils/comet-safe-markup.mjs';
import {preflightDirect,attackGeometryIssue} from './comet-range-service.mjs';
import {receiptFor} from '../ui/comet-coin-renderer.mjs';
import {confirmedSkillRank} from '../data/comet-skill-examples.mjs';
import {itemDenied,activeWM,serialFor} from './comet-integrity.mjs';
import {actorKey,sameActor,resolveActor} from './comet-token-instances.mjs';
import {CometProfileEngine,abilityRoute,catalogProfile} from './comet-profile-engine.mjs';
import { CometAbilityRegistry } from './comet-ability-registry.mjs';
import { confirmCricDialog } from '../utils/dialog-v14.mjs';
import { showCricDialog } from '../utils/dialog-v14.mjs';
import { confirmedNaturalDamage,naturalSnapshot,naturalEligibilityIssue } from './comet-natural-service.mjs';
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

export function limbDifficulty(limb) {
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
  if(item?.flags?.crichtonis?.lootSuggestion)return true;
  const system = item?.system ?? {};
  return itemDenied(item);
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
    leftArm: ['left arm', 'arm', 'arms'],
    leftHand:['left hand','hand','hands','hands feet'],rightHand:['right hand','hand','hands','hands feet'],leftFoot:['left foot','foot','feet','hands feet'],rightFoot:['right foot','foot','feet','hands feet'],
    rightArm: ['right arm', 'arm', 'arms'],
    leftLeg: ['left leg', 'leg', 'legs'],
    rightLeg: ['right leg', 'leg', 'legs'],
    handsFeet: ['hands feet', 'hands', 'feet', 'hand', 'foot']
  }[key] ?? [key];
  return new Set([...base.map(normalizeText), 'all', 'any', 'full body']);
}

function coversLimb(item, limb) {
  const aliases = limbAliases(limb);
  const values = [
    ...(Array.isArray(item.system?.limbCoverage) ? item.system.limbCoverage : []),
    item.system?.coverage, item.system?.bodyPart, item.system?.slot, item.system?.notes, item.system?.bonuses
  ];
  const tokens = values.flatMap(listFrom);
  if (!tokens.length) return String(item.system?.slot || '').toLowerCase() === 'body' || limb === 'torso';
  return tokens.some(token => aliases.has(token));
}

function damageTypeMatches(values, damageType) {
  const target = normalizeText(damageType);
  if (!target) return false;
  return listFrom(values).some(v => v === target || target.includes(v) || v.includes(target));
}

function blockerCandidates(actor, limb = 'torso') {
  return actor.items.filter(i => ['armor', 'gear', 'weapon', 'shield', 'container', 'tool'].includes(i.type) && !isPendingOrDisabledItem(i) && Number(i.system?.itemHealth || 0) > 0 && (i.type !== 'armor' || coversLimb(i, limb))).sort((a, b) => Number(b.system?.itemHealth || 0) - Number(a.system?.itemHealth || 0));
}



async function applyDyingIfNeeded(actor, limbKey, hp, max, options = {}) {
  if (!actor || Number(hp) > 0) return;
  const vital = String(limbKey)==='torso' || options.wmConfirmedDying===true;
  const mode = (() => { try { return game.settings.get('crichtonis', 'dyingAutomationMode'); } catch (err) { return 'vital-or-total'; } })();
  if (mode === 'manual') return;
  if (!vital) return; // local extremity loss is not automatic Dying (head/overwhelming trauma requires WM confirmation)
  if(activeWM()&&heartRescueEligible({combat:game.combat,spent:actor.flags?.crichtonis?.v35HeartRescueEncounter,items:actor.items,limb:limbKey,prior:options.previousHp,hp})&&game.combat.combatants?.some(c=>c.actor?.uuid===actor.uuid)){
    await actor.setFlag('crichtonis','v35HeartRescueEncounter',game.combat.id);
    await actor.update({'system.combat.dying':false});
    await game.crichtonis?.conditions?.remove?.(actor,'crichtonis.dying');
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:'<p>Synthetic Heart: stabilized at 0 Torso HP once this encounter. No HP restored; medical care remains necessary.</p>'});
    return;
  }
  await actor.update?.({ 'system.combat.dying': true });
  await game.crichtonis?.conditions?.apply?.(actor, 'crichtonis.dying', { source: options.source || 'Damage', targetLimb: limbKey });
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="cric-chat-card cric-warning"><h3>${foundry.utils.escapeHTML(actor.name)} is Dying</h3><p>${foundry.utils.escapeHTML(limbKey)} has reached 0 HP. Apply stabilization, medical intervention, healing, or Wastemaster adjudication.</p></div>`, flags: { crichtonis: { dyingWorkflow: true, actorUuid: actor.uuid, limb: limbKey } } });
}

function blockSelectHtml(actor, limb) {
  const options = blockerCandidates(actor, limb).map(item => `<option value="${item.id}">${foundry.utils.escapeHTML(item.name)} (${item.type}, HP ${Number(item.system?.itemHealth || 0)})</option>`).join('');
  return `<label>Block with item, armor, shield, cover, or gear<select data-cric-blocker-select name="blockerId" multiple size="4"><option value="">None (select all applicable layers in listed order)</option>${options}</select></label>`;
}


export function attackAttributeFor(item, profile = {}) {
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
export function applicableSkill(actor, attribute, item, explicitRank) {
  if (Number.isFinite(explicitRank)) return Math.min(3,Math.max(0,Math.trunc(explicitRank)));
  const name = item?.system?.combatProfile?.linkedSkill || item?.system?.automation?.linkedSkill || item?.system?.combatProfile?.skill || item?.system?.automation?.skill;
  const weaponClass = String(item?.system?.weaponClass || item?.system?.combatProfile?.attackType || '').toLowerCase();
  // Generated signature attacks do not establish the same proficiency as carried
  // equipment. Require the WM's explicit relevant selection unless a source link exists.
  if(item?.flags?.crichtonis?.adversaryGeneratedItem&&!name)return 0;
  const pattern = /ranged|firearm|bow|gun/.test(weaponClass) ? /^(marksman|marksmanship)$/i
    : /melee|unarmed|natural/.test(weaponClass) ? /^(melee combat|melee|unarmed combat)$/i : null;
  const skills = actor.system?.skills ?? [];
  return Math.max(0, ...Array.from(skills).filter(skill =>
    skill.attribute === attribute && (name ? String(skill.name).toLowerCase() === String(name).toLowerCase() : pattern?.test(skill.name)))
    .map(confirmedSkillRank));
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
async function consumeDodge(actor) {
 return CometRoundService.commitDodge(actor);
}
const pendingDefenseLocks=new Set();
export class CrichtonisCombatService {
  static isDefenseResolutionActive(id){return pendingDefenseLocks.has(id);}
  static async resolveWeaponAttack(actor, item, { calledShot = false, limb = 'torso', defense = 'prompt', targetActor = null, blockerId = '', skillRank = null, skillName = null, calledShotThreshold = null } = {}) {
    if (!actor || !item || isPendingOrDisabledItem(item) || (!game.user?.isGM&&actor.isOwner===false)) return null;
    const profileIssue=combatTargetIssue(actor,'torso',{damage:false});if(profileIssue)return ui.notifications.warn(profileIssue);
    const routed=abilityRoute(item,actor);
    if(routed?.route==='blocked')return ui.notifications.warn(routed.reason);
    if(routed?.route==='guided'||routed?.route==='gem-context')return CometProfileEngine.guided(actor,item,routed);
    if(routed?.route==='reference'||routed?.route==='passive'||routed?.route==='workflow')return ui.notifications.warn('This is not an active attack profile. Open the source item for its own workflow.');
    if (CometCreatureService.decision(item)||routed?.route==='creature') return game.user?.isGM?CometCreatureService.activate(actor,routed?.sourceItem??item):CometProfileEngine.request(actor,item,routed??abilityRoute(item,actor));
    if (CometPsychicService.tier(item)||routed?.route==='psychic-vampirism') return game.user?.isGM?CometPsychicService.open(actor,routed?.sourceItem??item):CometProfileEngine.request(actor,item,routed??abilityRoute(item,actor));
    if(routed?.route==='mutation')return game.user?.isGM?CometMutationService.activate(actor,routed.sourceItem??item):CometProfileEngine.request(actor,item,routed);

    const utility=item.flags?.crichtonis?.cometRequiredUtility;
    if(utility){
      const owned=actor.items.get(utility.id);
      if(!owned||owned.type!==utility.type||owned.system?.disabled||Number(owned.system?.quantity??1)<=0||Number(owned.system?.itemHealth??0)<=0||owned.type==='armor'&&!owned.system?.equipped)return ui.notifications.warn('The actual usable '+utility.name+' must be carried and, if armor, equipped.');
    }
    if (item.flags?.crichtonis?.profileRequiresWM) { ui.notifications.warn('Confirm this item-specific profile with the WM before use.'); return null; }
    const checkedRange=await preflightDirect(actor,item,targetActor);
    if(!checkedRange)return null;
    const {targetActor: resolvedTarget,...rangeReceipt}=checkedRange;
    targetActor=resolvedTarget;
    const targetIssue=combatTargetIssue(targetActor,calledShot?limb:'torso');if(targetIssue)return ui.notifications.warn(targetIssue);
    const natural = await confirmedNaturalDamage(actor,item,{rangeConfirmed:!rangeReceipt.practice});
    if(natural===null)return null;
    const naturalEvidence=natural!==undefined?JSON.stringify(naturalSnapshot(actor,item)):null;
    const damage = natural ?? (item.system?.damage===undefined||item.system?.damage===null||String(item.system.damage).trim()===''?null:parseFixedDamage(item.system.damage));
    if (damage === null) { ui.notifications.warn('This attack requires a WM-confirmed fixed HP damage profile.'); return null; }
    limb=calledShot?limb:'torso';
    if(targetActor){
      const cover=CometCoverService.targeting(actor,targetActor,limb,rangeReceipt);
      if(cover.requiresWM&&cover.ambiguous?.length&&(!game.user?.isGM||!await confirmCricDialog({title:'Ambiguous cover geometry',content:'<p>Confirm hit location, elevation, level and directional line of attack before proceeding. The WM can select applicable cover in defense resolution.</p>'})))return ui.notifications.warn('WasteMaster must confirm ambiguous cover before attacking.');
      if(cover.full && (!game.user?.isGM || !await confirmCricDialog({title:'Full cover',content:'<p>Ordinary direct targeting is blocked. Confirm an explicit exceptional attack or choose Cancel and attack cover directly.</p>'})))return null;
      if(!CometRoundService.actionAvailable(actor))return ui.notifications.warn('Main action already used.');
    }
    const checkAttribute=attackAttributeFor(item,item.system?.combatProfile??{});
    if(skillName!==null){
      if(skillName==='')skillRank=0;
      else {
        const chosen=Array.from(actor.system?.skills??[]).find(s=>s.name===skillName&&s.attribute===checkAttribute&&s.confirmed!==false);
        if(!chosen)return ui.notifications.warn('Choose a confirmed skill linked to this attack attribute.');
        skillRank=confirmedSkillRank(chosen);
      }
    }
    const staleGeometry=targetActor&&attackGeometryIssue(actor,targetActor,rangeReceipt);
    if(staleGeometry)return ui.notifications.warn(staleGeometry);
    if(naturalEvidence&&(naturalEligibilityIssue(actor,item)||JSON.stringify(naturalSnapshot(actor,item))!==naturalEvidence))return ui.notifications.warn('Natural attack anatomy changed; reopen the attack.');
    const ammoUse = targetActor ? await actor.consumeAmmoForWeapon(item) : {ok:true,message:'Practice flip: no target, no spent ammunition.'};
    if (!ammoUse.ok) {
      ui.notifications.warn(ammoUse.message);
      return null;
    }

    if(targetActor && !ammoUse.actionCommitted && !await CometRoundService.commitMain(actor,'Attack: '+item.name))return null;
    if(targetActor && actor.payItemActivationCost && !await actor.payItemActivationCost(item))return null;
    const movement = CrichtonisMovementService.calculate(actor);
    const mountedBonus = 0; // D26: only explicit feature bonuses, via roll modifiers.
    const attackDifficulty = calledShot ? (Number.isInteger(calledShotThreshold) && calledShotThreshold > 0 && game.user?.isGM ? calledShotThreshold : limbDifficulty(limb)) : 1;
    const attackAttribute = attackAttributeFor(item, item.system?.combatProfile ?? {});
    const attackRoll = actor.flipCheck(attackAttribute, 1, applicableSkill(actor, attackAttribute, item, skillRank), { forceFlip: true, context: { type: 'attack', item, mounted: !!movement.activeRide, tags: [item.system?.weaponClass, item.system?.damageType, item.system?.combatProfile?.attackType,calledShot?'v35-called-shot':null, /ranged|firearm|projectile|bow|gun/i.test([item.system?.combatProfile?.attackType,item.system?.weaponClass,...(item.system?.attackTypes??[])].join(' '))?'v35-ranged-attack':null,item.type==='synapsearm'&&(item.system?.synapsearm?.bondedActorId===actor.id||item.system?.synapsearm?.bondedActorUuid===actor.uuid)?'v35-bonded-synapsearm':null].filter(Boolean) } });
    attackRoll.target = attackDifficulty;
    attackRoll.pass = attackRoll.successes >= attackDifficulty;
    const hit = attackRoll.pass;
    let quality=0;
    if(natural===undefined && !item.system?.referenceOnly && item.type==='weapon' && !/improvised weapon/i.test(item.name)){
      if(String(item.system?.quality).toLowerCase()==='masterful')quality=1;
      if(String(item.system?.quality).toLowerCase()==='poor'&&game.user?.isGM&&targetActor&&await confirmCricDialog({title:'Poor quality',content:'<p>Confirm that this weapon’s damaging function is impaired on this attack (−1 HP).</p>'}))quality=-1;
    }
    const baseDamage = hit ? Math.max(0,damage+quality) : 0;

    const result = {
      actor, item, targetActor, calledShot, limb, defense, blockerId, rangeReceipt,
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
    if (!activeWM()) { await this.postPendingDefenseCard(result); return 'pending'; }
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
      await this.resolveDefense(result);
      return 'resolved';
    }
    result.defense = choice.defense;
    result.blockerId = choice.blockerId || '';
    result.useSharedCover=choice.useSharedCover!==false;result.followupDefense=choice.followupDefense;
    await this.resolveDefense(result);
    return 'resolved';
  }

  static async promptDefenseDialog(result) {
    const targetActor = result.targetActor;
    const content = `<form class="crichtonis-dialog"><p><strong>${foundry.utils.escapeHTML(result.actor.name)}</strong> attacks <strong>${foundry.utils.escapeHTML(targetActor.name)}</strong>.</p><p>Attack successes: <strong>${result.attackRoll.successes}</strong>; limb: <strong>${foundry.utils.escapeHTML(result.limb)}</strong>; incoming damage before defense: <strong>${result.baseDamage}</strong>.</p><label>Defense<select name="defense"><option value="dodge">Dodge</option><option value="block">Block</option><option value="mitigation">Mitigate</option><option value="none">No defense</option></select></label>${blockSelectHtml(targetActor, result.limb)}${game.user?.isGM?'<label><input type="checkbox" name="sharedCover" checked> Apply eligible positioned cover automatically (uncheck for WM override)</label>':''}<label>Failed dodge follow-up<select name="followup"><option value="none">None</option><option value="mitigation">Mitigation</option><option value="block">Block then mitigate</option></select></label><p class="hint">One dodge attempt per round; a failed dodge permits further defense. A successful dodge does not grant automatic cover or forfeit a turn. Blocking requires a confirmed Block rating; Resistance rolls actual coins.</p></form>`;
    return new Promise(resolve => showCricDialog({
      title: `Defense: ${targetActor.name}`,
      content,
      buttons: {
        apply: { label: 'Resolve Defense', callback: html => { const form = html?.[0]?.querySelector?.('form') ?? html?.querySelector?.('form'); resolve({ defense: form?.defense?.value || 'none', blockerId: Array.from(form?.blockerId?.selectedOptions??[]).map(o=>o.value).filter(Boolean), useSharedCover: form?.sharedCover?.checked!==false, followupDefense:form?.followup?.value||'none' }); } },
        none: { label: 'No Defense', callback: () => resolve({ defense: 'none', blockerId: '' }) }
      },
      default: 'apply',
      close: () => resolve(null)
    }));
  }

  static async postPendingDefenseCard(result) {
    const targetActor = result.targetActor;
    const content = `<div class="cric-chat-card cric-defense-card"><h3>Defense Needed: ${foundry.utils.escapeHTML(targetActor.name)}</h3><p>${foundry.utils.escapeHTML(result.actor.name)} attacks with <strong>${foundry.utils.escapeHTML(result.item.name)}</strong>.</p><p>Attack successes: <strong>${result.attackRoll.successes}</strong> vs needed <strong>${result.attackRoll.target}</strong>. Incoming damage before defense: <strong>${result.baseDamage}</strong> ${foundry.utils.escapeHTML(result.damageType)} to <strong>${foundry.utils.escapeHTML(result.limb)}</strong>.</p>${blockSelectHtml(targetActor, result.limb)}<label>Failed dodge follow-up<select data-cric-followup><option value="none">None</option><option value="mitigation">Mitigate</option><option value="block">Block then mitigate</option></select></label><label><input type="checkbox" data-cric-cover checked> Shared cover applies (WM confirms)</label><div class="cric-row-actions"><button type="button" data-cric-defense="dodge">Dodge</button><button type="button" data-cric-defense="block">Block</button><button type="button" data-cric-defense="mitigation">Mitigate</button><button type="button" data-cric-defense="none">No Defense</button></div><p class="hint">Only the defender owner or WasteMaster should click this defense choice.</p></div>`;
    return ChatMessage.create({ whisper:Array.from(game.users??[]).filter(u=>u.isGM||targetActor.testUserPermission?.(u,'OWNER')||result.actor.testUserPermission?.(u,'OWNER')).map(u=>u.id), speaker: ChatMessage.getSpeaker({ actor: result.actor }), content, flags: { crichtonis: { pendingDefense: true, actionProfile:result.actionProfile??null, actorUuid: actorKey(result.actor), itemUuid: result.item.uuid, targetActorUuid: actorKey(targetActor), actorId: result.actor.id, itemId: result.item.id, targetActorId: targetActor.id, targetTokenUuid: result.rangeReceipt?.targetTokenUuid || '', rangeReceipt: result.rangeReceipt, coinVisualReceipt:receiptFor(result.attackRoll,result.item.name), calledShot: result.calledShot, cometNoAutoCondition: result.cometNoAutoCondition, limb: result.limb, attackRoll: result.attackRoll, baseDamage: result.baseDamage, damageType: result.damageType, mountedBonus: result.mountedBonus, attackAttribute: result.attackAttribute } } });
  }

  static async resolvePendingDefenseMessage(message, defense = 'none', blockerId = '',followupDefense='none',useSharedCover=true) {
    const data = message?.flags?.crichtonis;
    if (!data?.pendingDefense) return ui.notifications.warn('This chat card does not contain a pending Crichtonis defense.');
    const tokenDoc = data.targetTokenUuid ? await fromUuid(data.targetTokenUuid).catch(() => null) : null;
    if(data.targetTokenUuid&&!tokenDoc?.actor)return ui.notifications.warn('The exact target token no longer exists. Reconcile this attack manually.');
    const actor = data.actorUuid ? await resolveActor(data.actorUuid) : game.actors.get(data.actorId);
    const targetActor = tokenDoc?.actor ?? (data.targetActorUuid ? await resolveActor(data.targetActorUuid) : game.actors.get(data.targetActorId));
    const item = actor?.items?.get(data.itemId) ?? (data.itemUuid ? await fromUuid(data.itemUuid).catch(() => null) : null);
    if (!targetActor || (!targetActor.isOwner && !game.user?.isGM)) return ui.notifications.warn('Only the defender owner or WasteMaster can resolve this defense.');
    const targetIssue=combatTargetIssue(targetActor,data.limb,{damage:Number(data.baseDamage)>0});if(targetIssue)return ui.notifications.warn(targetIssue);
    if(!['none','dodge','block','mitigation'].includes(defense)||!['none','block','mitigation'].includes(followupDefense))return ui.notifications.warn('Invalid defense choice.');
    if(!game.user?.isGM){
      await ChatMessage.create({whisper:Array.from(game.users).filter(u=>u.isGM).map(u=>u.id),speaker:ChatMessage.getSpeaker({actor:targetActor}),content:'<p>Defense requested for '+foundry.utils.escapeHTML(targetActor.name)+'; card '+foundry.utils.escapeHTML(message.id)+': '+defense+', follow-up '+followupDefense+'; blocker '+foundry.utils.escapeHTML(String(blockerId))+'; cover '+String(useSharedCover)+'. WM resolves original card.</p>'});return null;
    }
    if(game.users?.activeGM && game.users.activeGM.id!==game.user.id)return ui.notifications.warn('The designated active WasteMaster resolves this request.');
    if(!actor || !item || !Number.isFinite(Number(data.baseDamage)) || Number(data.baseDamage)<0)return ui.notifications.warn('Invalid attack receipt; reconcile manually.');
    if(!await confirmCricDialog({title:'Confirm defense receipt',content:'<p>WasteMaster confirms this attack, item, rolled successes and incoming HP on the original card before applying damage. Review player-originated requests.</p>'}))return;
    const participantsIssue=combatParticipantsIssue(actor,[targetActor],data.limb,{damage:Number(data.baseDamage)>0});if(participantsIssue)return ui.notifications.warn(participantsIssue);
    if(!activeWM()||!message.flags?.crichtonis?.pendingDefense||message.flags?.crichtonis?.resolvingDefense)return ui.notifications.warn('Defense status or active WasteMaster changed; reopen the card.');
    if(pendingDefenseLocks.has(message.id))return ui.notifications.warn('Defense already being resolved by this WM.');
    pendingDefenseLocks.add(message.id);
    let receipt=null,reserved=false;
    try {
      receipt=defenseReceipt(message.flags.crichtonis,{defense,userId:game.user.id});
      const persist=async r=>{if(!activeWM()||message.flags?.crichtonis?.defenseReceipt?.state==='reconciled')throw Error('Active WasteMaster or receipt changed during defense.');await message.update({'flags.crichtonis.pendingDefense':false,'flags.crichtonis.resolvingDefense':true,'flags.crichtonis.defenseReceipt':r});receipt=r;};
      const step=async (phase,extra={})=>persist(advanceDefenseReceipt(receipt,phase,extra));
      await persist(receipt);reserved=true;
      const result = { actor, item, targetActor, rangeReceipt:data.rangeReceipt, visualAlreadyPosted:true, calledShot: data.calledShot,followupDefense,useSharedCover, cometNoAutoCondition: data.cometNoAutoCondition, limb: data.limb, defense, blockerId, attackRoll: data.attackRoll, hit: true, mountedBonus: data.mountedBonus || 0, attackAttribute: data.attackAttribute || 'precision', baseDamage: data.baseDamage || 0, finalDamage: data.baseDamage || 0, defenseSummary: 'No defense declared.', consequences: [], damageType: data.damageType || 'damage' };
      await step('defense-started');await this.resolveDefense(result);
      await step('defense-completed');
      await step('damage-started');await this.applyResolvedDamage(result,targetActor,item,data.damageType||item.system?.damageType||'damage');
      await step('damage-completed',{finalDamage:result.finalDamage,avoided:!!result.avoided});
      await step('condition-started');
      if(data.actionProfile?.appliesCondition && data.actionProfile.conditionName && !result.avoided && (result.finalDamage>0 || data.actionProfile.damage===0))await CrichtonisConditionEngine.apply(targetActor,data.actionProfile.conditionName,{source:item.name,targetLimb:result.limb});
      await step('condition-completed');
      await step('card-started');const posted=await this.postAttackCard(result,{});
      await step('card-completed',{resultMessageId:posted?.id??''});
      const committed=advanceDefenseReceipt(receipt,'committed');
      if(!activeWM()||message.flags?.crichtonis?.defenseReceipt?.state==='reconciled')throw Error('Active WasteMaster or receipt changed before final defense receipt.');
      await message.update({content:message.content+'<p><em>Resolved by '+foundry.utils.escapeHTML(game.user.name)+': '+foundry.utils.escapeHTML(defense)+'.</em></p>','flags.crichtonis.pendingDefense':false,'flags.crichtonis.resolvingDefense':false,'flags.crichtonis.resolvedDefense':defense,'flags.crichtonis.defenseReceipt':committed});
      return result;
    }catch(error){
      if(reserved&&activeWM()&&message.flags?.crichtonis?.defenseReceipt?.state!=='reconciled'){
        try{await message.update({'flags.crichtonis.pendingDefense':false,'flags.crichtonis.resolvingDefense':false,'flags.crichtonis.defenseReceipt':{...receipt,state:'needs-reconciliation'}});}catch(markError){console.error('Crichtonis | Could not mark defense receipt for reconciliation',markError);}
      }
      console.error('Crichtonis | Defense resolution interrupted',error);
      return ui.notifications.error('Defense interrupted. Review the original card in the WM defense inbox; do not replay it.');
    }finally{pendingDefenseLocks.delete(message.id)}

  }

  static async resolveDefense(result) {
    if(!result?.targetActor)return result;
    if(!activeWM())throw Error('The active WasteMaster resolves target defenses.');
    return serialFor('defense:'+actorKey(result.targetActor),()=>this._resolveDefense(result));
  }

  static async _resolveDefense(result) {
    const { targetActor, attackRoll } = result;
    const defense = String(result.defense || 'none');
    if(!result.sharedCoverResolved && game.user?.isGM && defense!=='dodge' && result.useSharedCover!==false){
      const geometry=CometCoverService.targeting(result.actor,targetActor,result.limb,result.rangeReceipt);
      const pos=CometCoverService.positions(result.actor,targetActor,result.rangeReceipt)??(geometry.ambiguous?.length?{scene:geometry.scene,a:null,b:null,level:null}:null);
      if(pos){
       if(geometry.ambiguous?.length&&!result.coverOverrideIds){
        const picked=await CometCoverService.chooseOverride(pos.scene,geometry.layers,geometry.ambiguous);
        if(picked===null)throw Error('Cover resolution canceled; review the attack receipt before applying damage.');
        result.coverOverrideIds=picked;
       }
       const c=await CometCoverService.resolve(pos.scene,result.baseDamage,pos.a,pos.b,{limb:result.limb,level:pos.level,overrideIds:result.coverOverrideIds??null});result.coverRemaining=c.remaining;result.finalDamage=c.remaining;result.sharedCoverResolved=true;result.consequences?.push(...c.changes.map(x=>x.name+' absorbed '+x.absorbed+'; '+x.hp+' HP remains.'));}
    }
    if (defense === 'dodge') {
      if (!await consumeDodge(targetActor)) {
        result.defenseSummary = 'Dodge already attempted this round. Blocking or mitigation remains available.';
      } else {
        const dodgeRoll = targetActor.flipCheck('precision', 1, 0, { forceFlip: true, context: { type: 'defense', tags: ['dodge'] } });
        result.defenseCoinReceipt=receiptFor(dodgeRoll,'Dodge');
        if (dodgeRoll.successes >= attackRoll.successes) {
          result.finalDamage = 0;
          result.avoided = true;
          if(Number.isFinite(result.dodgeDistance)&&result.dodgeDistance>0) await CometRoundService.spend(targetActor,result.dodgeDistance,{dodge:true});
          result.defenseSummary = `${targetActor.name} dodged with ${dodgeRoll.successes} successes. Optional legal movement toward cover requires confirmation; no automatic cover or lost turn.`;
          return result;
        }
        result.defenseSummary = `${targetActor.name} failed to dodge (${dodgeRoll.successes} vs ${attackRoll.successes}).`;
      }
      {
        const prior = result.defenseSummary;
        result.defense = ['block','mitigation'].includes(result.followupDefense)?result.followupDefense:'none';
        await this._resolveDefense(result);
        result.defenseSummary = prior + ' ' + result.defenseSummary;
      }
      return result;
    }

    if (defense === 'mitigation' || defense === 'block') {
      let remaining = result.coverRemaining ?? result.baseDamage;
      let sacrificed = 0;
      if (defense === 'block') {
        const ids=[...new Set(Array.isArray(result.blockerId)?result.blockerId:[result.blockerId])].filter(Boolean);
        const candidates=blockerCandidates(targetActor,result.limb);
        const layers=ids.map(id=>candidates.find(i=>i.id===id)).filter(Boolean).map(i=>({id:i.id,hp:i.system.itemHealth,block:Number(i.system.blockRating??i.system.block??0),applicable:true})).filter(l=>l.block>0);
        const resolved=absorbBlockingLayers(remaining,layers);
        for(const change of resolved.changes) await candidates.find(i=>i.id===change.id)?.update({'system.itemHealth':change.hp});
        remaining=resolved.remaining;
        sacrificed=resolved.changes.reduce((n,c)=>n+c.absorbed,0);
        result.blockerId=layers.map(l=>l.id);
        result.blockSacrifice = sacrificed;
      }
      const mitigationRoll = targetActor.flipCheck('resistance', 1, 0, { forceFlip: true, context: { type: 'defense', tags: ['mitigation'] } });
      result.mitigationCoinReceipt=receiptFor(mitigationRoll,'Resistance');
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
    const armor = actor.items.filter(i => i.type === 'armor' && !isPendingOrDisabledItem(i) && (i.system?.equipped ?? true) && Number(i.system?.itemHealth??0)>0 && !(Array.isArray(excludeItemId)?excludeItemId:[excludeItemId]).includes(i.id) && coversLimb(i, limb));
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
    const targetIssue=combatTargetIssue(targetActor,result.limb);if(targetIssue)throw Error(targetIssue);
    const armorResult = await this.resolveArmorCoverage(targetActor, result.limb, result.finalDamage, damageType, { excludeItemId: result.blockerId || '' });
    const dermal = await CometMutationService.confirmDermal(targetActor,result.limb,damageType,armorResult.finalDamage);
    const hull=result.limb==='torso'&&/^(?:physical|impact|bludgeoning|piercing|slashing|cutting)$/i.test(String(damageType))&&targetActor.items.some(i=>!itemDenied(i)&&isInstalledDraft(i,'AU-V35-01'))?2:0;
    result.finalDamage = Math.max(0,armorResult.finalDamage-Math.max(dermal,hull));
    if(hull>dermal)result.consequences.push('Draft Heavy Combat Hull: 2 HP intrinsic torso protection (non-stacking).');
    if(dermal)result.consequences.push(`D65-M03: ${dermal} HP passive protection.`);
    result.armorSummary = armorResult.notes.join(' ');
    if (result.armorSummary) result.consequences.push(result.armorSummary);
    if (result.finalDamage > 0) {
      const hpBefore=Number(targetActor.system?.limbs?.[result.limb]?.hp??0);
      const actual=await targetActor.applyDamageToLimb(result.limb, result.finalDamage, { source, damageType, skipDamageCondition: result.cometNoAutoCondition, cometAttack:true });
      const actualLoss=actual?.loss??Math.max(0,hpBefore-Number(targetActor.system?.limbs?.[result.limb]?.hp??hpBefore));
      try{await CometAbilityRegistry.onInjury(result,targetActor,actualLoss);}
      catch(error){console.error('Crichtonis | Secondary exposure after committed injury',error);result.consequences.push('Secondary exposure needs manual review; the original injury has already been applied.');ui.notifications.warn('Secondary exposure needs manual review. Do not replay this injury.');}
      result.consequences.push(`${targetActor.name} takes ${result.finalDamage} ${damageType || 'damage'} to the ${result.limb}.`);
    } else {
      result.consequences.push(`${targetActor.name}'s armor, block, resistance, or cover absorbs the remaining damage.`);
    }
    return result;
  }

  static async resolveAutomatedAction(actor, item, { calledShot = false, limb = '', defense = 'prompt', targetActor = null } = {}) {
    if (!actor || !item || isPendingOrDisabledItem(item) || (!game.user?.isGM&&actor.isOwner===false)) return null;
    const profileIssue=combatTargetIssue(actor,'torso',{damage:false});if(profileIssue)return ui.notifications.warn(profileIssue);
    const routed=abilityRoute(item,actor);
    if(routed?.route==='blocked')return ui.notifications.warn(routed.reason);
    if(routed?.route==='guided'||routed?.route==='gem-context')return CometProfileEngine.guided(actor,item,routed);
    if(routed?.route==='reference'||routed?.route==='passive'||routed?.route==='workflow')return ui.notifications.warn('This is not an active attack profile. Open the source item for its own workflow.');
    if (CometCreatureService.decision(item)||routed?.route==='creature') return game.user?.isGM?CometCreatureService.activate(actor,routed?.sourceItem??item):CometProfileEngine.request(actor,item,routed??abilityRoute(item,actor));
    if (CometPsychicService.tier(item)||routed?.route==='psychic-vampirism') return game.user?.isGM?CometPsychicService.open(actor,routed?.sourceItem??item):CometProfileEngine.request(actor,item,routed??abilityRoute(item,actor));
    if(routed?.route==='mutation')return game.user?.isGM?CometMutationService.activate(actor,routed.sourceItem??item):CometProfileEngine.request(actor,item,routed);

    if (item.flags?.crichtonis?.profileRequiresWM) { ui.notifications.warn('Confirm this action profile with the WM before use.'); return null; }
    const profile = actionProfile(item);
    if (!profile.enabled) return null;
    if (profile.damage === null) { ui.notifications.warn('This action requires a WM-confirmed fixed HP damage profile.'); return null; }

    const area=CrichtonisAreaTemplateService.isAreaProfile(profile),multi=CrichtonisAreaTemplateService.isMultiTargetProfile(profile);
    let rangeReceipt=null;
    if(profile.targetDisposition!=='self'&&(profile.damage||profile.appliesCondition||profile.targetClass)&&!area&&!multi){
     const checked=await preflightDirect(actor,item,targetActor);if(!checked||checked.practice)return null;const {targetActor:resolvedTarget,...receipt}=checked;targetActor=resolvedTarget;rangeReceipt=receipt;
    }
    const targets = CrichtonisAreaTemplateService.targetActorsForProfile(actor, profile, targetActor);
    const targetRequired = profile.targetDisposition !== 'self' && (profile.targetClass || profile.damage || profile.appliesCondition);
    const resolvedTargets = targets.length ? targets : (targetRequired ? [] : [actor]);
    if(targetRequired&&!resolvedTargets.length)return ui.notifications.warn('Select an eligible target before committing the action.');
    const resolvedLimb = calledShot?(limb || profile.targetLimb || 'torso'):'torso';
    for(const target of resolvedTargets){const issue=combatTargetIssue(target,resolvedLimb,{damage:profile.damage>0});if(issue)return ui.notifications.warn(issue);}
    if(resolvedTargets.some(t=>!sameActor(t,actor)&&CometCoverService.targeting(actor,t,resolvedLimb).full)&&!CrichtonisAreaTemplateService.isAreaProfile(profile)){
      if(!game.user?.isGM||!await confirmCricDialog({title:'Full cover',content:'<p>Confirm the explicit exceptional action can target through full cover.</p>'}))return null;
    }
    if(item.type==='consumable'&&Number(item.system?.consumableData?.uses??item.system?.quantity??0)<=0)return ui.notifications.warn('No uses remain.');
    if(item.type==='toilerAffinity'&&Number(item.system?.affinity?.usesPerDay||0)>0&&Number(item.system?.affinity?.usesSpent||0)>=Number(item.system.affinity.usesPerDay))return ui.notifications.warn('No affinity uses remain.');
    if(item.system?.activation?.actionCost==='main' || profile.damage>0){if(!await CometRoundService.commitMain(actor,'Action: '+item.name))return null;}
    if(actor.payItemActivationCost && !await actor.payItemActivationCost(item))return null;
    if(item.type==='consumable'){const uses=Number(item.system?.consumableData?.uses??item.system?.quantity??0);if(uses<=0)return ui.notifications.warn('No uses remain.');await item.update(item.system?.consumableData?{'system.consumableData.uses':uses-1}:{'system.quantity':uses-1});}
    if(item.type==='toilerAffinity'){const total=Number(item.system?.affinity?.usesPerDay||0),spent=Number(item.system?.affinity?.usesSpent||0);if(total>0){if(spent>=total)return ui.notifications.warn('No affinity uses remain.');await item.update({'system.affinity.usesSpent':spent+1});}}
    if (profile.templatePlaceable || CrichtonisAreaTemplateService.isAreaProfile(profile)) await CrichtonisAreaTemplateService.createAreaRegion(actor, item, profile);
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
      actor, item, targetActor: resolvedTargets[0] ?? null, targets: resolvedTargets, rangeReceipt, calledShot, limb: resolvedLimb, defense,
      attackRoll, attackAttribute: rollAttribute, hit, mountedBonus: 0, baseDamage, finalDamage: baseDamage,
      defenseSummary: resolvedTargets.length ? 'No defense declared.' : (targetRequired ? 'No target selected.' : 'Self/utility action.'),
      consequences: [], actionProfile: profile, templateSummary: CrichtonisAreaTemplateService.templateSummary(profile)
    };

    if (hit) {
      for (const oneTarget of resolvedTargets) {
        const perTarget = { ...result, targetActor: oneTarget, finalDamage: baseDamage, defenseSummary: oneTarget ? 'No defense declared.' : result.defenseSummary, consequences: [] };
        if (oneTarget && !sameActor(oneTarget,actor) && baseDamage > 0) {
          const defenseState = await this.requestDefense(perTarget);
          if (defenseState === 'pending') continue;
        }
        if (oneTarget && perTarget.finalDamage > 0) {
          await this.applyResolvedDamage(perTarget, oneTarget, item, profile.damageType);
          result.consequences.push(...(perTarget.consequences ?? []));
        }
        if (oneTarget && !perTarget.avoided && (perTarget.finalDamage>0 || profile.damage===0) && profile.appliesCondition && profile.conditionName) {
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
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { crichtonis: { automatedActionResult: true, itemId: item.id, coinVisualReceipt:receiptFor(attackRoll,item.name) } } });
  }

  static async postAttackCard(result, ammoUse = {}) {
    const { item, actor, targetActor, attackRoll, hit } = result;
    const ammoHtml = ammoUse?.ammo
      ? `<p>Ammunition: <strong>${escapeMarkup(ammoUse.ammo.name)}</strong> | Spent: <strong>${escapeMarkup(ammoUse.spent || 0)}</strong></p>`
      : (item.system?.consumesAmmo ? `<p>${escapeMarkup(ammoUse.message)}</p>` : '');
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
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { crichtonis: { combatResult: true, coinVisualReceipt: result.visualAlreadyPosted?null:receiptFor(attackRoll,item.name), coinDefenseReceipts:[result.defenseCoinReceipt,result.mitigationCoinReceipt].filter(Boolean) } } });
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
      if (previous?.actor) { await CometPsychicService.endTurn(previous.actor,combat,turnKey); await CometCreatureService.endTurn(previous.actor,combat); await CrichtonisConditionEngine.processTurnConditions?.(previous.actor, { phase: 'endTurn', combat }); await game.crichtonis?.modifiers?.processTurnTriggers?.(previous.actor, { phase: 'endTurn', combat }); }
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
    if(!Number.isFinite(Number(damage))||Number(damage)<0)throw Error('Invalid damage amount.');
    if(options.cometAttack){const issue=combatTargetIssue(actor,limb);if(issue)throw Error(issue);}
    return serialFor('health:'+actorKey(actor),()=>this._applyDamage(actor,limb,damage,options));
  }

  static async _applyDamage(actor, limb, damage, options = {}) {
    if(actor.type!=='vehicle' && limb==='handsFeet' && actor.type==='character') {ui.notifications.warn('Choose the specific hand or foot. Legacy combined injury is retained for WM review.');return null;}
    const limbData = foundry.utils.getProperty(actor.system, `limbs.${limb}`);
    if (!limbData) return null;
    const previousHp=Number(limbData.hp||0);
    const newHp = Math.max(0, previousHp - Number(damage || 0));
    const wounded = newHp * 2 < Number(limbData.max || 0);
    await actor.update({ [`system.limbs.${limb}.hp`]: newHp, [`system.limbs.${limb}.wounded`]: wounded }, {crichtonisHealthTransaction:true});
    if(options.cometAttack) await CometMutationService.onAttackDamage(actor,Math.max(0,previousHp-newHp));
    await CrichtonisConditionEngine.syncWound(actor, limb, wounded);
    await applyDyingIfNeeded(actor, limb, newHp, Number(limbData.max || 0), {...options,previousHp});
    const statusId = options?.skipDamageCondition ? null : options?.condition || (options?.explicitDamageCondition===true ? conditionForDamageType(options?.damageType):null);
    if (statusId) await CrichtonisConditionEngine.apply(actor, statusId, { source: 'damage', damageType: options?.damageType || '', targetLimb: options?.targetLimb || limb });
    return { limb, hp: newHp, loss:Math.max(0,previousHp-newHp), wounded, statusId, dying: !!actor.system?.combat?.dying };
  }
}
