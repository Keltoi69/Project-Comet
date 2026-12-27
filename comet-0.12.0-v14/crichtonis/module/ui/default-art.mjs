const DEFAULT_ROOT = 'systems/crichtonis/assets/icons/defaults';

function defaultFeatureIcon(category = '') {
  const normalized = String(category || '').toLowerCase();
  const allowed = new Set(['combat', 'social', 'tech', 'survival', 'psychic', 'magic', 'medicine', 'crafting', 'mounted', 'mutation']);
  const key = allowed.has(normalized) ? normalized : 'feat';
  return `${DEFAULT_ROOT}/feature-icons/feats/${key}.svg`;
}

function defaultItemIcon(item) {
  const type = item?.type;
  const category = item?.system?.category || item?.system?.subtype || '';
  switch (type) {
    case 'weapon': return `${DEFAULT_ROOT}/items/weapons/weapon.svg`;
    case 'armor': return `${DEFAULT_ROOT}/items/armor/armor.svg`;
    case 'ammo': return `${DEFAULT_ROOT}/items/ammo/ammo.svg`;
    case 'gem': return `${DEFAULT_ROOT}/items/gems/gem.svg`;
    case 'feat': return defaultFeatureIcon(category);
    case 'psypower': return `${DEFAULT_ROOT}/feature-icons/powers/psypower.svg`;
    case 'condition': return `${DEFAULT_ROOT}/feature-icons/conditions/condition.svg`;
    case 'mount': return `${DEFAULT_ROOT}/items/gear/mount.svg`;
    case 'vehicle': return `${DEFAULT_ROOT}/items/gear/vehicle.svg`;
    case 'augmentation': return `${DEFAULT_ROOT}/items/gear/augmentation.svg`;
    case 'trinket': return `${DEFAULT_ROOT}/items/gear/trinket.svg`;
    case 'society':
    case 'background':
    case 'species':
    case 'occupation': return `${DEFAULT_ROOT}/feature-icons/feats/origin.svg`;
    default: return `${DEFAULT_ROOT}/items/gear/gear.svg`;
  }
}

const ACTOR_ICON_MAP = {
  character: `${DEFAULT_ROOT}/player-characters/character.svg`,
  npc: `${DEFAULT_ROOT}/npcs/npc.svg`
};

function isDefaultIcon(img) {
  if (!img) return true;
  return [
    'icons/svg/mystery-man.svg',
    'icons/svg/item-bag.svg',
    'icons/svg/book.svg',
    'icons/svg/combat.svg',
    'icons/svg/wing.svg',
    'icons/svg/explosion.svg'
  ].includes(img) || img.includes('/assets/icons/defaults/item-generic.svg');
}

export function registerCrichtonisDefaultArtHooks() {
  Hooks.on('preCreateActor', (actor, data) => {
    const type = data.type ?? actor.type;
    const img = data.img ?? actor.img;
    if (isDefaultIcon(img) && ACTOR_ICON_MAP[type]) actor.updateSource({ img: ACTOR_ICON_MAP[type] });
  });

  Hooks.on('preCreateItem', (item, data) => {
    const img = data.img ?? item.img;
    if (isDefaultIcon(img)) item.updateSource({ img: defaultItemIcon(data ?? item) });
  });

  Hooks.on('preCreateCombat', (combat, data) => {
    const img = data.img ?? combat.img;
    if (isDefaultIcon(img)) combat.updateSource({ img: `${DEFAULT_ROOT}/feature-icons/conditions/combat.svg` });
  });
}

// 0.10.94 structured default icon folders: player-characters, non-player-characters, creatures, locations, maps, background-images, token-frames, feature-icons, vendors, languages.
