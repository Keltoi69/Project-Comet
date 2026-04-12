const ITEM_ICON_MAP = {
  weapon: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  armor: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  gear: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  feat: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  psypower: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  mutation: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  augmentation: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  mount: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  vehicle: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  trinket: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  gem: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  condition: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  society: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  background: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  species: 'systems/crichtonis/assets/icons/defaults/item-generic.svg',
  occupation: 'systems/crichtonis/assets/icons/defaults/item-generic.svg'
};

const ACTOR_ICON_MAP = {
  character: 'systems/crichtonis/assets/icons/defaults/actor-character.svg',
  npc: 'systems/crichtonis/assets/icons/defaults/actor-npc.svg'
};

function isDefaultIcon(img) {
  if (!img) return true;
  return img === 'icons/svg/mystery-man.svg' || img === 'icons/svg/item-bag.svg' || img === 'icons/svg/combat.svg';
}

export function registerCrichtonisDefaultArtHooks() {
  Hooks.on('preCreateActor', (actor, data, options, userId) => {
    const type = data.type ?? actor.type;
    const img = data.img ?? actor.img;
    if (isDefaultIcon(img) && ACTOR_ICON_MAP[type]) actor.updateSource({ img: ACTOR_ICON_MAP[type] });
  });

  Hooks.on('preCreateItem', (item, data) => {
    const type = data.type ?? item.type;
    const img = data.img ?? item.img;
    if (isDefaultIcon(img) && ITEM_ICON_MAP[type]) item.updateSource({ img: ITEM_ICON_MAP[type] });
  });

  Hooks.on('preCreateCombat', (combat, data) => {
    const img = data.img ?? combat.img;
    if (isDefaultIcon(img)) combat.updateSource({ img: 'systems/crichtonis/assets/icons/defaults/combat.svg' });
  });
}
