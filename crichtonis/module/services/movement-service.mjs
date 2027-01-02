import {conditionSpeedFromEffects} from './comet-condition-stack.mjs';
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

// Single unit weight calculator. Historical fallback weights are estimates, never new canon.
const physical=new Set(['weapon','armor','gear','ammo','gem','consumable','tool','mountModule','spellbrand','printPlate','container','trinket','material','armorMod','synapsearm','augmentation']);
export function inventoryUnitWeight(item) {
 const role=String(item?.system?.economy?.stockRole||item?.system?.stockRole||'').toLowerCase();
 if(item?.flags?.crichtonis?.cometNonTransferableAttack||!physical.has(item?.type)||role==='service'||item?.system?.service===true||item?.system?.referenceOnly||item?.flags?.crichtonis?.lootSuggestion||item?.system?.noPhysicalWeight===true)return 0;
 const raw=String(item?.system?.weight??'').trim();
 if(/^-?\d+(?:\.\d+)?(?:\s*(?:lb|lbs|pounds?|wt))?$/i.test(raw))return Math.max(0,parseWeight(raw));
 const lower=[item?.name,item?.type,item?.system?.category,item?.system?.subtype,item?.system?.size].filter(Boolean).join(' ').toLowerCase();
 if(/ration|food|meal/.test(lower))return 1;
 if(/water|canteen|waterskin/.test(lower))return 2;
 if(item.type==='ammo')return 0.1;
 if(item.type==='weapon')return /pistol|dagger|knife|revolver/.test(lower)?2:/rifle|shotgun|spear|crossbow/.test(lower)?5:3;
 if(item.type==='armor')return /light/.test(lower)?5:/heavy|plate/.test(lower)?15:8;
 if(item.type==='gem')return ({tiny:0.05,small:0.25,reg:1,big:4})[String(item.system?.gemSize??item.system?.size??'').toLowerCase()]??0.25;
 return item.type==='trinket'?0.25:1;
}
export function inventoryWeightForItem(item,qty){return inventoryUnitWeight(item)*Math.max(0,Number(qty)||0)}
export function inventoryItemTotalWeight(item,actor){
 let total=inventoryWeightForItem(item,itemQuantity(item));
 const ready=Math.max(0,Number(item?.getFlag?.('crichtonis','readyAmmo')??item?.flags?.crichtonis?.readyAmmo??0)||0);
 if(ready){
  const rows=Array.from(actor?.items??[]),linked=actor?.getLinkedAmmoForWeapon?.(item)??rows.find(a=>a.id===item.system?.linkedAmmoItemId);
  const ammo=linked??(rows.filter(a=>a.type==='ammo').length===1?rows.find(a=>a.type==='ammo'):null);
  const recorded=item.getFlag?.('crichtonis','readyAmmoUnitWeight')??item.flags?.crichtonis?.readyAmmoUnitWeight;
  total+=ready*(Number.isFinite(recorded)?recorded:ammo?inventoryUnitWeight(ammo):0.1);
 }
 return total;
}
export function currencyWeightForAmount(k,n){return n*({tc:0.02,plumes:0.01,nibs:0.005}[k]??0)}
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

function conditionSpeedPenalty(actor) { return conditionSpeedFromEffects(actor?.effects); }

function carriedWeight(actor) {
  const itemWeightTotal = Array.from(actor.items??[]).reduce((sum,item)=>sum+inventoryItemTotalWeight(item,actor),0);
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
  return 0; // unknown; WM confirms, never infer payload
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
      rideCapacityNeedsWM: !!ride && !rideCarry,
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
