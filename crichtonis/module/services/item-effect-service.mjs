import {itemDenied} from './comet-integrity.mjs';

function itemEligibleForPassiveEffects(item) {
  const sys = item?.system ?? {};
  if(['mutation','condition'].includes(item?.type)||item?.flags?.crichtonis?.autoCondition)return false; // D65 profiles own the derived and situational effects.
  if (itemDenied(item)) return false;
  if (sys.active === false) return false;
  if (['weapon','armor','gear','gem','tool','trinket','augmentation','synapsearm','armorMod','mountModule'].includes(item.type)&&sys.equipped!==true&&sys.installed!==true&&sys.inventoryState!=='installed'&&!sys.bodyIntegrated&&!item.flags?.crichtonis?.cometUnconditionalPassive)return false;
  return true;
}

function changesFromPayload(payload = {}) {
  const changes = [];
  const modifiers = payload.modifiers ?? payload;
  for (const key of ['mind','power','resistance','precision','tact']) {
    const delta = Number(modifiers?.[key] ?? 0);
    if (delta) changes.push({ key: `system.attributes.${key}`, type: "add", phase: "initial", value: String(delta), priority: 30 });
  }
  const speedPenalty = Number(modifiers?.speedPenalty ?? payload.speedPenalty ?? 0);
  if (speedPenalty) changes.push({ key: 'system.movement.conditionPenalty', type: "add", phase: "initial", value: String(Math.abs(speedPenalty)), priority: 30 });
  const cover = Number(modifiers?.cover ?? payload.cover ?? 0);
  if (cover) changes.push({ key: 'system.combat.cover', type: "add", phase: "initial", value: String(cover), priority: 20 });
  return changes;
}

function effectDataForItem(item, payload = {}) {
  const changes = changesFromPayload(payload);
  if (!changes.length) return null;
  return {
    name: `${item.name} Passive Effect`,
    img: item.img,
    origin: item.uuid,
    disabled: false,
    changes,
    flags: { crichtonis: { itemEffect: true, sourceItemId: item.id, sourceItemUuid: item.uuid, automationMode: item.system?.effectAutomationMode || payload.automationMode || 'passive' } }
  };
}

export class CrichtonisItemEffectService {
  static changesFromPayload(payload = {}) { return changesFromPayload(payload); }

  static async syncActor(actor) {
    if (!actor?.effects || !actor?.items) return [];
    const existing = actor.effects.filter(e => e.flags?.crichtonis?.itemEffect);
    const expected=new Map();
    for(const item of actor.items){
      if(!itemEligibleForPassiveEffects(item))continue;
      const payload=item.system?.passiveEffects;
      if(!payload||typeof payload==='object'&&!Object.keys(payload).length)continue;
      const data=effectDataForItem(item,payload);if(data)expected.set(item.id,data);
    }
    const remove=[],create=[],update=[];
    for(const eff of existing){
      const id=eff.flags?.crichtonis?.sourceItemId,d=expected.get(id);
      if(!d){remove.push(eff.id);continue;}
      expected.delete(id);
      const signature=JSON.stringify(d);
      if(eff.flags?.crichtonis?.cometPassiveSignature!==signature){d.flags.crichtonis.cometPassiveSignature=signature;update.push({...d,_id:eff.id});}
    }
    for(const d of expected.values()){d.flags.crichtonis.cometPassiveSignature=JSON.stringify(d);create.push(d);}
    if(remove.length)await actor.deleteEmbeddedDocuments('ActiveEffect',remove);
    if(update.length)await actor.updateEmbeddedDocuments('ActiveEffect',update);
    return create.length?actor.createEmbeddedDocuments('ActiveEffect',create):[];
  }

  static async applyActivationEffects(actor, item) {
    const payload = item?.system?.activationEffects;
    if (!actor || !item || !payload || (typeof payload === 'object' && !Object.keys(payload).length)) return [];
    const changes = changesFromPayload(payload);
    const applies = Array.isArray(payload.conditionsApply) ? payload.conditionsApply : String(payload.condition || payload.conditionName || '').split(/[,;|]/).map(s => s.trim()).filter(Boolean);
    for (const status of applies) await game.crichtonis?.conditions?.apply?.(actor, status, { source: item.name, targetLimb: payload.targetLimb || item.system?.defaultLimbTarget || 'torso' });
    if (!changes.length) return [];
    return actor.createEmbeddedDocuments('ActiveEffect', [{
      name: `${item.name} Activation Effect`,
      img: item.img,
      origin: item.uuid,
      disabled: false,
      changes,
      flags: { crichtonis: { itemActivationEffect: true, sourceItemId: item.id, sourceItemUuid: item.uuid, duration: payload.duration || item.system?.activation?.duration || '' } }
    }]);
  }

  static automationPathDescription() {
    return 'passiveEffects sync to ActiveEffects on owned/equipped/active items; activationEffects apply during item activation.';
  }
}
