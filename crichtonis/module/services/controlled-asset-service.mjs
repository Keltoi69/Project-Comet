import {serialFor} from './comet-integrity.mjs';
import { CricDialogV2 } from '../utils/dialog-v14.mjs';
const ASSISTANT_ROLE = () => Number(globalThis.CONST?.USER_ROLES?.ASSISTANT ?? globalThis.CONST?.USER_ROLES?.ASSISTANT_GAMEMASTER ?? 3);

function canManageControlledAssets(user = game.user) {
  return !!user && (user.isGM || Number(user.role ?? 0) >= ASSISTANT_ROLE());
}

function clean(value) { return String(value ?? '').trim(); }
function lc(value) { return clean(value).toLowerCase(); }
function csvish(value) { return Array.isArray(value) ? value.map(clean).filter(Boolean) : clean(value).split(/[,;|]+/).map(clean).filter(Boolean); }
function numericFromText(value, fallback = 0) { const match = String(value ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/); return match ? Number(match[0]) : fallback; }
function escapeHtml(value) { return foundry.utils.escapeHTML(String(value ?? '')); }
function nowStamp() { return Date.now(); }

const VEHICLE_RE = /\b(vehicles?|mech|motorbike|bike|thunderhorse|roller|glider|skiff|craft|ship|loader|frame|buggy|cart|wagon|sled|boat|caravel|crawler)\b/;
const COMPANION_RE = /\b(companion|animal|beast|robot|golem|drones?|mount|pet|symbiant|familiar|hound|horse|strider|beetle)\b/;
const INVENTORY_ITEM_TYPES = new Set(['gear','weapon','armor','trinket','gem','ammo','consumable','material','tool','container','mountModule','armorMod','spellbrand','printPlate','synapsearm']);

function structuredValue(value, narrative = '') {
  if (value && typeof value === 'object') return { value: Number(value.value ?? 0) || 0, unit: clean(value.unit || 'lb'), narrative: clean(value.narrative || narrative || '') };
  return { value: numericFromText(value, 0), unit: 'lb', narrative: clean(narrative || value || '') };
}

function structuredSpeed(template = {}, system = {}) {
  const movement = template.movement && typeof template.movement === 'object' ? template.movement : {};
  const raw = movement.speedValue ?? movement.speed ?? system.speed ?? system.movement?.speed ?? '';
  return {
    value: Number(raw) || numericFromText(raw, 0) || 60,
    unit: clean(movement.speedUnit || (/mph/i.test(String(raw)) ? 'mph' : 'ft')) || 'ft',
    narrative: clean(movement.speedNarrative || system.speed || raw || '')
  };
}

function componentProfileFor(kind, template = {}, system = {}, name = '') {
  const explicit = clean(template.componentProfile || system.assetSystems?.componentProfile || '');
  if (explicit) return explicit;
  const hay = [name, template.subtype, template.subtypeTemplate, system.subtype, system.category, system.companionType].filter(Boolean).join(' ').toLowerCase();
  if (kind === 'vehicle') return 'vehicle';
  if (/robot|drone/.test(hay)) return 'robot-drone';
  if (/golem|construct|magical/.test(hay)) return 'golem';
  if (/pack|cargo|haul/.test(hay)) return 'pack-animal';
  if (/bond|symbiant|mount|horse|strider|beast/.test(hay)) return 'bonded-mount';
  return 'animal';
}

const COMPONENTS = {
  vehicle: ['controls','hullFrame','propulsionLeft','propulsionRight','cargoCouplings'],
  'robot-drone': ['sensorHead','coreChassis','manipulators','locomotion','fineActuators'],
  golem: ['focusCore','bodyMatrix','leftLimb','rightLimb','locomotion'],
  'pack-animal': ['head','torso','forelegs','hindlegs','packHarness'],
  'bonded-mount': ['head','torso','forelegs','hindlegs','bondHarness'],
  animal: ['head','torso','leftForelimb','rightForelimb','hindlimbs']
};

function controlledKindForItemData(itemOrData) {
  const type = lc(itemOrData?.type);
  const system = itemOrData?.system ?? {};
  const explicit = lc(system.controlledAsset?.kind || system.assetKind || system.actorKind || '');
  if (explicit) return ['vehicle','companion'].includes(explicit) ? explicit : '';
  const templateType = lc(system.controlledAsset?.actorTemplate?.type || system.controlledAsset?.actorTemplate?.actorType);
  if (templateType === 'vehicle') return 'vehicle';
  if (templateType === 'companion') return 'companion';
  const hay = [itemOrData?.name, type, system.category, system.subtype, system.itemClass, system.selectionGroup, system.vehicleType, system.companionType, ...(system.choiceTags ?? []), ...(system.traversalTags ?? [])].filter(Boolean).join(' ').toLowerCase();
  if (type === 'vehicle') return 'vehicle';
  if (type === 'mount') return VEHICLE_RE.test(hay) ? 'vehicle' : 'companion';
  return '';
}

function defaultAttributesFor(kind, profile = '') {
  if (kind === 'vehicle') return { mind: 0, power: 4, resistance: 5, precision: 3, tact: 0 };
  if (profile === 'robot-drone') return { mind: 2, power: 2, resistance: 3, precision: 4, tact: 1 };
  if (profile === 'golem') return { mind: 1, power: 5, resistance: 5, precision: 2, tact: 0 };
  if (profile === 'pack-animal') return { mind: 1, power: 5, resistance: 4, precision: 2, tact: 1 };
  return { mind: 2, power: 3, resistance: 3, precision: 3, tact: 2 };
}

