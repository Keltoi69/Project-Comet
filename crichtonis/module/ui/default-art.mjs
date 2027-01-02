const DEFAULT_ROOT = 'systems/crichtonis/assets/icons/defaults';

function defaultFeatureIcon(category = '') {
  const normalized = String(category || '').toLowerCase();
  const allowed = new Set(['combat', 'social', 'tech', 'survival', 'psychic', 'magic', 'medicine', 'crafting', 'mounted', 'mutation', 'defense', 'leadership', 'lore', 'perception']);
  const key = allowed.has(normalized) ? normalized : 'feat';
  return `${DEFAULT_ROOT}/feature-icons/feats/${key}.svg`;
}

function defaultGemIcon(item) {
  const size = String(item?.system?.gemSize || item?.system?.size || '').toLowerCase();
  if (size.includes('tiny')) return `${DEFAULT_ROOT}/items/gems/gem-tiny.webp`;
  if (size.includes('small')) return `${DEFAULT_ROOT}/items/gems/gem-small.webp`;
  if (size.includes('big') || size.includes('large')) return `${DEFAULT_ROOT}/items/gems/gem-big.webp`;
  if (size.includes('reg') || size.includes('medium')) return `${DEFAULT_ROOT}/items/gems/gem-reg.webp`;
  return `${DEFAULT_ROOT}/items/gems/gem.webp`;
}

function defaultSocietyIcon(name = '') {
  const n = String(name || '').toLowerCase();
  if (n.includes('lost')) return `${DEFAULT_ROOT}/feature-icons/societies/the-lost.webp`;
  if (n.includes('degenerate')) return `${DEFAULT_ROOT}/feature-icons/societies/the-degenerates.webp`;
  if (n.includes('survivalist')) return `${DEFAULT_ROOT}/feature-icons/societies/the-survivalists.webp`;
  if (n.includes('wild')) return `${DEFAULT_ROOT}/feature-icons/societies/the-wild-ones.webp`;
  return `${DEFAULT_ROOT}/feature-icons/feats/origin.svg`;
}

function defaultItemIcon(item) {
  const type = item?.type;
  const name = String(item?.name || '').toLowerCase();
  const category = item?.system?.category || item?.system?.subtype || '';
  switch (type) {
    case 'weapon': return `${DEFAULT_ROOT}/items/weapons/weapon.svg`;
    case 'synapsearm': return `${DEFAULT_ROOT}/items/weapons/synapsearm.webp`;
    case 'armor':
      if (name.includes('lifter') || name.includes('mechsuit')) return `${DEFAULT_ROOT}/items/armor/lifter-suit.webp`;
      return `${DEFAULT_ROOT}/items/armor/armor.svg`;
    case 'ammo': return `${DEFAULT_ROOT}/items/ammo/ammo.svg`;
    case 'gem': return defaultGemIcon(item);
    case 'consumable': return `${DEFAULT_ROOT}/items/consumables/consumable.svg`;
    case 'tool': return `${DEFAULT_ROOT}/items/tools/tools.svg`;
    case 'feat': return defaultFeatureIcon(category);
    case 'psypower': return `${DEFAULT_ROOT}/feature-icons/powers/psypower.svg`;
    case 'condition': return `${DEFAULT_ROOT}/feature-icons/conditions/condition.svg`;
    case 'mount':
      if (name.includes('thunderhorse')) return `${DEFAULT_ROOT}/items/gear/thunderhorse.webp`;
      if (name.includes('glider')) return `${DEFAULT_ROOT}/items/gear/aether-glider.webp`;
      return `${DEFAULT_ROOT}/items/gear/mount.svg`;
    case 'vehicle':
      if (name.includes('thunderhorse')) return `${DEFAULT_ROOT}/items/gear/thunderhorse.webp`;
      if (name.includes('glider')) return `${DEFAULT_ROOT}/items/gear/aether-glider.webp`;
      return `${DEFAULT_ROOT}/items/gear/vehicle.svg`;
    case 'augmentation': return `${DEFAULT_ROOT}/items/gear/augmentation.svg`;
    case 'trinket': return `${DEFAULT_ROOT}/items/gear/trinket.svg`;
    case 'society': return defaultSocietyIcon(item?.name);
    case 'background':
    case 'species':
    case 'occupation': return `${DEFAULT_ROOT}/feature-icons/feats/origin.svg`;
    default: return `${DEFAULT_ROOT}/items/gear/gear.svg`;
  }
}

