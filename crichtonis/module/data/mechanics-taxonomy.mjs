export const CRIC_LIMB_TARGETS = [
  { id: 'head', label: 'Head' },
  { id: 'torso', label: 'Torso / Core' },
  { id: 'leftArm', label: 'Left Arm' },
  { id: 'rightArm', label: 'Right Arm' },
  { id: 'leftLeg', label: 'Left Leg' },
  { id: 'rightLeg', label: 'Right Leg' },
  { id: 'wing', label: 'Wing' },
  { id: 'tail', label: 'Tail' },
  { id: 'propulsion', label: 'Propulsion' },
  { id: 'hull', label: 'Hull / Body' },
  { id: 'cargoFrame', label: 'Cargo Frame' },
  { id: 'module', label: 'Module / Hardpoint' }
];

export const CRIC_ATTACK_TYPES = [
  'melee', 'ranged', 'thrown', 'unarmed', 'natural', 'weapon', 'ranged weapon', 'area', 'burst', 'cone', 'line', 'aura',
  'control', 'utility', 'buff', 'debuff', 'psy', 'psychic', 'gem affinity', 'divine gem expression', 'augmentation',
  'mutation', 'consumable', 'condition', 'mount', 'vehicle', 'module'
];

export const CRIC_DAMAGE_TYPES = [
  'slashing', 'piercing', 'stabbing', 'bludgeoning', 'bashing', 'impact', 'ballistic', 'explosive', 'fire', 'burn', 'cold',
  'frostbite', 'acid', 'poison', 'toxin', 'disease', 'radiation', 'electric', 'shock', 'electrocution', 'psychic',
  'psychic drain', 'force', 'healing', 'illusion', 'shadow', 'holy', 'divine', 'arcane', 'temporal', 'chemical', 'crystal',
  'smoke', 'data drain', 'non-lethal'
];

export const CRIC_TARGET_CLASSES = [
  'self', 'ally', 'enemy', 'creature', 'object', 'area', 'point in space', 'self or ally', 'enemy or area', 'single creature',
  'adjacent creature', 'mounted creature', 'vehicle', 'limb', 'body part', 'chosen target', 'remote location'
];

export const CRIC_TEMPLATE_SHAPES = [
  'self', 'single_target', 'single_target_melee', 'single_target_ranged', 'single_target_melee_or_ranged', 'burst', 'cone',
  'line', 'wall', 'aura', 'zone', 'touch', 'hearing_radius', 'sight_radius', 'emanation', 'path', 'remote'
];

export const CRIC_DEFENSE_TYPES = [
  'none', 'dodge', 'block', 'mitigation', 'resist', 'barrier', 'cover', 'opposed check', 'psychic barrier', 'mental intrusion',
  'misdirection', 'armor', 'limb hp'
];

const SPLITTER = /\s*(?:,|;|\/|\||\band\b|\bor\b)\s*/i;

export function splitMechanicList(value) {
  if (Array.isArray(value)) return Array.from(new Set(value.map((v) => String(v ?? '').trim()).filter(Boolean)));
  return Array.from(new Set(String(value ?? '').split(SPLITTER).map((v) => v.trim()).filter(Boolean)));
}

export function statusIdForConditionName(name) {
  const value = String(name ?? '').trim().toLowerCase();
  if (!value) return '';
  if (/on fire|burning/.test(value)) return 'crichtonis.on-fire';
  if (/acid/.test(value)) return 'crichtonis.acid-burned';
  if (/burn/.test(value)) return 'crichtonis.burned';
  if (/frost|cold/.test(value)) return 'crichtonis.frostbite';
  if (/electric|shock|electroc/.test(value)) return 'crichtonis.electrocuted';
  if (/poison|toxin|venom/.test(value)) return 'crichtonis.poisoned';
  if (/bleed/.test(value)) return 'crichtonis.bleeding';
  if (/stun/.test(value)) return 'crichtonis.stunned';
  if (/paraly/.test(value)) return 'crichtonis.paralyzed';
  if (/radiat|glowing plague/.test(value)) return 'crichtonis.irradiated';
  if (/starv/.test(value)) return 'crichtonis.starving';
  if (/dehydrat/.test(value)) return 'crichtonis.dehydrated';
  if (/non[- ]?lethal|subdual|subdue|knockout/.test(value)) return 'crichtonis.non-lethal-trauma';
  if (/dysentery|disease|infection|plague/.test(value)) return 'crichtonis.dysentery';
  if (/gangrene/.test(value)) return 'crichtonis.gangrene';
  if (/concuss/.test(value)) return 'crichtonis.concussed';
  if (/head trauma/.test(value)) return 'crichtonis.head-trauma';
  if (/blind/.test(value)) return 'crichtonis.blinded';
  if (/invisible/.test(value)) return 'crichtonis.invisible';
  if (/smoke|obscured/.test(value)) return 'crichtonis.obscured-by-smoke';
  if (/dark/.test(value)) return 'crichtonis.in-darkness';
  if (/mounted/.test(value)) return 'crichtonis.mounted';
  if (/airborne|flying/.test(value)) return 'crichtonis.airborne';
  if (/overburden/.test(value)) return 'crichtonis.overburdened';
  return '';
}

export function conditionForDamageType(damageType) {
  const types = splitMechanicList(damageType).join(' ').toLowerCase();
  if (!types) return '';
  if (/fire|burn|flame|inferno|heat/.test(types)) return 'crichtonis.burned';
  if (/acid|corros|caustic/.test(types)) return 'crichtonis.acid-burned';
  if (/electric|lightning|shock|electroc|static/.test(types)) return 'crichtonis.electrocuted';
  if (/cold|frost|ice|freeze|frozen/.test(types)) return 'crichtonis.frostbite';
  if (/poison|toxin|venom|noxious/.test(types)) return 'crichtonis.poisoned';
  if (/non[- ]?lethal|subdual|subdue|knockout/.test(types)) return 'crichtonis.non-lethal-trauma';
  if (/gangrene/.test(types)) return 'crichtonis.gangrene';
  if (/disease|plague|infection|dysentery/.test(types)) return 'crichtonis.dysentery';
  if (/paraly|petrif/.test(types)) return 'crichtonis.paralyzed';
  if (/stun|daze|sonic|thunder|concuss|impact|bludgeon|bash|crush|slam/.test(types)) return 'crichtonis.stunned';
  if (/radiat|glow/.test(types)) return 'crichtonis.irradiated';
  if (/bleed|slash|cut|lacer|blade|pierc|stab|puncture|arrow|bolt|ballistic|bullet/.test(types)) return 'crichtonis.bleeding';
  if (/smoke|ash|choke|obscur/.test(types)) return 'crichtonis.obscured-by-smoke';
  if (/blind|flash/.test(types)) return 'crichtonis.blinded';
  return '';
}