function assetTemplateForItem(itemOrData, kind = '') {
  const system = itemOrData?.system ?? {};
  const explicit = system.controlledAsset?.actorTemplate && typeof system.controlledAsset.actorTemplate === 'object' ? foundry.utils.deepClone(system.controlledAsset.actorTemplate) : {};
  const detectedKind = kind || controlledKindForItemData(itemOrData);
  const hay = [itemOrData?.name, system.category, system.subtype, system.itemClass, system.selectionGroup, ...(system.choiceTags ?? [])].filter(Boolean).join(' ').toLowerCase();
  let subtypeTemplate = clean(explicit.subtypeTemplate || '');
  if (!subtypeTemplate && /robot|drone/.test(hay)) subtypeTemplate = 'robot-drone';
  if (!subtypeTemplate && /golem|construct/.test(hay)) subtypeTemplate = 'golem';
  if (!subtypeTemplate && /pack|cargo|haul|beetle/.test(hay) && detectedKind !== 'vehicle') subtypeTemplate = 'pack-animal';
  if (!subtypeTemplate && /bond|symbiant|mount|horse|strider|beast/.test(hay) && detectedKind !== 'vehicle') subtypeTemplate = 'bonded-mount';
  if (!subtypeTemplate) subtypeTemplate = detectedKind === 'vehicle' ? 'vehicle' : 'animal';
  const componentProfile = componentProfileFor(detectedKind, { ...explicit, subtypeTemplate }, system, itemOrData?.name);
  const speed = structuredSpeed(explicit, system);
  const cap = structuredValue(explicit.cargoCapacity ?? system.capacity ?? system.maxWeight ?? system.vehicleSystems?.cargoCapacity, system.capacity ?? system.maxWeight ?? '');
  const template = {
    type: detectedKind === 'vehicle' ? 'vehicle' : 'companion',
    subtype: clean(explicit.subtype || system.subtype || system.category || (detectedKind === 'vehicle' ? 'vehicle' : subtypeTemplate)),
    subtypeTemplate,
    attributes: defaultAttributesFor(detectedKind, componentProfile),
    movement: { speedValue: speed.value, speedUnit: speed.unit, speedNarrative: speed.narrative },
    cargoCapacity: { value: cap.value, unit: cap.unit, narrative: cap.narrative },
    tokenSize: explicit.tokenSize || (detectedKind === 'vehicle' ? 2 : 1),
    cargoSyncMode: clean(explicit.cargoSyncMode || system.controlledAsset?.cargoSyncMode || 'asset-authoritative'),
    componentProfile,
    components: Array.isArray(explicit.components) && explicit.components.length ? explicit.components : COMPONENTS[componentProfile] ?? COMPONENTS.animal,
    role: clean(explicit.role || (detectedKind === 'vehicle' ? 'vehicle / transport / cargo platform' : 'companion creature / construct / helper')),
    wmAdjudicated: explicit.wmAdjudicated === true || !speed.value || !cap.value
  };
  return foundry.utils.mergeObject(template, explicit, { inplace: false, overwrite: true });
}

function copyOwnershipFromActor(ownerActor) {
  const ownership = foundry.utils.deepClone(ownerActor?.ownership ?? {});
  ownership.default ??= 0;
  return ownership;
}

async function resolveActor(uuid) { if (!uuid) return null; try { return await fromUuid(uuid); } catch { return null; } }
async function resolveDocument(uuid) { if (!uuid) return null; try { return await fromUuid(uuid); } catch { return null; } }

async function ensureFolder(name, parent = null, fixture = null) {
  const existing = game.folders?.find(f => f.type === 'Actor' && f.name === name && (f.folder?.id || null) === (parent?.id || null));
  if (existing) return existing;
  if (!canManageControlledAssets(game.user)) return null;
  return Folder.create({ name, type: 'Actor', folder: parent?.id || null, ...(fixture?{flags:{crichtonis:{cometQuenchFixture:fixture}}}:{}) });
}

async function ensureAssetFolder(ownerActor, kind) {
  // Never mark an existing folder; propagate only an explicit fixture marker.
  const fixture = ownerActor?.getFlag?.('crichtonis','cometQuenchFixture')??null;
  const root = await ensureFolder('Player Assets',null,fixture);
  const ownerFolder = await ensureFolder(clean(ownerActor?.name) || 'Unassigned', root,fixture);
  return ensureFolder(kind === 'vehicle' ? 'Vehicles' : 'Companions', ownerFolder,fixture);
}

function itemWeight(item) {
  const qty = Number(item.system?.quantity || 1) || 1;
  const weight = numericFromText(item.system?.weight, 0);
  return qty * weight;
}

function inventoryWeight(actor) {
  let total = 0;
  for (const item of actor?.items ?? []) total += itemWeight(item);
  return total;
}

function cargoKey(data) {
  const type = lc(data?.type);
  const name = lc(data?.name).replace(/\s+/g, ' ');
  return `${type}:${name}`;
}

