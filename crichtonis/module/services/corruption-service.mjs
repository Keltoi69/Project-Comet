import {occupationAssetCandidates} from '../data/v3-occupation-contract.mjs';
import { CrichtonisApprovalService } from './approval-service.mjs';
import { safeSetting } from './rule-settings.mjs';

const THRESHOLDS = [
  { tier: 0, physical: 'None', mental: 'None', warning: '', tactPenalty: 0 },
  { tier: 1, physical: 'None', mental: 'None', warning: 'Corruption is visible on the track but has not yet produced a listed manifestation.', tactPenalty: 0 },
  { tier: 2, physical: 'Minor ticks', mental: 'Difficulty focusing on tasks', warning: 'Minor corruption manifestations begin.', tactPenalty: 0 },
  { tier: 3, physical: 'Fatigue and susceptibility to illness/disease', mental: 'Intrusive thoughts, not your own... or are they?', warning: 'Corruption is now affecting health and perception.', tactPenalty: 0 },
  { tier: 4, physical: 'Minor deformities such as hair loss, pigmentation issues, or muscle atrophy as appropriate', mental: 'Forgetting minor details, common intrusive thoughts, and significant personality changes', warning: 'Noticeable physical and mental mutation is present.', tactPenalty: 0 },
  { tier: 5, physical: 'Severe physical deformities and minor losses of motor control at inopportune times', mental: 'Paranoia, mistrust of others, and loss of two points of Tact', warning: 'Apply the listed Tact loss unless the WasteMaster overrides it.', tactPenalty: -2 },
  { tier: 6, physical: 'Fugue states where days or weeks may pass without memory of actions or events', mental: 'Hallucinations, delusions, and loss of self-identity', warning: 'Major corruption warning. Confirm continued player control with the WasteMaster.', tactPenalty: -2 },
  { tier: 7, physical: 'You are now something else, losing your character to corruption', mental: 'You are now something else, losing your character to corruption', warning: 'Critical threshold: character loss or transformation per core reference.', tactPenalty: -2 }
];

function tierFor(corruption) {
  const value = Number(corruption) || 0;
  if (value <= 0) return 0;
  return Math.min(7, Math.max(0, Math.floor(value)));
}

function powerOutputBonus(corruption, tier) {
  const mode = safeSetting('corruptionPowerOutputMode', 'none');
  const value = Number(corruption) || 0;
  if (mode === 'everyTwo') return Math.floor(value / 2);
  if (mode === 'tier') return tier;
  return 0;
}


function canApproveCrichtonisPsyWorkflow(user = game.user) {
  const roles = globalThis.CONST?.USER_ROLES ?? {};
  const assistantRole = Number(roles.ASSISTANT ?? roles.ASSISTANT_GAMEMASTER ?? 3);
  return !!user && (user.isGM || Number(user.role ?? 0) >= assistantRole);
}

async function postPersistentPsychshowUpgradeRequest(actor, payload = {}) {
  return CrichtonisApprovalService.post(actor, { type: 'psychshowPsyUpgrade', label: 'Psychshow Psy Power Advancement', ...payload }, { whisper: true, createChat: false });
}

function existingCorruptionEffect(actor) {
  return actor?.effects?.find(effect => effect.flags?.crichtonis?.corruptionThresholdEffect);
}

// WM-private records, not an owner-editable actor flag, establish the D130 entitlement.
export function verifiedAmplifierThreshold(actor){
  const journal=game.journal?.find?.(j=>j.getFlag('crichtonis','cometJournalKind')==='wmCampaign');
  const seen=new Set(); let sum=0;
  for(const r of journal?.getFlag('crichtonis','cometAmplifierExposure')??[]){
    const n=Number(r.amount);
    if(r.actor!==actor.uuid||r.verified!==true||!r.event||seen.has(r.event)||!Number.isFinite(n)||n<=0)continue;
    seen.add(r.event);sum+=n;
  }
  return Math.floor(sum/2);
}

