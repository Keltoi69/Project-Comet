import { CrichtonisWoundService } from './wound-service.mjs';

function parseWeight(value) {
  if (value == null) return 0;
  const match = String(value).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function parseSpeed(value) {
  const match = String(value ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return match ? Math.max(0, Math.trunc(Number(match[0]))) : 0;
}

function itemQuantity(item) {
  return Math.max(0, Number(item?.system?.quantity ?? 1) || 0);
}

function itemWeight(item) {
  const role = String(item?.system?.economy?.stockRole || item?.system?.stockRole || '').toLowerCase();
  if (item?.type === 'service' || role === 'service' || item?.system?.service === true) return 0;
  if (['vehicle','mount','mech'].includes(item?.type)) return 0;
  const explicit = parseWeight(item?.system?.weight);
  if (explicit > 0) return explicit * itemQuantity(item);
  const lower = [item?.name, item?.type, item?.system?.category, item?.system?.subtype, item?.system?.size].filter(Boolean).join(' ').toLowerCase();
  if (/ration|food|meal/.test(lower)) return itemQuantity(item);
  if (/water|canteen|waterskin/.test(lower)) return itemQuantity(item) * 2;
  if (item?.type === 'ammo') return itemQuantity(item) * 0.1;
  if (item?.type === 'weapon') return itemQuantity(item) * (/pistol|dagger|knife|revolver/.test(lower) ? 2 : /rifle|shotgun|spear|crossbow/.test(lower) ? 5 : 3);
  if (item?.type === 'armor') return itemQuantity(item) * (/light/.test(lower) ? 5 : /heavy|plate/.test(lower) ? 15 : 8);
  if (item?.type === 'mount' || item?.type === 'vehicle') return 0;
  return itemQuantity(item) * (item?.type === 'trinket' || item?.type === 'gem' ? 0.25 : 1);
}

function getCurrency(actor) {
  const r = actor?.system?.resources ?? {};
  return {
    tc: Number(r.currency?.tc ?? r.tc ?? 0) || 0,
    plumes: Number(r.currency?.plumes ?? 0) || 0,
    nibs: Number(r.currency?.nibs ?? 0) || 0
  };
}

function getActiveRide(actor) {
  const rideId = actor?.system?.travel?.activeMountVehicleId;
  return rideId ? actor.items.get(rideId) : null;
}

function conditionSpeedPenalty(actor) {
  let total = 0;
  for (const effect of actor?.effects ?? []) {
    if (effect?.disabled || effect?.isSuppressed || effect?.active === false) continue;
    const flags = effect?.flags?.crichtonis ?? {};
    const modifiers = flags.modifiers ?? {};
    const delta = Math.abs(Number(modifiers.speedPenalty || 0));
    if (delta) total += delta;
  }
  return total;
}

function carriedWeight(actor) {
  const itemWeightTotal = actor.items.reduce((sum, item) => sum + itemWeight(item), 0);
  const currency = getCurrency(actor);
  return itemWeightTotal + (currency.tc * 0.02) + (currency.plumes * 0.01) + (currency.nibs * 0.005);
}

function capacityFromActor(actor) {
  const power = CrichtonisWoundService.effectiveAttribute(actor,'power');
  return Math.max(0, power * 10);
}

function rideCapacity(ride) {
  if (!ride) return 0;
  const explicit = parseWeight(ride.system?.maxWeight);
  if (explicit > 0) return explicit;
  return ride.type === 'vehicle' ? 250 : ride.type === 'mount' ? 80 : 0;
}

export class CrichtonisMovementService {
  static calculate(actor) {
    const baseSpeed = Math.max(0, Math.trunc(Number(actor?.system?.movement?.speed ?? 60) || 0));
    const ride = getActiveRide(actor);
    const rideSpeed = Number(ride?.system?.tacticalSpeed ?? 0) || 0;
    const rideCarry = rideCapacity(ride);
    const capacity = capacityFromActor(actor);
    const carried = carriedWeight(actor);
    const overage = Math.max(0, carried - capacity);
    const ratio = capacity > 0 ? carried / capacity : (carried > 0 ? Infinity : 0);
    const requiresWM = ratio > 2;
    const penalty = ratio <= 1 ? 0 : ratio <= 1.25 ? 5 : ratio <= 1.5 ? 10 : ratio <= 2 ? 20 : 0;
    const conditionPenalty = conditionSpeedPenalty(actor);
    const rawSpeed = rideSpeed || baseSpeed;
    const effectiveSpeed = Math.max(0, rawSpeed - penalty - conditionPenalty);
    return {
      carriedWeight: carried,
      capacity,
      mountVehicleCapacity: rideCarry,
      penalty,
      conditionPenalty,
      overburdened: overage > 0,
      requiresWM, tacticalRideNeedsWM: !!ride && !rideSpeed,
      speed: baseSpeed,
      effectiveSpeed,
      travelSpeed: ride ? parseSpeed(ride.system?.speed) : Number(actor?.system?.travel?.speed ?? 0) || 0,
      dodgeDistance: Math.floor(effectiveSpeed / 2),
      activeRide: ride || null
    };
  }

  static buildDerivedUpdates(actor) {
    const m = this.calculate(actor);
    return {
      'system.encumbrance.carriedWeight': m.carriedWeight,
      'system.encumbrance.capacity': m.capacity,
      'system.encumbrance.mountVehicleCapacity': m.mountVehicleCapacity,
      'system.encumbrance.penalty': m.penalty,
      'system.movement.conditionPenalty': m.conditionPenalty,
      'system.encumbrance.overburdened': m.overburdened,
      'system.movement.effectiveSpeed': m.effectiveSpeed,
      'system.movement.travelSpeed': m.travelSpeed,
      'system.movement.dodgeDistance': m.dodgeDistance
    };
  }

  static applyDerivedToSystem(actor) {
    const m = this.calculate(actor);
    if (!actor?.system) return m;

    // Temporary actors created by Quench/module tests can have a partial or sealed
    // system model. Do not hard-fail data preparation just because movement or
    // encumbrance sub-objects are absent on a non-Crichtonis fixture.
    const encumbrance = actor.system.encumbrance;
    const movement = actor.system.movement;
    if (!encumbrance || typeof encumbrance !== 'object' || !movement || typeof movement !== 'object') return m;

    encumbrance.carriedWeight = m.carriedWeight;
    encumbrance.capacity = m.capacity;
    encumbrance.mountVehicleCapacity = m.mountVehicleCapacity;
    encumbrance.penalty = m.penalty;
    movement.conditionPenalty = m.conditionPenalty;
    encumbrance.overburdened = m.overburdened;
    movement.effectiveSpeed = m.effectiveSpeed;
    movement.travelSpeed = m.travelSpeed;
    movement.dodgeDistance = m.dodgeDistance;
    return m;
  }
}