function cloneItemDataForCargo(item, extra = {}) {
  const data = item.toObject ? item.toObject() : foundry.utils.deepClone(item);
  delete data._id;
  data.flags ??= {};
  data.flags.crichtonis ??= {};
  data.flags.crichtonis.cargoMirrorKey = cargoKey(data);
  data.flags.crichtonis.cargoMirroredAt = nowStamp();
  Object.assign(data.flags.crichtonis, extra.flags ?? {});
  data.system ??= {};
  Object.assign(data.system, extra.system ?? {});
  return data;
}

function isCargoItem(item) {
  if (!item || isInstalledComponent(item)) return false;
  return INVENTORY_ITEM_TYPES.has(item.type);
}

function isInstalledComponent(item) {
  return String(item?.system?.inventoryState || '').toLowerCase() === 'installed' || !!item?.system?.installedIn;
}

function itemCargoRowsForAsset(ownerActor, sourceItem) {
  const sourceId = clean(sourceItem?.id);
  const sourceName = lc(sourceItem?.name);
  return Array.from(ownerActor?.items ?? []).filter(i => {
    if (!isCargoItem(i) || i.id === sourceId) return false;
    const containerId = clean(i.system?.containerId);
    const containerName = lc(i.system?.container);
    return (!!sourceId && containerId === sourceId) || (!!sourceName && containerName === sourceName);
  });
}

function actorCargoRows(assetActor) {
  return Array.from(assetActor?.items ?? []).filter(isCargoItem);
}

function assetActorData(ownerActor, item, kind) {
  const system = item?.system ?? {};
  const template = assetTemplateForItem(item, kind);
  const movementSpeed = Number(template.movement?.speedValue ?? template.movement?.speed ?? system.speed ?? ownerActor?.system?.movement?.speed ?? 60) || 60;
  const capacity = Number(template.cargoCapacity?.value ?? template.cargoCapacity ?? numericFromText(system.capacity || system.maxWeight, 0)) || 0;
  const componentProfile = componentProfileFor(kind, template, system, item?.name);
  const asset = {
    kind,
    role: clean(template.role || (kind === 'vehicle' ? 'vehicle / transport / cargo platform' : 'companion creature / construct / helper')),
    subtype: clean(template.subtype || system.subtype || system.category || item?.type),
    ownerActorUuid: clean(ownerActor?.uuid),
    ownerActorName: clean(ownerActor?.name),
    sourceItemUuid: clean(item?.uuid),
    sourceItemName: clean(item?.name),
    controlMode: clean(template.controlMode || 'player-and-wm'),
    tokenRole: clean(template.tokenRole || 'linked-scene-actor'),
    linkedInventoryItemUuid: clean(item?.uuid),
    linkedInventoryItemName: clean(item?.name),
    handlingNotes: clean(system.handling || system.bonuses || template.handlingNotes || ''),
    commandNotes: kind === 'vehicle' ? clean(system.crew || system.fuel || template.commandNotes || '') : clean(system.bond || system.drawbacks || template.commandNotes || ''),
    carryingNotes: clean(system.capacity || system.maxWeight || system.cargoNotes || template.cargoCapacity?.narrative || template.carryingNotes || ''),
    cargoSyncMode: clean(template.cargoSyncMode || 'asset-authoritative'),
    registryStatus: 'linked',
    lastSyncSummary: 'Created from controlled-asset inventory item.',
    componentProfile,
    gemContext: kind === 'vehicle' ? 'vehicle' : (componentProfile === 'robot-drone' || componentProfile === 'golem' ? 'robotGolem' : 'companionHarness')
  };
  const data = {
    name: item?.name || (kind === 'vehicle' ? 'New Vehicle' : 'New Companion'),
    type: kind === 'vehicle' ? 'vehicle' : 'companion',
    img: item?.img || (kind === 'vehicle' ? 'icons/svg/wing.svg' : 'icons/svg/pawprint.svg'),
    ownership: copyOwnershipFromActor(ownerActor),
    system: {
      player: ownerActor?.name || '',
      species: kind === 'vehicle' ? 'Vehicle / Mech' : clean(system.companionType || system.subtype || 'Companion'),
      faction: ownerActor?.system?.faction || '',
      communityWork: kind === 'vehicle' ? 'Transport / cargo / mobile asset' : 'Companion / helper / controlled creature',
      physical: { height: clean(system.height || ''), weight: clean(system.weight || ''), sizeCategory: Number(template.tokenSize || 1) > 1 ? 'large' : 'medium', carriedPassengerWeight: 0 },
      communication: { knownLanguages: csvish(system.languages || template.knownLanguages || ''), commandLanguage: clean(template.commandLanguage || system.commandLanguage || ''), understandsSpeech: !!template.understandsSpeech, speaks: !!template.speaks, reads: !!template.reads, telepathicLink: !!template.telepathicLink, personality: clean(template.personality || '') },
      assetSystems: { componentProfile, components: template.components ?? COMPONENTS[componentProfile] ?? [], coreGemUuid: '', fuelGemUuid: '', gemContext: asset.gemContext, exhaustContext: kind === 'vehicle' ? 'vehicle' : '', moduleHardpoints: [], combatActions: kind === 'vehicle' ? ['movement','chase','ramming','mountedWeapon','gemExhaust','cargoHazard','breakdown'] : [] },
      attributes: foundry.utils.deepClone(template.attributes || defaultAttributesFor(kind, componentProfile)),
      movement: { speed: movementSpeed, effectiveSpeed: movementSpeed, travelSpeed: movementSpeed, dodgeDistance: Math.floor(movementSpeed / 2) },
      resources: { currency: { tc: 0, plumes: 0, nibs: 0 }, rations: 0, water: 0, corruption: Number(system.corruption || 0) || 0, dynamicPower: Number(system.powerLevel || 0) || 0 },
      encumbrance: { carriedWeight: 0, capacity, penalty: 0, overburdened: false, mountVehicleCapacity: capacity },
      asset,
      biography: `<p>Linked ${kind} actor created from <strong>${escapeHtml(item?.name || 'inventory asset')}</strong> on ${escapeHtml(ownerActor?.name || 'an owner actor')}.</p>`,
      notes: kind === 'vehicle' ? clean(system.notes || system.description || 'Vehicle sheet for carrying gear, modules, cargo, and scene token control.') : clean(system.notes || system.description || 'Companion sheet for animals, robots, golems, drones, mounts, or bonded helpers.'),
      tactics: ''
    },
    flags: { crichtonis: { controlledAssetActor: true, ownerActorUuid: ownerActor?.uuid || '', sourceItemUuid: item?.uuid || '', sourceItemId: item?.id || '', sourceItemName: item?.name || '', assetKind: kind } }
  };
  if (kind === 'vehicle') data.system.vehicle = {
    vehicleType: clean(template.subtype || system.subtype || system.category || 'vehicle'),
    crew: clean(system.crew || system.vehicleSystems?.crew || ''),
    capacity: clean(system.capacity || system.vehicleSystems?.cargoCapacity || system.maxWeight || ''),
    handling: clean(system.handling || system.vehicleSystems?.handlingDifficulty || ''),
    terrain: clean(system.terrain || csvish(system.vehicleSystems?.terrainTags).join(', ') || ''),
    fuel: clean(system.fuel || system.vehicleSystems?.powerSource || ''),
    cargoNotes: clean(system.cargoNotes || system.vehicleSystems?.cargoCapacity || ''),
    moduleNotes: clean((system.installedModules ?? []).join?.(', ') || system.vehicleSystems?.hardpoints?.types || ''),
    conditionNotes: clean(system.drawbacks || system.vehicleSystems?.components?.summary || '')
  };
  if (kind === 'companion') {
    data.system.companionType = clean(template.subtypeTemplate || template.subtype || system.companionType || system.subtype || system.category || (/robot|drone|golem/i.test(item?.name || '') ? 'construct' : 'animal'));
    data.system.bond = clean(system.bond || system.vehicleSystems?.mountBondType || '');
    data.system.commandMode = clean(template.commandMode || system.commandMode || '');
    data.system.carryingRole = clean(system.carryingRole || (capacity ? 'cargo / pack support' : 'companion support'));
  }
  return data;
}