export function completedAmplifierThreshold(actor){
  const journal=game.journal?.find?.(j=>j.getFlag('crichtonis','cometJournalKind')==='wmCampaign');
  const records=journal?.getFlag('crichtonis','cometAmplifierAwards')??[];
  return Math.max(0,Number(actor.getFlag?.('crichtonis','psychshowPsyUpgradeThreshold')??0)||0,...records.filter(r=>r.actor===actor.uuid&&['prepared','committed','needs-reconciliation'].includes(r.state)).map(r=>Number(r.threshold)||0));
}
export class CrichtonisCorruptionService {
  static thresholds() {
    return foundry.utils.deepClone(THRESHOLDS);
  }

  static evaluate(actorOrSystem) {
    const system = actorOrSystem?.system ?? actorOrSystem ?? {};
    const personal=Math.max(0,Number(system.resources?.corruption)||0);
    const mountCorruption=sharedMountCorruption(actorOrSystem);
    const corruption=personal+mountCorruption;
    const tier = tierFor(corruption);
    const row = THRESHOLDS[tier] ?? THRESHOLDS[0];
    return {
      tier,
      corruption, mountCorruption,
      physicalManifestation: row.physical,
      mentalManifestation: row.mental,
      tactPenalty: Number(row.tactPenalty || 0),
      powerOutputBonus: powerOutputBonus(corruption, tier),
      thresholdWarning: row.warning || '',
      sourcePageRef: '149-173 (Mechanics section; Corruption and Gem Reference)',
      lostToCorruption: tier >= 7
    };
  }

