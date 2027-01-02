import { approvedMusclePower } from './comet-mutation-contract.mjs';

export const CRICHTONIS_LIMB_ATTRIBUTE_MAP = {
  head: ['mind', 'precision', 'tact'],
  leftArm: ['power'],
  rightArm: ['power'],
  torso: ['resistance'],
  leftLeg: ['power'],
  rightLeg: ['power'],
  handsFeet: ['tact'], leftHand: ['tact'], rightHand: ['tact'], leftFoot: ['tact'], rightFoot: ['tact']
};

export const CRICHTONIS_LIMB_LABELS = {
  head: 'Head', leftArm: 'Left Arm', rightArm: 'Right Arm', torso: 'Torso', leftLeg: 'Left Leg', rightLeg: 'Right Leg', handsFeet: 'Hands / Feet', leftHand: 'Left Hand', rightHand: 'Right Hand', leftFoot: 'Left Foot', rightFoot: 'Right Foot'
};

function woundStatusId(limbKey) {
  return `crichtonis.wounded-${String(limbKey || '').replace(/[A-Z]/g, m => '-' + m.toLowerCase())}`;
}

function effectByStatus(actor, statusId) {
  return actor?.effects?.find?.(effect => Array.from(effect.statuses || []).includes(statusId));
}

function woundEffectData(actor, limbKey) {
  const id = woundStatusId(limbKey);
  const label = CRICHTONIS_LIMB_LABELS[limbKey] ?? limbKey;
  const attributes = CRICHTONIS_LIMB_ATTRIBUTE_MAP[limbKey] ?? [];
  return {
    name: `Wounded ${label}`,
    img: 'icons/svg/blood.svg',
    statuses: [id],
    origin: actor?.uuid || '',
    disabled: false,
    changes: [],
    flags: {
      crichtonis: {
        coreStatus: true,
        wound: true,
        statusId: id,
        limb: limbKey,
        severity: 1,
        duration: 'until healed to at least half limb HP',
        curable: 'Restore the limb to at least half maximum HP.',
        modifiers: { woundedLimb: limbKey, halveAttributes: attributes },
        dynamicWoundPenalty: true
      }
    }
  };
}

export class CrichtonisWoundService {
  static woundStatusId(limbKey) { return woundStatusId(limbKey); }
  static attributesForLimb(limbKey) { return CRICHTONIS_LIMB_ATTRIBUTE_MAP[limbKey] ?? []; }

  static woundPenaltyMap(actor) {
    const penalties = { mind: 0, power: 0, resistance: 0, precision: 0, tact: 0 };
    const limbs = actor?.system?.limbs ?? {};
    for (const [limbKey, limb] of Object.entries(limbs)) {
      if (!limb?.wounded) continue;
      for (const attr of this.attributesForLimb(limbKey)) {
        const base = Number(actor?.system?.attributes?.[attr] ?? 0) + (attr==='power' ? approvedMusclePower(actor?.items) : 0);
        const penalty = Math.ceil(base / 2);
        penalties[attr] = Math.max(penalties[attr] || 0, penalty);
      }
    }
    return penalties;
  }

  static effectiveAttribute(actor, attributeKey, baseValue = null) {
    const key = String(attributeKey || '').toLowerCase();
    const base = Number(baseValue ?? actor?.system?.attributes?.[key] ?? 0) + (key==='power' ? approvedMusclePower(actor?.items) : 0);
    const penalty = Number(this.woundPenaltyMap(actor)[key] || 0);
    return Math.max(0, base - penalty);
  }

  static applyDerivedToSystem(actor) {
    const penalties = this.woundPenaltyMap(actor);
    actor.system.woundPenalties = penalties;
    actor.system.effectiveAttributes = Object.fromEntries(Object.keys(penalties).map(key => [key, this.effectiveAttribute(actor, key)]));
  }

  static async syncWound(actor, limbKey, wounded) {
    if (!actor) return null;
    const id = woundStatusId(limbKey);
    const existing = effectByStatus(actor, id);
    if (!wounded) {
      if (existing) await actor.deleteEmbeddedDocuments('ActiveEffect', [existing.id]);
      return null;
    }
    if (existing) {
      const hasStaticChanges = (existing.changes ?? []).some(ch => String(ch.key || '').startsWith('system.attributes.'));
      if (hasStaticChanges) await existing.update({ changes: [], flags: { crichtonis: { ...(existing.flags?.crichtonis ?? {}), dynamicWoundPenalty: true } } });
      return existing;
    }
    const [created] = await actor.createEmbeddedDocuments('ActiveEffect', [woundEffectData(actor, limbKey)]);
    return created;
  }
}