export class CrichtonisControlledAssetService {
  static canManageControlledAssets(user = game.user) { return canManageControlledAssets(user); }
  static controlledKindForItem(itemOrData) { return controlledKindForItemData(itemOrData); }
  static assetTemplateForItem(itemOrData) { return assetTemplateForItem(itemOrData); }
  static isControlledAssetItem(itemOrData) { return !!controlledKindForItemData(itemOrData); }

  static async ensureControlledActorForItem(ownerActor, item, options = {}) {
    if (!ownerActor || !item) return null;
    return serialFor('controlled-asset:'+item.uuid,async()=>{
      const current=ownerActor.items?.get(item.id);
      if(!current)return null;
      return this._ensureControlledActorForItem(ownerActor,current,options);
    });
  }

  static async _ensureControlledActorForItem(ownerActor,item,options){
    const kind = controlledKindForItemData(item);
    if (!kind) return null;
    const existingUuid = clean(item.system?.controlledAsset?.actorUuid || item.system?.controlledActorUuid || item.getFlag?.('crichtonis', 'controlledActorUuid'));
    const matching=a=>a?.getFlag('crichtonis','controlledAssetActor')===true&&a.getFlag('crichtonis','ownerActorUuid')===ownerActor.uuid&&a.getFlag('crichtonis','sourceItemUuid')===item.uuid;
    const resolved=await resolveActor(existingUuid);
    if(resolved&&!matching(resolved))throw Error('Controlled actor reference belongs to another source. Review the registry before linking.');
    const matches=Array.from(game.actors??[]).filter(matching);
    if(matches.length>1)throw Error('Multiple actors linked to this item. Review the registry; no duplicate will be created.');
    const existing=resolved??matches[0];
    if (existing) {
      if(!resolved){await item.update({'system.controlledAsset.actorUuid':existing.uuid});await item.setFlag('crichtonis','controlledActorUuid',existing.uuid);}
      await this.syncControlledActorOwnership(ownerActor, existing, item).catch(err => console.warn('Crichtonis | Controlled asset ownership sync failed.', err));
      await this.syncCargoBetweenItemAndActor(ownerActor, item, existing).catch(err => console.warn('Crichtonis | Controlled asset cargo sync failed.', err));
      return existing;
    }
    if (!canManageControlledAssets(game.user) && !options.forceCreate) {
      ui.notifications?.warn?.(`${item.name} needs a linked ${kind} actor. Ask the WM/Assistant GM to create the controlled sheet.`);
      return null;
    }
    let proceed = options.skipPrompt === true;
    if (!proceed && foundry?.applications?.api?.DialogV2?.wait) {
      const choice = await CricDialogV2.wait({
        window: { title: `Create ${kind === 'vehicle' ? 'Vehicle' : 'Companion'} Sheet` },
        content: `<div class="cric-dialog"><p><strong>${escapeHtml(item.name)}</strong> requires a controlled ${kind} actor sheet so players and WM/Assistant GMs can open it, roleplay/control it, and manipulate its scene token.</p><p class="hint">This is required for Crichtonis mount, companion, robot/golem, and vehicle assets.</p></div>`,
        buttons: [{ action: 'create', label: `Create ${kind === 'vehicle' ? 'Vehicle' : 'Companion'} Actor`, default: true }, { action: 'cancel', label: 'Cancel' }],
        modal: true,
        rejectClose: false
      }).catch(() => 'cancel');
      proceed = choice === 'create';
    }
    if (!proceed) return null;
    const data = assetActorData(ownerActor, item, kind);
    const folder = await ensureAssetFolder(ownerActor, kind).catch(() => null);
    if (folder) data.folder = folder.id;
    const [created] = await Actor.createDocuments([data], { keepId: false });
    if (!created) return null;
    await item.update({
      'system.controlledAsset.enabled': true,
      'system.controlledAsset.kind': kind,
      'system.controlledAsset.actorUuid': created.uuid,
      'system.controlledAsset.actorType': created.type,
      'system.controlledAsset.ownerActorUuid': ownerActor.uuid,
      'system.controlledAsset.ownerActorName': ownerActor.name,
      'system.controlledAsset.sourceItemUuid': item.uuid,
      'system.controlledAsset.sourceItemId': item.id,
      'system.controlledAsset.sourceItemName': item.name,
      'system.controlledAsset.required': true,
      'system.controlledAsset.autoCreated': true,
      'system.controlledAsset.actorTemplate': assetTemplateForItem(item, kind),
      'system.controlledAsset.cargoSyncMode': 'asset-authoritative',
      'system.controlledAsset.registryStatus': 'linked',
      'system.controlledAsset.notes': `Linked ${kind} actor sheet created for scene/token control.`
    });
    await item.setFlag?.('crichtonis', 'controlledActorUuid', created.uuid);
    await this.syncControlledActorOwnership(ownerActor, created, item).catch(err => console.warn('Crichtonis | Controlled asset ownership sync failed.', err));
    await this.syncCargoBetweenItemAndActor(ownerActor, item, created).catch(err => console.warn('Crichtonis | Controlled asset cargo sync failed.', err));
    await this.updateRegistry(ownerActor, item, created, { status: 'linked' }).catch(err => console.warn('Crichtonis | Controlled asset registry update failed.', err));
    ui.notifications?.info?.(`Created linked ${kind} actor sheet for ${item.name}.`);
    return created;
  }

