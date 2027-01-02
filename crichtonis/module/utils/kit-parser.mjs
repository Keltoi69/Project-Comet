function titleCase(value) {
  return String(value ?? '').replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1));
}

export function parseStatMods(text) {
  const mods = { mind: 0, precision: 0, tact: 0, power: 0, resistance: 0 };
  if (!text) return mods;
  const input = String(text).replaceAll('Stats:', '').trim();
  const lowered = input.toLowerCase();
  if (/\+\s*2\s+to\s+all\s+(stats|attributes)/i.test(lowered)) {
    for (const key of Object.keys(mods)) mods[key] += 2;
  }

  // Parse permanent creation modifiers only. Conditional/operational clauses such as
  // "while the suit is operational", "when separated", or "per functional Synapsearm"
  // should not change the base attributes shown by the character builder.
  const clauses = input.split(/[.;]/).flatMap(part => String(part || '').split(','));
  const regex = /([+-]\s*\d+)\s*(?:to\s+)?(mind|precision|tact|power|resistance)\b/gi;
  for (const clause of clauses) {
    const segment = String(clause || '').trim();
    if (!segment) continue;
    if (/\b(when|while|if|unless|separated|away from|without|per\s+functional|per\s+synapsearm|per\s+[^,.;]+functional)\b/i.test(segment)) continue;
    for (const match of segment.matchAll(regex)) {
      mods[match[2].toLowerCase()] += Number(String(match[1]).replace(/\s+/g, ''));
    }
  }
  return mods;
}

export function parseFreeStatPoints(text) {
  const input = String(text ?? '');
  let total = 0;
  const match = input.match(/([0-9]+)\s+free\s+stats?/i);
  if (match) total += Number(match[1]);
  for (const choice of input.matchAll(/\+\s*([0-9]+)\s+to\s+(?:an\s+)?attribute\s+of\s+(?:your\s+)?choice/gi)) {
    total += Number(choice[1]);
  }
  return total;
}

export function parseAttributeLimits(text) {
  const caps = { mind: -1, precision: -1, tact: -1, power: -1, resistance: -1 };
  const locks = { mind: -1, precision: -1, tact: -1, power: -1, resistance: -1 };
  const input = String(text ?? '');

  // Only unconditional creation-time caps are applied to the actor sheet.
  // Conditional social limits like "Tact with Non-Squamch limited to 5" are reference notes, not sheet caps.
  for (const match of input.matchAll(/\b(mind|precision|tact|power|resistance)\b\s+limited\s+to(?:\s+a\s+max\s+of)?\s+(\d+)/gi)) {
    caps[match[1].toLowerCase()] = Number(match[2]);
  }
  for (const match of input.matchAll(/\b(mind|precision|tact|power|resistance)\s+locked at\s+(\d+)/gi)) {
    locks[match[1].toLowerCase()] = Number(match[2]);
  }
  return { caps, locks };
}

export function wordsToNumber(token, numberWords) {
  if (!token) return 0;
  const normalized = String(token).trim().toLowerCase();
  if (/^\d+$/.test(normalized)) return Number(normalized);
  return numberWords[normalized] ?? 0;
}

export function tokenizeKitText(text) {
  if (!text) return [];
  const input = String(text);
  const tokens = [];
  let current = '';
  let depth = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(' || ch === '[') { depth++; current += ch; continue; }
    if (ch === ')' || ch === ']') { depth = Math.max(0, depth - 1); current += ch; continue; }
    if (depth === 0) {
      if (ch === ',') {
        const cleaned = current.replace(/^[\s.]+|[\s.]+$/g, '');
        if (cleaned) tokens.push(cleaned);
        current = '';
        continue;
      }
      if (/^ and /i.test(input.slice(i, i + 5))) {
        const cleaned = current.replace(/^[\s.]+|[\s.]+$/g, '');
        if (cleaned) tokens.push(cleaned);
        current = '';
        i += 4;
        continue;
      }
    }
    current += ch;
  }
  const tail = current.replace(/^[\s.]+|[\s.]+$/g, '');
  if (tail) tokens.push(tail);
  return tokens;
}

export function deriveResourceChanges(token, parserData) {
  const numberWords = parserData?.numberWords ?? {};
  const lowered = token.toLowerCase();
  const match = lowered.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|an)\b/);
  const quantity = wordsToNumber(match?.[1], numberWords) || 1;

  const changes = { tc: 0, rations: 0, water: 0 };
  if (/\btc\b|trade\s*coin|trade\s*card/.test(lowered)) changes.tc += quantity;
  if (/ration/.test(lowered)) changes.rations += quantity;
  if (/water\s*skin|waterskin|jug|purified water/.test(lowered)) changes.water += quantity;
  return changes;
}