  static async sync(actor, { postChat = true } = {}) {
    if (!actor?.update) return null;
    const state = this.evaluate(actor);
    const updates = {
      'system.corruptionState.tier': state.tier,
      'system.corruptionState.physicalManifestation': state.physicalManifestation,
      'system.corruptionState.mentalManifestation': state.mentalManifestation,
      'system.corruptionState.tactPenalty': state.tactPenalty,
      'system.corruptionState.powerOutputBonus': state.powerOutputBonus,
      'system.corruptionState.thresholdWarning': state.thresholdWarning,
      'system.corruptionState.sourcePageRef': state.sourcePageRef,
      'system.corruptionState.lostToCorruption': !!state.lostToCorruption
    };
    await actor.update(updates, { crichtonisCorruptionSync: true });

    const existing = existingCorruptionEffect(actor);
    if (state.tactPenalty) {
      const data = {
        name: `Corruption Tier ${state.tier}`,
        img: 'icons/svg/biohazard.svg',
        disabled: false,
        changes: [{ key: 'system.attributes.tact', type: "add", phase: "initial", value: String(state.tactPenalty), priority: 30 }],
        flags: { crichtonis: { corruptionThresholdEffect: true, tier: state.tier, sourcePageRef: state.sourcePageRef } }
      };
      if (existing) await existing.update(data);
      else await actor.createEmbeddedDocuments('ActiveEffect', [data]);
    } else if (existing) {
      await actor.deleteEmbeddedDocuments('ActiveEffect', [existing.id]);
    }


    if (game.user?.isGM && /psychshows?/i.test(String(actor.system?.occupation || ''))) {
      const verified = verifiedAmplifierThreshold(actor);
      const threshold = Math.min(verified,completedAmplifierThreshold(actor)+1);
      const completed = completedAmplifierThreshold(actor);
      const requests = Array.isArray(actor.getFlag?.('crichtonis', 'persistentApprovalRequests')) ? actor.getFlag('crichtonis', 'persistentApprovalRequests') : [];
      const hasPendingForThreshold = requests.some(r => r.type === 'psychshowPsyUpgrade' && Number(r.threshold || 0) === threshold && String(r.status || 'pending') === 'pending');
      if (threshold > completed && threshold > 0 && !hasPendingForThreshold) {
        const ownedPsy = actor.items?.filter?.(i => i.type === 'psypower') ?? [];
        const list = ownedPsy.map(i => `<li>${foundry.utils.escapeHTML(i.name)}${i.system?.progression?.successorUuid ? ' → next tier available' : ' (no successor linked)'}</li>`).join('') || '<li>No owned psy power found; assign or review with the WasteMaster.</li>';
        const request = await postPersistentPsychshowUpgradeRequest(actor, {
          threshold,
          reason: 'For every 2 Crichtonium corruption, upgrade one owned psy power by one tier with WM approval.',
          ownedPsyIds: ownedPsy.map(i => i.id)
        });
        const content = `<div class="cric-chat-card"><h3>Psychshow Psy Power Threshold</h3><p>${foundry.utils.escapeHTML(actor.name)} has reached corruption threshold ${threshold}. For every 2 Crichtonium corruption, upgrade one owned psy power by one tier with WM approval.</p><ul>${list}</ul><p><button data-action="approvePsychshowUpgrade">GM/Assistant: Approve and Apply Upgrade</button> <button data-action="rejectPsychshowUpgrade">GM/Assistant: Reject</button></p><p class="hint">Approval request state is persistent: pending → approved/rejected → applied. The completed threshold flag is set only after an upgrade is applied.</p></div>`;
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { crichtonis: { psychshowPsyUpgradePrompt: true, threshold, requestId: request.id, request, actorUuid: actor.uuid } } });
        const approvers = game.users?.filter?.(u => u.active && canApproveCrichtonisPsyWorkflow(u)) ?? [];
        if (approvers.length) await ChatMessage.create({ whisper: approvers.map(u => u.id), content, flags: { crichtonis: { psychshowPsyUpgradePrompt: true, threshold, requestId: request.id, request, actorUuid: actor.uuid, gmApprovalRequired: true } } });
        if (canApproveCrichtonisPsyWorkflow(game.user)) ui.notifications?.warn?.(`${actor.name} has a pending Psychshow psy advancement request.`);
      }
    }

    if (postChat && state.thresholdWarning) {
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(actor.name)} Corruption Tier ${state.tier}</h3><p>${foundry.utils.escapeHTML(state.thresholdWarning)}</p><p><strong>Physical:</strong> ${foundry.utils.escapeHTML(state.physicalManifestation)}</p><p><strong>Mental:</strong> ${foundry.utils.escapeHTML(state.mentalManifestation)}</p>${state.powerOutputBonus ? `<p><strong>Gem/Power output bonus:</strong> +${state.powerOutputBonus}</p>` : ''}<p class="hint">Source: ${foundry.utils.escapeHTML(state.sourcePageRef)}</p></div>`
      });
    }
    if (state.lostToCorruption && !actor.getFlag?.('crichtonis', 'corruptionLossNotified')) {
      await actor.setFlag?.('crichtonis', 'corruptionLossNotified', true);
      await actor.setFlag?.('crichtonis', 'lostToCorruption', true);
      const approvers = game.users?.filter?.(u => u.active && canApproveCrichtonisPsyWorkflow(u)).map(u => u.id) ?? [];
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        whisper: approvers.length ? approvers : undefined,
        content: `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(actor.name)} is Lost to Corruption</h3><p>Corruption has reached level 7. The core rule says the character is now something else; WM adjudication required.</p><p>Set table preference to advisory-only or transfer/lock control as appropriate.</p></div>`,
        flags: { crichtonis: { lostToCorruption: true, actorUuid: actor.uuid, automationMode: 'prompt' } }
      });
    }
    return state;
  }
}

// A single reciprocally linked, occupationally granted mount contributes its
// own track to the rider's effective threshold. Do not mutate either track.
export function sharedMountCorruption(rider, lookup=uuid=>globalThis.fromUuidSync?.(uuid)) {
 if(rider?.system?.occupation!=='Symbiants'||!rider.items)return 0;
 const matches=occupationAssetCandidates('Symbiants',rider.items);
 if(matches.length!==1)return 0;
 const item=matches[0],uuid=item.system.controlledAsset.actorUuid;
 if(!uuid)return 0;
 let mount;try{mount=lookup(uuid);}catch{return 0;}
 if(mount?.type!=='companion'||mount.system?.asset?.ownerActorUuid!==rider.uuid||mount.system?.asset?.sourceItemUuid!==item.uuid)return 0;
 return Math.max(0,Number(mount.system.resources?.corruption)||0);
}