  static async openControlledActorForItem(ownerActor, item) {
    const actor = await this.ensureControlledActorForItem(ownerActor, item, { skipPrompt: false });
    actor?.sheet?.render?.(true);
    return actor;
  }

  static async syncControlledActorOwnership(ownerActor, assetActor, item = null) {
    if (!ownerActor || !assetActor?.update) return assetActor;
    if (!canManageControlledAssets(game.user)) return assetActor;
    const ownership = copyOwnershipFromActor(ownerActor);
    const updates = { ownership, 'system.asset.ownerActorUuid': ownerActor.uuid, 'system.asset.ownerActorName': ownerActor.name };
    if (item) {
      const kind = controlledKindForItemData(item);
      updates['system.asset.kind'] = kind || assetActor.type;
      updates['system.asset.sourceItemUuid'] = item.uuid;
      updates['system.asset.sourceItemName'] = item.name;
      updates['system.asset.linkedInventoryItemUuid'] = item.uuid;
      updates['system.asset.linkedInventoryItemName'] = item.name;
      updates['system.asset.registryStatus'] = 'linked';
    }
    await assetActor.update(updates);
    return assetActor;
  }

  static async syncCargoBetweenItemAndActor(ownerActor, item, assetActor) {
    if (!ownerActor || !item || !assetActor) return null;
    // The linked asset is the only authoritative cargo store. Legacy mirrored rows
    // require explicit WM reconciliation; no guessed merge, duplicate deletion or copy.
    const sourceRows = itemCargoRowsForAsset(ownerActor, item);
    const log=sourceRows.map(row=>({action:'owner-cargo-awaiting-wm-reconciliation',item:row.name,uuid:row.uuid,qty:row.system?.quantity??1}));
    if(log.length)ui.notifications?.warn?.('Legacy owner cargo requires WM reconciliation; existing quantities remain untouched. Transfer actual stock through inventory management.');
    const used = inventoryWeight(assetActor);
    const capacity = Number(assetActor.system?.encumbrance?.capacity || item.system?.controlledAsset?.actorTemplate?.cargoCapacity?.value || numericFromText(item.system?.maxWeight, 0) || 0) || 0;
    const summary = `${used.toFixed(2).replace(/\.00$/, '')} / ${capacity || 'WM confirmation'} wt on linked ${assetActor.type} actor; ${log.length} legacy owner rows awaiting explicit reconciliation.`;
    const logEntry = { at: nowStamp(), sourceItemUuid: item.uuid, assetActorUuid: assetActor.uuid, summary, changes: log.slice(-25) };
    await item.update({
      'system.controlledAsset.lastSyncSummary': summary,
      'system.controlledAsset.registryStatus': 'linked',
      'system.controlledAsset.cargoSyncMode': 'asset-authoritative'
    }).catch(() => null);
    const assetLog = Array.isArray(assetActor.system?.asset?.cargoSyncLog) ? foundry.utils.deepClone(assetActor.system.asset.cargoSyncLog) : [];
    assetLog.push(logEntry);
    await assetActor.update({
      'system.encumbrance.carriedWeight': used,
      'system.encumbrance.overburdened': capacity > 0 && used > capacity,
      'system.asset.lastSyncSummary': summary,
      'system.asset.registryStatus': 'linked',
      'system.asset.cargoSyncMode': 'asset-authoritative',
      'system.asset.cargoSyncLog': assetLog.slice(-20)
    }).catch(() => null);
    if (ownerActor) await this.updateRegistry(ownerActor, item, assetActor, { status: 'linked', summary, log: logEntry }).catch(() => null);
    return { used, capacity, summary, log };
  }