export function parseLanguageSignals(text, gameData) {
  const found = new Set();
  const pending = [];
  const input = String(text ?? '');
  const knownLanguages = gameData?.reference?.languages ?? [];
  for (const lang of knownLanguages) {
    if (new RegExp(`\\b${lang.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(input)) found.add(lang.name);
  }
  for (const match of input.matchAll(/(one|two|three|four|five|\d+)\s+(?:ancient|modern|additional)?\s*languages?\s+of\s+your\s+choice/gi)) {
    const quantity = Number(match[1]) || ({ one: 1, two: 2, three: 3, four: 4, five: 5 }[match[1].toLowerCase()] ?? 1);
    pending.push({ category: 'language', text: match[0], quantity, source: 'language choice' });
  }
  if (/spoken language of their settlement/i.test(input)) pending.push({ category: 'language', text: 'Settlement language', quantity: 1, source: 'species language choice' });
  return { found: Array.from(found), pending };
}


export function parseChoiceCount(text) {
  const input = String(text ?? '').toLowerCase();
  const words = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
  const explicit = input.match(/(?:choose|select|pick|any)\s+(\d+|one|two|three|four|five)\b/);
  if (explicit) return Number(explicit[1]) || words[explicit[1]] || 1;
  const leading = input.match(/^(\d+|one|two|three|four|five)\s+/);
  if (leading) return Number(leading[1]) || words[leading[1]] || 1;
  const loose = input.match(/\b(\d+|one|two|three|four|five)\s+(?:first[-\s]?tier\s+)?(?:cybernetic\s+)?(?:implants?|augmentations?|mutations?|tools?|gear items?|items?)\b/);
  if (loose) return Number(loose[1]) || words[loose[1]] || 1;
  if (/full sequence.*\bmutation/.test(input)) return 3;
  if (/sequence of mutations up to.*\b2\b|mutations up to.*\b2\b/.test(input)) return 2;
  return 1;
}

export function parseChoiceObjects(token) {
  const text = String(token ?? '').trim();
  const lowered = text.toLowerCase();
  const quantity = parseChoiceCount(text);
  const choices = [];
  const push = (category, hints = {}, label = text) => {
    const requiredTags = Array.from(new Set([...(hints.requiredTags ?? []), ...(hints.tags ?? [])].filter(Boolean)));
    const preferredTags = Array.from(new Set([...(hints.preferredTags ?? [])].filter(Boolean)));
    const allowedTypes = Array.from(new Set([...(hints.allowedTypes ?? [])].filter(Boolean)));
    const type = String(hints.type || category || '').trim();
    const signature = `${category}:${label}:${requiredTags.join('|')}:${preferredTags.join('|')}:${allowedTypes.join('|')}`;
    if (choices.some(choice => choice._signature === signature)) return;
    choices.push({
      category,
      text: label,
      quantity,
      type,
      filter: hints.filter ?? {},
      requiredTags,
      preferredTags,
      allowedTypes,
      minTier: hints.minTier ?? hints.filter?.minTier,
      maxTier: hints.maxTier ?? hints.filter?.maxTier,
      raw: text,
      _signature: signature
    });
  };

  if (/survival(?:-based)? feat/.test(lowered)) push('feat', { requiredTags: ['survival'] }, text);
  if (/combat feat/.test(lowered)) push('feat', { requiredTags: ['combat'] }, text);
  if (/tech|technical|craft/.test(lowered) && /feat/.test(lowered)) push('feat', { requiredTags: ['tech'] }, text);
  if (/social|diplomacy|trade/.test(lowered) && /feat/.test(lowered)) push('feat', { requiredTags: ['social'] }, text);
  if (/psychic|psy/.test(lowered) && /feat/.test(lowered)) push('feat', { requiredTags: ['psychic'] }, text);
  if (/mounted|riding/.test(lowered) && /feat/.test(lowered)) push('feat', { requiredTags: ['mounted'] }, text);
  if (/feat/.test(lowered) && !choices.some(choice => choice.category === 'feat')) push('feat', {}, text);

  if (/psy|psychic/.test(lowered) && /power/.test(lowered)) push('psypower', {}, text);
  if (/mutation/.test(lowered) && !/sequence of mutations up to|mutations up to|full sequence|tier\s*1\s*[-–—]?\s*3/.test(lowered)) push('mutation', {}, text);
  if (/augmentation|agumentation|augment|agument/.test(lowered) && !(/first[-\s]?tier/.test(lowered) && /(cybernetic|implant|augmentation|agumentation|augment|agument)/.test(lowered))) push('augmentation', {}, text);
  if (/toiler/.test(lowered) && /affinity/.test(lowered)) push('toilerAffinity', { requiredTags: ['toiler', 'affinity'] }, text);
  if (/language/.test(lowered) && /choose|select|pick|of your choice|additional|settlement language|spoken language of (?:your|their) settlement|\b(?:one|two|three|four|five|\d+)\s+(?:ancient|modern|additional)?\s*languages?/.test(lowered)) push('language', {}, text);
  if (/condition|status effect/.test(lowered)) push('condition', {}, text);

  if (/sequence of mutations up to.*\b2\b|mutations up to.*\b2\b/.test(lowered)) {
    push('mutation', { allowedTypes: ['mutation'], preferredTags: ['tier-1', 'tier-2'], minTier: 1, maxTier: 2, type: 'tier<=2' }, text);
  }
  if (/full sequence.*mutation|tier\s*1\s*[-–—]?\s*3.*mutation|1\s*[-–—]?\s*3\s*tier.*mutation/.test(lowered)) {
    push('mutation', { allowedTypes: ['mutation'], preferredTags: ['tier-1', 'tier-2', 'tier-3'], minTier: 1, maxTier: 3, type: 'tier1-3_full_sequence' }, text);
  }
  if (/first[-\s]?tier/.test(lowered) && /(cybernetic|implant|augmentation|agumentation|augment|agument)/.test(lowered)) {
    push('augmentation', { allowedTypes: ['augmentation'], preferredTags: ['tier-1', 'implant', 'cybernetic'], minTier: 1, maxTier: 1, type: 'tier1_or_implant' }, text);
  }
  if (/small token|membership token|tribal membership|artistic token|token symbol|symbolizing tribal membership/.test(lowered)) push('trinket', { allowedTypes: ['trinket', 'gear'], preferredTags: ['token', 'trinket', 'minor', 'tribal'] }, text);
  if (/small relic|small tech or magic relic|small tech relic|small magic relic|minor relic|minor magical relic|minor arcane relic|minor old[-\s]?world trinket|old[-\s]?world trinket|minor trinket|tech trinket|magical trinket|small magical trinket/.test(lowered)) push('trinket', { allowedTypes: ['trinket', 'gear'], preferredTags: ['relic', 'trinket', 'minor', /tech/.test(lowered) ? 'tech' : '', /arcane|magic|magical/.test(lowered) ? 'magic' : '', /old[-\s]?world/.test(lowered) ? 'old-world' : ''].filter(Boolean) }, text);
  if (/survival gear/.test(lowered)) push('gear', { preferredTags: ['survival'], allowedTypes: ['gear', 'tool', 'consumable'] }, text);
  if (/beast companion|companion animal|beast of burden|bonded mount|augmented companion animal/.test(lowered)) push('mount', { preferredTags: ['companion', 'animal', 'mount'], allowedTypes: ['mount'] }, text);
  if (/gear items? of your choice|gear of your choice|equipment of your choice/.test(lowered)) push('gear', {}, text);

  if (/item:/.test(lowered)) push('item', {}, text);
  if (/tool[_ -]?or[_ -]?weapon/.test(lowered)) push('item', { allowedTypes: ['tool', 'weapon'], preferredTags: ['simple'] }, 'Choose a simple tool or weapon');
  if (/gear[_ -]?kit|gear kit/.test(lowered)) push('gear', { requiredTags: ['kit'] }, 'Choose a gear kit');
  if (/weapon/.test(lowered)) push('weapon', /ranged/.test(lowered) ? { allowedTypes: ['weapon'], preferredTags: ['ranged', /simple/.test(lowered) ? 'simple' : '', /small/.test(lowered) ? 'small' : '', /lance/.test(lowered) ? 'lance' : ''].filter(Boolean) } : (/melee/.test(lowered) ? { allowedTypes: ['weapon'], preferredTags: ['melee'] } : { allowedTypes: ['weapon'], preferredTags: [/simple|handmade/.test(lowered) ? 'simple' : '', /trained/.test(lowered) ? 'trained' : '', /improvised/.test(lowered) ? 'improvised' : ''].filter(Boolean) }), text);
  if (/armor|armour/.test(lowered)) push('armor', {}, text);
  if (/armor mod|armour mod/.test(lowered)) push('armorMod', {}, text);
  if (/mount module|vehicle module|saddle|harness|hardpoint/.test(lowered)) push('mountModule', {}, text);
  if (/\bmount\b|riding beast|vehicle/.test(lowered) && !/module/.test(lowered)) push(/vehicle/.test(lowered) ? 'vehicle' : 'mount', {}, text);
  if (/gem|shard|crystal/.test(lowered)) push('gem', {}, text);
  if (/trinket|keepsake/.test(lowered)) push('trinket', {}, text);
  if (/ration|water|medicine|salve|potion|tablet|drug|food|drink|consumable/.test(lowered)) push('consumable', {}, text);
  if (/material|scrap|ore|alloy|ingredient|component/.test(lowered)) push('material', {}, text);
  if (/tool/.test(lowered)) push('tool', {}, text);
  if (/container|pack|satchel|pouch|bag|box/.test(lowered)) push('container', {}, text);
  if (/action|effect|macro/.test(lowered)) push('action', {}, text);
  if (/kit/.test(lowered) && /reference|creation|starting/.test(lowered)) push('kit', {}, text);
  if (/species|society|origin|relationship/.test(lowered) && /reference/.test(lowered)) push('reference', {}, text);

  if (!choices.length && /gear|equipment|item/.test(lowered)) push('gear', {}, text);
  if (!choices.length && (/choose|choice|select|pick|random/i.test(text))) push('gear', {}, text);
  return choices.map(({ _signature, ...choice }) => choice);
}

export function makePlaceholderItem(token, gameData, forceType = null) {
  const tokenLower = token.toLowerCase();
  const featSource = gameData?.index?.featByName?.[tokenLower];
  if (featSource) {
    return {
      name: featSource.name,
      type: 'feat',
      img: 'icons/svg/book.svg',
      system: { description: featSource.description, category: 'feat', fromKit: true, notes: 'Applied from Crichtonis kit.' },
      flags: { crichtonis: { fromKit: true, sourceToken: token } }
    };
  }

  const vehicleSource = gameData?.index?.mountVehicleByName?.[tokenLower];
  if (vehicleSource) {
    const type = String(vehicleSource.itemType || vehicleSource.type || '').toLowerCase().includes('mount') ? 'mount' : 'vehicle';
    return {
      name: vehicleSource.name,
      type,
      img: 'icons/svg/wing.svg',
      system: {
        description: vehicleSource.description,
        category: type,
        speed: vehicleSource.speed,
        weight: vehicleSource.weight,
        bonuses: vehicleSource.bonuses,
        drawbacks: vehicleSource.drawbacks,
        itemHealth: Number(vehicleSource.itemHealth || 0),
        fromKit: true,
        notes: 'Applied from Crichtonis kit.'
      },
      flags: { crichtonis: { fromKit: true, sourceToken: token } }
    };
  }

  const coreSource = gameData?.index?.coreEquipmentByName?.[tokenLower];
  if (coreSource) {
    return {
      ...coreSource,
      flags: { ...(coreSource.flags ?? {}), crichtonis: { fromKit: true, sourceToken: token } },
      system: { ...(coreSource.system ?? {}), fromKit: true, notes: coreSource.system?.notes || 'Applied from Crichtonis kit.' }
    };
  }

  let type = forceType || 'gear';
  if (!forceType) {
    if (/feat/.test(tokenLower)) type = 'feat';
    else if (/mutation/.test(tokenLower)) type = 'mutation';
    else if (/augmentation|implant|cybernetic/.test(tokenLower)) type = 'augmentation';
    else if (/gem/.test(tokenLower)) type = 'gem';
    else if (/mount|horse|beast|thunderhorse|glider/.test(tokenLower)) type = 'mount';
    else if (/vehicle|buggy|boat|sled|train|mechsuit/.test(tokenLower)) type = 'vehicle';
    else if (/armor|shield/.test(tokenLower)) type = 'armor';
    else if (/weapon|sword|dagger|gun|bow|revolver|lance|staff|wand/.test(tokenLower)) type = 'weapon';
    else if (/trinket|relic/.test(tokenLower)) type = 'trinket';
  }

  const defaultImage = {
    feat: 'icons/svg/book.svg', mutation: 'icons/svg/biohazard.svg', augmentation: 'icons/svg/cowled.svg',
    gem: 'systems/crichtonis/assets/icons/status/diamond.svg', armor: 'icons/svg/shield.svg', weapon: 'icons/svg/sword.svg',
    mount: 'icons/svg/wing.svg', vehicle: 'icons/svg/anchor.svg', trinket: 'icons/svg/item-bag.svg', gear: 'icons/svg/item-bag.svg'
  }[type];

  return {
    name: titleCase(token),
    type,
    img: defaultImage,
    system: {
      description: '',
      category: type,
      fromKit: true,
      notes: 'Applied from Crichtonis kit. Review any choice-based details.'
    },
    flags: { crichtonis: { fromKit: true, sourceToken: token } }
  };
}
