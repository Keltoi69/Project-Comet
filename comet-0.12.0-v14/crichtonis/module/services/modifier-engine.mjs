function clean(value) { return String(value ?? '').trim(); }
function lower(value) { return clean(value).toLowerCase(); }
function asList(value) {
  if (Array.isArray(value)) return value.map(v => lower(v)).filter(Boolean);
  return clean(value).split(/[,;|]+/).map(v => lower(v)).filter(Boolean);
}

function itemTags(item) {
  const s = item?.system ?? {};
  return Array.from(new Set([
    item?.type,
    item?.name,
    s.category,
    s.subtype,
    s.selectionGroup,
    s.itemClass,
    s.weaponClass,
    s.attackProfileName,
    s.attackDamageType,
    s.damageType,
    s.activation?.actionType,
    s.activation?.trigger,
    s.automation?.attackType,
    s.automation?.trigger,
    s.combatProfile?.attackType,
    s.combatProfile?.activationMode,
    ...asList(s.choiceTags),
    ...asList(s.attackTypes),
    ...asList(s.damageTypes),
    ...asList(s.conditionNames)
  ].map(lower).filter(Boolean)));
}

function actorText(actor) {
  const s = actor?.system ?? {};
  const features = Array.isArray(s.freeformFeatures) ? s.freeformFeatures.join(' ') : '';
  const itemNames = Array.from(actor?.items ?? []).filter(i => ['feat', 'occupation', 'kit', 'action'].includes(i.type)).map(i => i.name).join(' ');
  return lower([s.occupation, s.background, s.society, s.species, features, itemNames].filter(Boolean).join(' '));
}

function hasAny(tags, ...needles) {
  return needles.some(n => tags.some(tag => tag.includes(n)));
}

function phaseKey(phase = '') {
  return lower(phase).replace(/[^a-z0-9]+/g, '');
}

export class CrichtonisModifierEngine {
  static contextTags(context = {}) {
    const tags = new Set(asList(context.tags));
    for (const tag of itemTags(context.item)) tags.add(tag);
    if (context.type) tags.add(lower(context.type));
    if (context.mode) tags.add(lower(context.mode));
    if (context.attribute) tags.add(lower(context.attribute));
    return Array.from(tags).filter(Boolean);
  }

  static rollBonus(actor, context = {}) {
    const tags = this.contextTags(context);
    const text = actorText(actor);
    const notes = [];
    let autoSuccesses = 0;

    if (/chymist|chemist|alchemist/.test(text) && hasAny(tags, 'alchemy', 'chymist', 'poison', 'potion', 'consumable', 'acid', 'chemical')) {
      autoSuccesses += 1;
      notes.push('Occupation feature: Chymist/alchemical context (+1 automatic success).');
    }
    if (/mechanic|engineer|golem crafter|tinkerer|wright/.test(text) && hasAny(tags, 'gem', 'workbench', 'repair', 'module', 'mount', 'vehicle', 'synapse', 'rail', 'craft', 'mechanic')) {
      autoSuccesses += 1;
      notes.push('Occupation feature: Mechanic/gear-work context (+1 automatic success).');
    }
    if (/spellbrand|engraver|printmaker/.test(text) && hasAny(tags, 'spellbrand', 'engraving', 'print', 'plate', 'trigger')) {
      autoSuccesses += 1;
      notes.push('Occupation feature: Spellbrand/engraving context (+1 automatic success).');
    }
    if ((context.mounted || hasAny(tags, 'mounted', 'mount', 'rider', 'saddle')) && /rider|mounted|beast/.test(text)) {
      autoSuccesses += 1;
      notes.push('Occupation/feature context: mounted action (+1 automatic success).');
    }

    return { autoSuccesses, notes, tags };
  }

  static async processTurnTriggers(actor, { phase = 'startTurn', combat = null } = {}) {
    if (!actor) return [];
    const text = actorText(actor);
    const notes = [];
    const activeRide = actor.system?.travel?.activeMountVehicleId ? actor.items?.get(actor.system.travel.activeMountVehicleId) : null;
    const key = phaseKey(phase);

    if (key === 'endturn' && activeRide && /rider|mounted|beast|animal|cavalry/.test(text)) {
      notes.push(`Mounted occupation/feature reminder: resolve any end-of-turn rider, mount, or companion trigger for ${activeRide.name}.`);
    }

    for (const item of actor.items ?? []) {
      const triggerText = lower(item.system?.activation?.trigger || item.system?.automation?.trigger || item.system?.combatProfile?.activationMode || '');
      if (!triggerText) continue;
      const normalized = phaseKey(triggerText);
      if (!(normalized.includes(key) || (key === 'startturn' && normalized.includes('start')) || (key === 'endturn' && normalized.includes('end')))) continue;
      notes.push(`${item.name}: ${item.system?.automation?.output || item.system?.bonuses || item.system?.description || 'trigger available.'}`);
    }

    if (notes.length) {
      const list = notes.map(n => `<li>${foundry.utils.escapeHTML(n)}</li>`).join('');
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(actor.name)} ${foundry.utils.escapeHTML(phase)} Triggers</h3><ul>${list}</ul></div>`,
        flags: { crichtonis: { turnTriggers: true, phase, combatId: combat?.id ?? '' } }
      });
    }
    return notes;
  }
}