  static async updateRegistry(ownerActor, item, assetActor, extra = {}) {
    if (!ownerActor?.setFlag || !item || !assetActor) return null;
    const registry = foundry.utils.deepClone(ownerActor.getFlag('crichtonis', 'controlledAssetRegistry') ?? {});
    registry[item.id] = { itemId: item.id, itemUuid: item.uuid, itemName: item.name, actorUuid: assetActor.uuid, actorName: assetActor.name, actorType: assetActor.type, kind: controlledKindForItemData(item), status: extra.status || 'linked', summary: extra.summary || '', log: extra.log ?? null, updatedAt: nowStamp() };
    await ownerActor.setFlag('crichtonis', 'controlledAssetRegistry', registry);
    return registry;
  }

  static async orphanedControlledActors(ownerActor = null) {
    const ownerUuid = ownerActor?.uuid || '';
    const orphans = [];
    for (const actor of game.actors ?? []) {
      if (!actor.getFlag?.('crichtonis', 'controlledAssetActor')) continue;
      if (ownerUuid && actor.getFlag('crichtonis', 'ownerActorUuid') !== ownerUuid && actor.system?.asset?.ownerActorUuid !== ownerUuid) continue;
      const sourceUuid = actor.getFlag('crichtonis', 'sourceItemUuid') || actor.system?.asset?.sourceItemUuid || actor.system?.asset?.linkedInventoryItemUuid || '';
      const source = await resolveDocument(sourceUuid);
      if (!source) orphans.push(actor);
    }
    return orphans;
  }

  static async repairControlledAssetRegistry(ownerActor, options = {}) {
    if (!ownerActor) return { repaired: 0, broken: 0, orphaned: [] };
    let repaired = 0;
    let broken = 0;
    const orphaned = [];
    for (const item of ownerActor.items ?? []) {
      if (!this.isControlledAssetItem(item)) continue;
      const uuid = clean(item.system?.controlledAsset?.actorUuid || item.getFlag?.('crichtonis', 'controlledActorUuid'));
      let actor = await resolveActor(uuid);
      if (!actor) {
        actor = Array.from(game.actors ?? []).find(a =>
          a?.getFlag?.('crichtonis', 'controlledAssetActor') === true &&
          a.getFlag('crichtonis', 'ownerActorUuid') === ownerActor.uuid &&
          a.getFlag('crichtonis', 'sourceItemUuid') === item.uuid
        ) ?? null;
        if (actor) {
          await item.update({ 'system.controlledAsset.actorUuid': actor.uuid, 'system.controlledAsset.registryStatus': 'linked' }).catch(() => null);
          await item.setFlag?.('crichtonis', 'controlledActorUuid', actor.uuid).catch(() => null);
        }
      }
      if (actor) {
        await this.syncControlledActorOwnership(ownerActor, actor, item);
        await this.syncCargoBetweenItemAndActor(ownerActor, item, actor);
        repaired += 1;
      } else {
        broken += 1;
        orphaned.push({ itemId: item.id, itemName: item.name, actorUuid: uuid, reason: 'missing-linked-actor' });
        await item.update({ 'system.controlledAsset.registryStatus': 'broken-link' }).catch(() => null);
      }
    }
    for (const orphan of await this.orphanedControlledActors(ownerActor)) {
      orphaned.push({ actorId: orphan.id, actorName: orphan.name, actorUuid: orphan.uuid, reason: 'missing-source-item' });
      await orphan.update({ 'system.asset.orphanStatus': 'missing-source-item', 'system.asset.registryStatus': 'orphaned' }).catch(() => null);
    }
    if (ownerActor.setFlag) await ownerActor.setFlag('crichtonis', 'controlledAssetRegistryRepair', { repaired, broken, orphaned, updatedAt: nowStamp() });
    if (options.notify !== false) ui.notifications?.info?.(`Controlled asset registry checked: ${repaired} linked, ${broken} broken, ${orphaned.length} orphaned.`);
    return { repaired, broken, orphaned };
  }

