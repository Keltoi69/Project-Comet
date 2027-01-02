export const CREATION_CHOICE_DEFAULT_TYPES = Object.freeze({
  item: 'gear', either: 'gear', mark: 'mark', kitreview: 'mark',
  feat: 'feat', toilerAffinity: 'toilerAffinity', toileraffinity: 'toilerAffinity', 'toiler-affinity': 'toilerAffinity',
  language: 'language', 'settlement-language': 'language', settlementlanguage: 'language', skill: 'skill',
  mutation: 'mutation', augmentation: 'augmentation', trinket: 'trinket', relic: 'trinket',
  gem: 'gem', armor: 'armor', weapon: 'weapon', 'natural-weapon': 'weapon', naturalweapon: 'weapon',
  gear: 'gear', equipment: 'gear', attribute: 'attribute', stat: 'attribute', stats: 'attribute',
  freeStat: 'attribute', freestat: 'attribute', freeStatPoint: 'attribute', freestatpoint: 'attribute',
  mount: 'mount', vehicle: 'vehicle', psypower: 'psypower', psyPower: 'psypower', 'psy-power': 'psypower',
  consumable: 'consumable', material: 'material', tool: 'tool', container: 'container',
  mountmodule: 'mountModule', mountModule: 'mountModule', 'mount-module': 'mountModule',
  armormod: 'armorMod', armorMod: 'armorMod', 'armor-mod': 'armorMod',
  action: 'action', kit: 'kit', reference: 'reference'
});

export function normalizeCreationChoiceType(value, fallback = 'gear') {
  const raw = String(value ?? '').trim();
  if (!raw) return fallback;
  const compact = raw.replace(/[\s_-]+/g, '').toLowerCase();
  return CREATION_CHOICE_DEFAULT_TYPES[raw]
    || CREATION_CHOICE_DEFAULT_TYPES[raw.toLowerCase?.()]
    || CREATION_CHOICE_DEFAULT_TYPES[compact]
    || fallback;
}

export function creationChoiceEffectiveType(choice, fallback = 'gear') {
  const raw = String(choice?.category || choice?.type || fallback || 'gear').trim();
  const direct = normalizeCreationChoiceType(raw, '');
  if (direct) return direct;
  if (/free\s*stat|attribute|stat\s*point/i.test(`${raw} ${choice?.text || ''}`)) return 'attribute';
  return fallback;
}

export function normalizeChoiceKeyPart(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeHierarchicalChoiceKey(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (raw.includes(':')) return raw.split(':').map(normalizeChoiceKeyPart).filter(Boolean).join(':');
  return normalizeChoiceKeyPart(raw);
}

export function creationChoiceSourceKey(value) {
  const original = String(value ?? '').trim();
  const raw = original
    .replace(/\b(specie|species|societie|society|background|occupation)s?\s+kit\b/ig, '')
    .replace(/\bkit\b/ig, '')
    .trim();
  if (original.includes(':')) return normalizeHierarchicalChoiceKey(original);
  return normalizeChoiceKeyPart(raw) || normalizeChoiceKeyPart(original);
}

export function choiceSourceKey(choice) {
  const explicit = creationChoiceSourceKey(choice?.kitSourceId || choice?.kitSourceKey || choice?.sourceKey || choice?.originKey || '');
  if (explicit) return explicit;
  const source = creationChoiceSourceKey(choice?.source || choice?.origin || choice?.kit || '');
  if (source) return source;
  const fallback = normalizeChoiceKeyPart([choice?.category || choice?.type || 'choice', choice?.text || choice?.name || choice?.uuid || 'selection'].filter(Boolean).join(' '));
  return `choice:${fallback || 'unkeyed'}`;
}

export function creationChoiceKey(choice) {
  const explicit = normalizeHierarchicalChoiceKey(choice?.choiceKey || choice?.kitChoiceKey || choice?.id || '');
  if (explicit) return explicit;
  const source = choiceSourceKey(choice);
  const category = normalizeChoiceKeyPart(choice?.category || choice?.type || 'choice') || 'choice';
  const type = normalizeChoiceKeyPart(choice?.type || '');
  const text = normalizeChoiceKeyPart(choice?.text || choice?.name || choice?.uuid || 'selection') || 'selection';
  const allowed = (choice?.allowedTypes ?? []).map(normalizeChoiceKeyPart).filter(Boolean).sort().join('-or-');
  const required = (choice?.requiredTags ?? []).map(normalizeChoiceKeyPart).filter(Boolean).sort().join('-');
  const preferred = (choice?.preferredTags ?? []).map(normalizeChoiceKeyPart).filter(Boolean).sort().join('-');
  const filterTier = [choice?.minTier ? `min${choice.minTier}` : '', choice?.maxTier ? `max${choice.maxTier}` : ''].filter(Boolean).join('-');
  const detail = [type || allowed || 'choice', text, required, preferred, filterTier].filter(Boolean).join('-');
  return [source, category, detail].filter(Boolean).join(':');
}