const ACTOR_ICON_MAP = {
  character: `${DEFAULT_ROOT}/player-characters/character.svg`,
  npc: `${DEFAULT_ROOT}/npcs/npc.svg`,
  companion: `${DEFAULT_ROOT}/creatures/creature.svg`,
  vehicle: `${DEFAULT_ROOT}/items/gear/vehicle.svg`
};

export const actorDefaultImage=type=>ACTOR_ICON_MAP[type]??null;
const obsoleteActorArt=img=>img===`${DEFAULT_ROOT}/item-generic.svg`;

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
    const art=actorDefaultImage(type);if(!art)return;
    const changes={};if(isDefaultIcon(img))changes.img=art;
    if(isDefaultIcon(data.prototypeToken?.texture?.src??actor.prototypeToken?.texture?.src))changes['prototypeToken.texture.src']=changes.img??img??art;
    if(Object.keys(changes).length)actor.updateSource(changes);
  });

  Hooks.on('preCreateToken',(token,data)=>{
    const art=actorDefaultImage(token.actor?.type);
    if(art&&isDefaultIcon(data.texture?.src??token.texture?.src))token.updateSource({'texture.src':token.actor?.img&&!isDefaultIcon(token.actor.img)?token.actor.img:art});
  });
  const replacedStatusIcons=new Set(['droplet','smoke','ice-aura','daze','diamond']);
  async function repairEffectArt(actor){
    const changes=Array.from(actor?.effects??[]).flatMap(e=>{const match=String(e.img??'').match(/^icons\/svg\/([^/]+)\.svg$/);return match&&replacedStatusIcons.has(match[1])?[{_id:e.id,img:'systems/crichtonis/assets/icons/status/'+match[1]+'.svg'}]:[];});
    if(changes.length)try{await actor.updateEmbeddedDocuments('ActiveEffect',changes);}catch(e){console.warn('Crichtonis | legacy effect icon repair',e);}
  }
  // Repair only the exact historical generic placeholder. User-selected art is preserved.
  Hooks.once('ready',async()=>{
    if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id)return;
    for(const actor of game.actors??[]){
      const art=actorDefaultImage(actor.type);if(!art)continue;
      const changes={};if(obsoleteActorArt(actor.img))changes.img=art;
      if(obsoleteActorArt(actor.prototypeToken?.texture?.src))changes['prototypeToken.texture.src']=changes.img??actor.img??art;
      if(Object.keys(changes).length)try{await actor.update(changes);}catch(e){console.warn('Crichtonis | actor placeholder repair',e);}
      await repairEffectArt(actor);
    }
    for(const scene of game.scenes??[]){
      const changes=Array.from(scene.tokens??[]).filter(t=>obsoleteActorArt(t.texture?.src)&&actorDefaultImage(t.actor?.type)).map(t=>({_id:t.id,'texture.src':obsoleteActorArt(t.actor.img)?actorDefaultImage(t.actor.type):t.actor.img||actorDefaultImage(t.actor.type)}));
      if(changes.length)try{await scene.updateEmbeddedDocuments('Token',changes);}catch(e){console.warn('Crichtonis | token placeholder repair',e);}
      for(const token of scene.tokens??[])if(!token.actorLink&&token.actor)await repairEffectArt(token.actor);
    }
  });
  // Give the native journal TOC room without changing unrelated system journals or enforcing a resize.
  const sized=new WeakSet();
  function widenJournal(app){
    const doc=app?.document??app?.object;
    if(doc?.documentName!=='JournalEntry'||!String(doc.pack??'').startsWith('crichtonis.')||sized.has(app))return;
    sized.add(app);
    if(globalThis.innerWidth>=1050&&Number(app.position?.width??0)>0&&Number(app.position.width)<=780)app.setPosition?.({width:Math.min(1000,globalThis.innerWidth-80)});
  }
  Hooks.on('renderJournalEntrySheet',widenJournal);
  Hooks.on('renderApplicationV2',widenJournal);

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
