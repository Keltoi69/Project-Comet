function titleCase(value) {
  return String(value ?? '').replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1));
}

export function parseStatMods(text) {
  const mods = { mind: 0, precision: 0, tact: 0, power: 0, resistance: 0 };
  if (!text) return mods;
  const input = String(text).replaceAll('Stats:', '').trim();
  const lowered = input.toLowerCase();
  if (lowered.includes('+2 to all stats')) {
    for (const key of Object.keys(mods)) mods[key] += 2;
  }
  const regex = /([+-]\d+)\s*(mind|precision|tact|power|resistance)/gi;
  for (const match of input.matchAll(regex)) mods[match[2].toLowerCase()] += Number(match[1]);
  return mods;
}

export function parseFreeStatPoints(text) {
  const input = String(text ?? '');
  const match = input.match(/([0-9]+)\s+free\s+stats?/i);
  return match ? Number(match[1]) : 0;
}

export function parseAttributeLimits(text) {
  const caps = { mind: -1, precision: -1, tact: -1, power: -1, resistance: -1 };
  const locks = { mind: -1, precision: -1, tact: -1, power: -1, resistance: -1 };
  const input = String(text ?? '');

  for (const match of input.matchAll(/\b(mind|precision|tact|power|resistance)\s+limited to(?:\s+a\s+max\s+of)?\s+(\d+)/gi)) {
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
  return String(text)
    .split(/,| and /i)
    .map(t => t.replace(/^[\s.]+|[\s.]+$/g, ''))
    .filter(Boolean);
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

export function parseChoiceObjects(token) {
  const text = String(token ?? '').trim();
  const lowered = text.toLowerCase();
  const quantity = Number(lowered.match(/^(\d+)/)?.[1] ?? 1);
  const choices = [];

  const push = (category, qty = quantity) => choices.push({ category, text, quantity: qty, source: text });

  if (/bonus feat|\ba feat\b|\bfeat\b/.test(lowered)) push('feat');
  if (/language of (?:your|their) choice|spoken language of their settlement/.test(lowered)) push('language');
  if (/mutation/.test(lowered) && /choice|sequence/.test(lowered)) push('mutation');
  if (/augmentation|implant|cybernetic/.test(lowered) && /choice/.test(lowered)) push('augmentation');
  if (/trinket|relic/.test(lowered) && /choice|minor|small/.test(lowered)) push('trinket');
  if (/gem/.test(lowered) && /choice/.test(lowered)) push('gem');
  if (/simple armor|armor of your choice/.test(lowered)) push('armor');
  if (/weapon of your choice|simple weapon|ranged weapon|trained weapon|improvised weapon of preference|simple tool or weapon/.test(lowered)) push('weapon');
  if (/gear kit|gear items? of your choice|tool of your choice|gear item/.test(lowered)) push('gear');
  if (/attribute of choice/.test(lowered)) push('attribute');
  if (/feat or level 2 mutation/.test(lowered)) push('either');

  return choices;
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
    gem: 'icons/svg/diamond.svg', armor: 'icons/svg/shield.svg', weapon: 'icons/svg/sword.svg',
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
