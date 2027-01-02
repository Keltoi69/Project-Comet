function versionLessThan(a, b) {
  const pa = String(a || '0').split('.').map(n => Number(n) || 0);
  const pb = String(b || '0').split('.').map(n => Number(n) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const av = pa[i] || 0;
    const bv = pb[i] || 0;
    if (av < bv) return true;
    if (av > bv) return false;
  }
  return false;
}

function int(value, fallback = 0) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function number(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function registerCrichtonisLegacyMigrationSetting() {
  game.settings.register('crichtonis', 'schemaVersion', {
    scope: 'world',
    config: false,
    type: String,
    default: '0.9.6'
  });
}

export async function runCrichtonisMigration0101() {
  if (!game.user?.isGM || game.users?.activeGM?.id!==game.user.id) return;
  const confirmed=await foundry.applications.api.DialogV2.confirm({window:{title:'Legacy mechanics migration'},content:'<p>Run only on a backed-up disposable copy of the world. This updates existing Actor and Item records. Proceed?</p>',rejectClose:false,modal:true});
  if(!confirmed)return;
  const current = game.settings.get('crichtonis', 'schemaVersion');
  const target = '0.10.23';
  if (!versionLessThan(current, target)) return;

  for (const actor of game.actors.contents) {
    if (!['character', 'npc'].includes(actor.type)) continue;
    const tc = int(actor.system?.resources?.currency?.tc ?? actor.system?.resources?.tc, 0);
    const update = {
      'system.resources.currency.tc': tc,
      'system.resources.currency.plumes': int(actor.system?.resources?.currency?.plumes, 0),
      'system.resources.currency.nibs': int(actor.system?.resources?.currency?.nibs, 0),
      'system.resources.tc': tc,
      'system.movement.effectiveSpeed': int(actor.system?.movement?.effectiveSpeed ?? actor.system?.movement?.speed, 60),
      'system.movement.travelSpeed': int(actor.system?.movement?.travelSpeed ?? actor.system?.movement?.speed, 60),
      'system.movement.dodgeDistance': int(actor.system?.movement?.dodgeDistance, 30),
      'system.encumbrance.carriedWeight': number(actor.system?.encumbrance?.carriedWeight, 0),
      'system.encumbrance.capacity': number(actor.system?.encumbrance?.capacity, 0),
      'system.encumbrance.penalty': number(actor.system?.encumbrance?.penalty, 0),
      'system.encumbrance.overburdened': !!actor.system?.encumbrance?.overburdened,
      'system.encumbrance.mountVehicleCapacity': number(actor.system?.encumbrance?.mountVehicleCapacity, 0)
    };
    if (actor.type === 'character') {
      update['system.creation.finalized'] = !!actor.system?.creation?.finalized;
      update['system.creation.step'] = actor.system?.creation?.step || 'identity';
    }
    await actor.update(update);
    await actor.syncDerivedMovement?.();
    for (const item of actor.items) await normalizeItem(item);
  }

  for (const item of game.items.contents) await normalizeItem(item);

  await game.settings.set('crichtonis', 'schemaVersion', target);
  ui.notifications.info('Crichtonis 0.10.23 mechanics migration complete.');
}

async function normalizeItem(item) {
  if (!item?.system) return;
  const update = {};
  if (!Array.isArray(item.system.gemSlotTypes)) update['system.gemSlotTypes'] = [];
  if (!Array.isArray(item.system.embeddedGems)) update['system.embeddedGems'] = [];
  if (!item.system.grants || typeof item.system.grants !== 'object') {
    if (['species', 'society', 'background', 'occupation'].includes(item.type)) {
      update['system.grants'] = {
        items: [],
        languages: [],
        stats: { mind: 0, precision: 0, tact: 0, power: 0, resistance: 0 },
        freeStatPoints: 0,
        attributeCaps: { mind: -1, precision: -1, tact: -1, power: -1, resistance: -1 },
        attributeLocks: { mind: -1, precision: -1, tact: -1, power: -1, resistance: -1 },
        choices: [],
        resources: { currency: { tc: 0, plumes: 0, nibs: 0 }, rations: 0, water: 0, corruption: 0 },
        conditions: [],
        effects: []
      };
    }
  }
  if (['gem'].includes(item.type)) {
    if (!item.system.gemType) update['system.gemType'] = '';
    if (!Array.isArray(item.system.compatibleSlots)) update['system.compatibleSlots'] = [];
    if (!Array.isArray(item.system.grantedAbilities)) update['system.grantedAbilities'] = [];
    if (!Number.isFinite(Number(item.system.slotSize))) update['system.slotSize'] = 1;
  }
  if (item.type === 'condition') {
    if (!item.system.statusId) update['system.statusId'] = '';
    if (!item.system.severity) update['system.severity'] = 'normal';
    if (!item.system.curable) update['system.curable'] = 'unknown';
    if (!Array.isArray(item.system.modifiers)) update['system.modifiers'] = [];
  }
  if (Object.keys(update).length) await item.update(update);
}