  static #authorizedDeletions=new Set();
  static #pendingDeletions=new Set();
  static guardLinkedItemDeletion(item) {
    if(!item||!this.isControlledAssetItem(item))return true;
    const uuid=clean(item.system?.controlledAsset?.actorUuid||item.getFlag?.('crichtonis','controlledActorUuid'));
    if(!uuid)return true;
    if(this.#authorizedDeletions.has(item.uuid))return true;
    if(!canManageControlledAssets(game.user)) {
      ui.notifications?.warn?.('Only a WM/Assistant GM can delete a linked controlled asset.');
      return false;
    }
    if(this.#pendingDeletions.has(item.uuid))return false;
    this.#pendingDeletions.add(item.uuid);
    void this.confirmLinkedItemDeletion(item,uuid).catch(error=>{
      console.error('Crichtonis | linked asset deletion',error);
      ui.notifications?.error?.('Linked asset deletion failed; review both records.');
    }).finally(()=>this.#pendingDeletions.delete(item.uuid));
    return false; // Hooks are synchronous. Cancel the original deletion.
  }
  // A creation reset is one explicit operation. Authorize the exact items only,
  // leave all linked Actors intact, and never proceed past a partial deletion.
  static async removeKitItemsSafely(owner,items,{retainLinkedActors=false}={}) {
    const linked=items.filter(i=>this.isControlledAssetItem(i)&&clean(i.system?.controlledAsset?.actorUuid||i.getFlag?.('crichtonis','controlledActorUuid')));
    if(linked.length){
      if(!canManageControlledAssets(game.user)){ui.notifications.warn('Ask the WasteMaster to reset origins with linked assets.');return false;}
      const agreed=retainLinkedActors===true || await CricDialogV2.confirm({window:{title:'Reset linked creation assets'},modal:true,rejectClose:false,
        content:'<p>Remove the previous kit items while retaining their linked Actors for WasteMaster review?</p><ul>'+linked.map(i=>'<li>'+escapeHtml(i.name)+'</li>').join('')+'</ul>'});
      if(!agreed)return false;
    }
    for(const item of linked)this.#authorizedDeletions.add(item.uuid);
    try{
      await owner.deleteEmbeddedDocuments('Item',items.map(i=>i.id));
      if(items.some(i=>owner.items.has(i.id)))throw Error('Some kit items could not be removed; review inventory and linked assets before retrying.');
      return true;
    }finally{for(const item of linked)this.#authorizedDeletions.delete(item.uuid);}
  }
  static async confirmLinkedItemDeletion(item,uuid) {
    const assetActor=await resolveActor(uuid);
    const choice=await CricDialogV2.wait({
      window:{title:`Delete Linked Asset: ${item.name}`},
      content:`<p>Remove ${escapeHtml(item.name)}? The linked actor will NOT be deleted automatically. Keep it independent or cancel; review missing links before removal.</p>`,
      buttons:[{action:'unlink',label:'Remove item; retain actor',default:true},{action:'cancel',label:'Cancel'}],
      modal:true,rejectClose:false
    });
    if(choice!=='unlink')return false;
    this.#authorizedDeletions.add(item.uuid);
    try {
      const deleted=await item.delete();
      if(!deleted)return false;
      if(assetActor)await assetActor.update({'system.asset.sourceItemUuid':'','system.asset.linkedInventoryItemUuid':'','system.asset.registryStatus':'independent','system.asset.orphanStatus':'manually-unlinked'});
      return true;
    } finally {this.#authorizedDeletions.delete(item.uuid);}
  }

  static async markLinkedActorOrphaned(item){ const uuid=item?.system?.controlledAsset?.actorUuid||item?.getFlag?.('crichtonis','controlledActorUuid')||''; if(!uuid)return null; const actor=await fromUuid(uuid).catch(()=>null); if(actor?.update) await actor.update({'system.asset.orphanStatus':'source-item-deleted','system.asset.registryStatus':'orphaned','system.asset.lastSyncSummary':'Source inventory item was deleted; repair from Controlled Asset Dashboard.'}); return actor;}

  static async openRegistryDashboard(ownerActor = null) {
    const actor = ownerActor?.documentName === 'Actor' ? ownerActor : canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;
    if (!actor) return ui.notifications?.warn?.('Select or assign an owner actor before opening the controlled asset dashboard.');
    const result = await this.repairControlledAssetRegistry(actor, { notify: false }).catch(() => null);
    const registry = actor.getFlag?.('crichtonis', 'controlledAssetRegistry') ?? {};
    const rows = Object.values(registry).map(row => `<tr><td>${escapeHtml(row.itemName || '')}</td><td>${escapeHtml(row.kind || '')}</td><td>${escapeHtml(row.actorName || row.actorUuid || '')}</td><td>${escapeHtml(row.status || '')}</td><td>${escapeHtml(row.summary || '')}</td></tr>`).join('') || '<tr><td colspan="5">No linked controlled assets registered.</td></tr>';
    const orphanRows = (result?.orphaned ?? []).map(row => `<tr><td>${escapeHtml(row.itemName || row.actorName || '')}</td><td>${escapeHtml(row.actorUuid || '')}</td><td>${escapeHtml(row.reason || '')}</td></tr>`).join('') || '<tr><td colspan="3">No orphaned controlled assets found.</td></tr>';
    await CricDialogV2.wait({
      window: { title: `Controlled Assets: ${actor.name}` },
      content: `<div class="cric-dialog cric-controlled-asset-dashboard"><p>Registry repair: ${result?.repaired ?? 0} linked, ${result?.broken ?? 0} broken, ${result?.orphaned?.length ?? 0} orphaned.</p><h3>Linked Assets</h3><table class="cric-vendor-table"><thead><tr><th>Item</th><th>Kind</th><th>Actor</th><th>Status</th><th>Sync</th></tr></thead><tbody>${rows}</tbody></table><h3>Orphans / Broken Links</h3><table class="cric-vendor-table"><thead><tr><th>Record</th><th>UUID</th><th>Reason</th></tr></thead><tbody>${orphanRows}</tbody></table></div>`,
      buttons: [{ action: 'close', label: 'Close', default: true }],
      modal: false,
      rejectClose: false
    }).catch(() => null);
    return result;
  }

  static async ensureControlledActorsForOwner(ownerActor, options = {}) {
    const created = [];
    for (const item of ownerActor?.items ?? []) {
      if (!this.isControlledAssetItem(item)) continue;
      const actor = await this.ensureControlledActorForItem(ownerActor, item, { skipPrompt: options.skipPrompt ?? true, forceCreate: options.forceCreate ?? canManageControlledAssets(game.user) });
      if (actor) created.push(actor);
    }
    await this.repairControlledAssetRegistry(ownerActor, { notify: false }).catch(() => null);
    return created;
  }
}

export function registerControlledAssetHooks() {
  Hooks.on('updateActor', (actor, changes, _options, _userId) => {
    if (!canManageControlledAssets(game.user) || !changes?.ownership) return;
    if (actor?.getFlag?.('crichtonis', 'controlledAssetActor')) return;
    const ownerUuid = actor?.uuid;
    if (!ownerUuid) return;
    const linked = Array.from(game.actors ?? []).filter(a =>
      a?.getFlag?.('crichtonis', 'controlledAssetActor') === true &&
      (a.getFlag('crichtonis', 'ownerActorUuid') === ownerUuid || a.system?.asset?.ownerActorUuid === ownerUuid)
    );
    for (const asset of linked) {
      CrichtonisControlledAssetService.syncControlledActorOwnership(actor, asset)
        .catch(err => console.warn('Crichtonis | Ownership propagation failed for controlled asset.', err));
    }
  });
}

export async function cargoReconciliationDialog(){
 if(!game.user?.isGM||game.users?.activeGM&&game.users.activeGM.id!==game.user.id)return;
 const {readForm}=await import('./comet-equipment-service.mjs'),{executeTransfer,transferable}=await import('./comet-inventory-transactions.mjs');
 const e=x=>foundry.utils.escapeHTML(String(x??''));
 const pairs=[];for(const owner of game.actors??[])for(const item of owner.items??[]){
  const ref=item.system?.controlledAsset?.actorUuid||item.getFlag('crichtonis','controlledActorUuid');if(!ref)continue;
  const asset=await fromUuid(ref).catch(()=>null);if(!asset)continue;
  for(const row of itemCargoRowsForAsset(owner,item))pairs.push({owner,item,asset,row});
 }
 if(!pairs.length)return ui.notifications.info('No owner-side legacy cargo rows found.');
 const v=await readForm('Reconcile legacy cargo','<form><p>Choose actual owner-held stock and assigned asset; matching legacy mirrors must be inspected manually. No automatic deletion, merge or increased quantity.</p><select name="row">'+pairs.map(({owner,asset,row},i)=>'<option value="'+i+'">'+e(owner.name)+' → '+e(asset.name)+' · '+e(row.name)+' × '+row.system.quantity+'</option>').join('')+'</select><label>Operation<select name="op"><option value="transfer">Detach and transfer actual stock (no matching copy)</option><option value="record">Record inspected manual mirror resolution</option></select></label><label>Verified outcome / reason<textarea name="reason"></textarea></label><label><input type="checkbox" name="confirm"> Confirm actual identities, quantities, dependent items and existing cargo</label></form>',['row','op','reason','confirm']);
 if(!v?.confirm||!v.reason.trim())return;const p=pairs[Number(v.row)];if(!p)return;
 const {CometCampaignService}=await import('./comet-campaign-service.mjs'),j=await CometCampaignService.campaignJournal(),id=foundry.utils.randomID();
 const r={id,owner:p.owner.uuid,asset:p.asset.uuid,row:p.row.uuid,before:p.row.toObject(),reason:v.reason,state:'prepared'};
 const save=()=>j.setFlag('crichtonis','cometCargoMigration',{...(j.getFlag('crichtonis','cometCargoMigration')??{}),[id]:r});
 await save();
 try{
  if(v.op==='transfer'){
   if(Array.from(p.asset.items??[]).some(i=>i.getFlag('crichtonis','sourceItemUuid')===p.row.uuid||i.name===p.row.name))throw Error('Possible existing mirror or similarly named item. Inspect manually rather than double-transfer.');
   await p.row.update({'system.containerId':'','system.container':''});
   if(!transferable(p.row,p.owner))throw Error('This row has dependencies. Inspect before transfer.');
   await executeTransfer({source:p.owner,destination:p.asset,itemId:p.row.id,qty:Number(p.row.system.quantity??1),requestId:id,reason:v.reason,acceptOverload:true});
  }
  r.state='committed';await save();
 }catch(err){r.state='needs-reconciliation';r.error=String(err.message??err);await save();throw err;}
}
