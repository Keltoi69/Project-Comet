import { flipCoins, requiredSuccesses } from '../dice/coin-roller.mjs';
import {
  deriveResourceChanges,
  makePlaceholderItem,
  parseAttributeLimits,
  parseChoiceObjects,
  parseFreeStatPoints,
  parseLanguageSignals,
  parseStatMods,
  tokenizeKitText
} from '../utils/kit-parser.mjs';

function limbDifficulty(limb) {
  return { torso: 2, leftArm: 3, rightArm: 3, leftLeg: 3, rightLeg: 3, head: 4, handsFeet: 4 }[limb] ?? 1;
}

function formatFlips(flips) {
  return flips.map(f => (f ? 'Heads' : 'Tails')).join(', ') || 'None';
}

function societyVariantForSelection(society) {
  return {
    'The Lost': 'The Lost',
    'The Degenerates': 'The Degenerates',
    'The Survivalists': 'The Middleway',
    'The Prime Ones': 'The Middleway',
    'The Wild Ones': 'The Middleway'
  }[society] ?? '';
}

function clone(obj) {
  return foundry.utils.deepClone(obj);
}

function getPackByName(name) {
  return game.packs.get(`crichtonis.${name}`)
    || Array.from(game.packs).find(p => p.metadata?.packageName === 'crichtonis' && p.metadata?.name === name)
    || null;
}


function normalizeChoiceText(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function buildChoiceFilter(choice) {
  const category = String(choice?.category || '').toLowerCase();
  const text = normalizeChoiceText(choice?.text || '');
  const packNames = [];
  const allowedTypes = new Set();
  const requiredTags = new Set();
  const preferredTags = new Set();
  const excludedTags = new Set(['choice']);

  const addPack = (packName, types = []) => {
    packNames.push(packName);
    for (const t of types) allowedTypes.add(t);
  };
  const require = (...tags) => tags.filter(Boolean).forEach(t => requiredTags.add(t));
  const prefer = (...tags) => tags.filter(Boolean).forEach(t => preferredTags.add(t));

  switch (category) {
    case 'feat':
      addPack('crichtonis-feats', ['feat']);
      addPack('crichtonis-core-equipment', ['feat']);
      require('feat');
      break;
    case 'mutation':
      addPack('crichtonis-core-equipment', ['mutation']);
      require('mutation');
      break;
    case 'augmentation':
      addPack('crichtonis-core-equipment', ['augmentation']);
      require('augmentation');
      break;
    case 'psypower':
    case 'psy power':
      addPack('crichtonis-psy-powers', ['psypower']);
      require('psypower');
      break;
    case 'trinket':
      addPack('crichtonis-core-equipment', ['trinket']);
      require('relic');
      break;
    case 'gem':
      addPack('crichtonis-core-equipment', ['gem']);
      require('gem');
      break;
    case 'armor':
      addPack('crichtonis-core-equipment', ['armor']);
      require('armor');
      break;
    case 'weapon':
      addPack('crichtonis-core-equipment', ['weapon']);
      require('weapon');
      break;
    case 'gear':
    case 'equipment':
      addPack('crichtonis-core-equipment', ['gear', 'weapon', 'armor', 'trinket', 'gem', 'augmentation', 'mutation', 'mount', 'vehicle']);
      break;
    case 'mount':
      addPack('crichtonis-mounts-vehicles', ['mount']);
      addPack('crichtonis-core-equipment', ['mount']);
      require('mount');
      break;
    case 'vehicle':
      addPack('crichtonis-mounts-vehicles', ['vehicle']);
      addPack('crichtonis-core-equipment', ['vehicle']);
      require('vehicle');
      break;
    case 'either':
      addPack('crichtonis-feats', ['feat']);
      addPack('crichtonis-core-equipment', ['mutation', 'feat']);
      break;
    default:
      return null;
  }

  if (/simple ranged weapon/.test(text)) require('weapon', 'ranged', 'simple');
  else if (/small ranged weapon/.test(text)) require('weapon', 'ranged', 'small');
  else if (/ranged weapon/.test(text)) require('weapon', 'ranged');
  else if (/simple weapon/.test(text)) require('weapon', 'simple');
  else if (/trained weapon/.test(text)) require('weapon', 'trained');
  else if (/improvised weapon/.test(text)) require('weapon', 'improvised');
  else if (/weapon of your choice/.test(text) || /simple tool or weapon/.test(text)) prefer('weapon');

  if (/simple armor/.test(text)) require('armor', 'simple');
  else if (/light armor/.test(text)) require('armor', 'light');
  else if (/armor of your choice/.test(text)) require('armor');

  if (/minor arcane relic/.test(text)) require('relic', 'minor', 'arcane');
  else if (/minor magical relic/.test(text)) require('relic', 'minor', 'magic');
  else if (/minor relic/.test(text) || /minor trinket/.test(text) || /small magical trinket/.test(text)) require('relic', 'minor');
  else if (/tech relic/.test(text) || /tech trinket/.test(text)) require('relic', 'tech');
  else if (/arcane relic/.test(text)) require('relic', 'arcane');
  else if (/relic|trinket/.test(text)) require('relic');

  if (/gear kit/.test(text) || /any one gear kit/.test(text)) require('gear', 'kit');
  if (/gear item/.test(text)) require('gear');
  if (/tool of your choice/.test(text) || /tools of your choice/.test(text)) require('gear', 'kit');
  if (/specialized tech relic or gear/.test(text)) { prefer('tech'); }
  if (/medical relic/.test(text)) require('gear', 'medical');

  if (/beast companion/.test(text) || /companion animal/.test(text) || /bonded mount/.test(text)) require('mount', 'companion');
  if (/thunderhorse/.test(text)) require('mount'); prefer('tech');
  if (/glider/.test(text) || /aether/.test(text)) prefer('airborne');

  if (/level 2 mutation/.test(text)) prefer('mutation');

  return { category, text, packNames: [...new Set(packNames)], allowedTypes, requiredTags, preferredTags, excludedTags };
}

function scoreChoiceMatch(doc, filter) {
  const tags = new Set((doc.system?.choiceTags ?? []).map(t => String(t).toLowerCase()));
  const type = String(doc.type || '').toLowerCase();
  const name = normalizeChoiceText(doc.name);
  if (filter.allowedTypes.size && !filter.allowedTypes.has(type)) return -1;
  for (const tag of filter.excludedTags) {
    if (tags.has(tag)) return -1;
  }
  for (const tag of filter.requiredTags) {
    if (!tags.has(tag)) return -1;
  }
  let score = 0;
  if (type === filter.category || tags.has(filter.category)) score += 12;
  score += filter.requiredTags.size * 5;
  for (const tag of filter.preferredTags) if (tags.has(tag)) score += 3;
  for (const word of filter.text.split(' ')) {
    if (word.length > 3 && name.includes(word)) score += 1;
  }
  if (doc.system?.quality === 'reference') score -= 1;
  return score;
}

async function getCompendiumOptionsForChoice(choice) {
  const filter = buildChoiceFilter(choice);
  if (!filter) return [];
  const options = [];
  const seen = new Set();

  for (const packName of filter.packNames) {
    const pack = getPackByName(packName);
    if (!pack) continue;
    const documents = await pack.getDocuments();
    for (const doc of documents) {
      const score = scoreChoiceMatch(doc, filter);
      if (score < 0) continue;
      const key = `${String(doc.type || '').toLowerCase()}:${String(doc.name || '').toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      options.push({
        uuid: doc.uuid,
        id: doc.id,
        pack: pack.collection,
        name: doc.name,
        type: doc.type,
        img: doc.img || '',
        label: `${doc.name} (${doc.type})`,
        score
      });
    }
  }

  options.sort((a, b) => (b.score - a.score) || a.label.localeCompare(b.label));
  return options;
}

async function createEmbeddedItemFromUuid(actor, uuid) {
  const source = await fromUuid(uuid);
  if (!source) throw new Error(`Unable to resolve compendium UUID: ${uuid}`);
  const data = source.toObject ? source.toObject() : source;
  delete data._id;
  data.flags = { ...(data.flags ?? {}), crichtonis: { ...(data.flags?.crichtonis ?? {}), fromKit: true, resolvedChoice: true } };
  data.system = { ...(data.system ?? {}), fromKit: true, notes: data.system?.notes || 'Applied from Crichtonis compendium choice.' };
  const [created] = await actor.createEmbeddedDocuments('Item', [data]);
  return created;
}

function updateChoiceListAfterResolution(choices, choiceIndex) {
  const nextChoices = foundry.utils.deepClone(choices);
  const current = nextChoices[choiceIndex];
  const remaining = Math.max(0, Number(current?.quantity || 1) - 1);
  if (remaining <= 0) nextChoices.splice(choiceIndex, 1);
  else nextChoices[choiceIndex].quantity = remaining;
  return nextChoices;
}


function emptyMods() {
  return { mind: 0, precision: 0, tact: 0, power: 0, resistance: 0 };
}

function emptyLimits() {
  return { mind: -1, precision: -1, tact: -1, power: -1, resistance: -1 };
}


function itemMatchesConsumableKind(item, kind) {
  if (!item) return false;
  const lowerKind = String(kind || '').toLowerCase();
  const values = [
    item.name,
    item.type,
    item.system?.category,
    item.system?.subtype,
    item.system?.selectionGroup,
    item.system?.itemClass,
    ...(item.system?.choiceTags ?? [])
  ].filter(Boolean).map(v => String(v).toLowerCase());
  if (values.includes(lowerKind)) return true;
  if (lowerKind === 'ration') return values.some(v => v.includes('ration') || v.includes('food') || v.includes('meal'));
  if (lowerKind === 'water') return values.some(v => v.includes('water') || v.includes('canteen') || v.includes('waterskin') || v.includes('drink'));
  return false;
}

function itemWeightTotal(item) {
  const qty = Number(item?.system?.quantity || 1);
  const each = Number.parseFloat(String(item?.system?.weight || '').replace(/[^0-9.-]+/g, '')) || 0;
  return qty * each;
}

function inferAmmoKindFromWeaponName(name) {
  const n = String(name || '').toLowerCase();
  if (n.includes('bow')) return 'arrows';
  if (n.includes('crossbow') || n.includes('bolt')) return 'bolts';
  if (n.includes('shotgun') || n.includes('shell')) return 'shells';
  if (n.includes('revolver')) return 'revolver rounds';
  if (n.includes('pistol') || n.includes('handgun')) return 'pistol rounds';
  if (n.includes('rifle')) return 'rifle rounds';
  if (n.includes('energy') || n.includes('laser') || n.includes('cell')) return 'energy cells';
  return '';
}

export class CrichtonisActor extends Actor {
  prepareDerivedData() {
    super.prepareDerivedData();
    const rationTotal = this.getConsumableItems('ration').reduce((n, i) => n + Number(i.system?.quantity || 0), 0);
    const waterTotal = this.getConsumableItems('water').reduce((n, i) => n + Number(i.system?.quantity || 0), 0);
    if (this.system?.resources) {
      this.system.resources.rations = rationTotal;
      this.system.resources.water = waterTotal;
    }
  }

  getConsumableItems(kind = '') {
    return this.items.filter(item => Number(item.system?.quantity || 0) > 0 && item.system?.consumable && itemMatchesConsumableKind(item, kind));
  }

  getTrackedInventoryWeight() {
    return this.items.reduce((n, item) => n + itemWeightTotal(item), 0);
  }

  async syncConsumableResources() {
    const rationTotal = this.getConsumableItems('ration').reduce((n, i) => n + Number(i.system?.quantity || 0), 0);
    const waterTotal = this.getConsumableItems('water').reduce((n, i) => n + Number(i.system?.quantity || 0), 0);
    return this.update({ 'system.resources.rations': rationTotal, 'system.resources.water': waterTotal });
  }

  getBuildWarnings({ species = this.system.species, society = this.system.society, occupation = this.system.occupation } = {}) {
    const warnings = [];
    const validation = game.crichtonis?.data?.reference?.validation ?? {};
    const speciesSocieties = validation.speciesSocieties ?? {};
    const occupationVariants = validation.occupationVariants ?? {};

    const allowedSocieties = speciesSocieties[species] ?? [];
    if (species && society && allowedSocieties.length && !allowedSocieties.includes(society)) {
      warnings.push(`${species} is usually associated with ${allowedSocieties.join(', ')} rather than ${society}.`);
    }

    const occupationVariant = occupationVariants[occupation] ?? '';
    const suggestedVariant = societyVariantForSelection(society);
    if (occupation && occupationVariant && suggestedVariant && occupationVariant !== 'The Middleway' && occupationVariant !== suggestedVariant) {
      warnings.push(`${occupation} is currently the ${occupationVariant} version, while ${society} most closely aligns to ${suggestedVariant}.`);
    }

    if (Number(this.system.creation?.freeStatPoints || 0) > 0) warnings.push(`This build still has ${this.system.creation.freeStatPoints} unspent free stat point(s).`);
    if ((this.system.creation?.pendingChoices ?? []).length) warnings.push('This build still has unresolved kit choices.');

    const limits = this.system.creation?.attributeCaps ?? {};
    const locks = this.system.creation?.attributeLocks ?? {};
    for (const key of ['mind', 'precision', 'tact', 'power', 'resistance']) {
      const value = Number(this.system.attributes?.[key] || 0);
      if (Number(locks[key] ?? -1) >= 0 && value !== Number(locks[key])) warnings.push(`${key} should currently be locked at ${locks[key]}.`);
      if (Number(limits[key] ?? -1) >= 0 && value > Number(limits[key])) warnings.push(`${key} currently exceeds its cap of ${limits[key]}.`);
    }

    return Array.from(new Set(warnings));
  }

  initializeSkillList() {
    const skillRows = game.crichtonis?.data?.reference?.skillsTable ?? [];
    if (this.system.skills?.length) return this.system.skills;
    return skillRows.slice(1).map(row => ({ name: row[0], attribute: 'mind', rank: 0 }));
  }

  clampAttribute(key, value) {
    const lock = Number(this.system.creation?.attributeLocks?.[key] ?? -1);
    if (lock >= 0) return lock;
    const cap = Number(this.system.creation?.attributeCaps?.[key] ?? -1);
    if (cap >= 0) return Math.min(value, cap);
    return value;
  }

  flipCheck(attributeKey, difficulty = 2, skillRank = 0) {
    const attr = Number(foundry.utils.getProperty(this.system, `attributes.${attributeKey}`) ?? 0);
    const target = requiredSuccesses(difficulty);
    if (attr > difficulty) {
      return { automatic: true, attribute: attr, difficulty, target, successes: Math.max(target, attr), skillRank, flips: [], pass: true };
    }
    const result = flipCoins(attr);
    const totalSuccesses = result.successes + Number(skillRank || 0);
    return { automatic: false, attribute: attr, difficulty, target, successes: totalSuccesses, skillRank, flips: result.flips, pass: totalSuccesses >= target };
  }

  async rollAttribute(attributeKey, { difficulty = 2, skillRank = 0, label = null } = {}) {
    const roll = this.flipCheck(attributeKey, difficulty, skillRank);
    const title = label ?? game.i18n.localize(`CRIC.Attribute.${attributeKey}`);
    const content = `
      <div class="cric-chat-card">
        <h3>${title}</h3>
        <p>Difficulty: <strong>${difficulty}</strong> | Needed: <strong>${roll.target}</strong></p>
        <p>Coins flipped: <strong>${roll.attribute}</strong></p>
        <p>Flips: ${formatFlips(roll.flips)}</p>
        <p>Skill auto-successes: <strong>${skillRank}</strong></p>
        <p>Total successes: <strong>${roll.successes}</strong></p>
        <p><strong>${roll.pass ? 'Success' : 'Failure'}</strong>${roll.automatic ? ' (automatic)' : ''}</p>
      </div>`;
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });
  }

  async rollSkill(skillIndex, difficulty = 2) {
    const skill = this.system.skills?.[skillIndex];
    if (!skill) return ui.notifications.warn('That Crichtonis skill entry could not be found.');
    return this.rollAttribute(skill.attribute, { difficulty, skillRank: skill.rank, label: `${skill.name} (${game.i18n.localize(`CRIC.Attribute.${skill.attribute}`)})` });
  }

  async initializeNewCharacter() {
    const update = {
      'system.resources.corruption': 0,
      'system.resources.tc': 0,
      'system.resources.rations': 0,
      'system.resources.water': 0,
      'system.languages': [],
      'system.creation.finalized': false,
      'system.creation.freeStatPoints': 0,
      'system.creation.pendingChoices': [],
      'system.creation.attributeCaps': emptyLimits(),
      'system.creation.attributeLocks': emptyLimits(),
      'system.skills': this.initializeSkillList()
    };
    for (const key of ['mind', 'precision', 'tact', 'power', 'resistance']) update[`system.attributes.${key}`] = 3;
    await this.update(update);
    ui.notifications.info(`${this.name}: core Crichtonis skill list and baseline attributes initialized.`);
  }

  async applyCreationSelections({ species, society, background, occupation, reset = true } = {}) {
    const sources = game.crichtonis?.data?.origins;
    if (!sources) return ui.notifications.error('Crichtonis creation data has not loaded yet.');

    const chosen = [
      sources.species.find(o => o.name === species),
      sources.societies.find(o => o.name === society),
      sources.backgrounds.find(o => o.name === background),
      sources.occupations.find(o => o.name === occupation)
    ].filter(Boolean);

    const update = {
      'system.species': species || '',
      'system.society': society || '',
      'system.background': background || '',
      'system.occupation': occupation || ''
    };

    if (reset) {
      for (const key of ['mind', 'precision', 'tact', 'power', 'resistance']) update[`system.attributes.${key}`] = 3;
      update['system.resources.tc'] = 0;
      update['system.resources.rations'] = 0;
      update['system.resources.water'] = 0;
      update['system.languages'] = [];
      update['system.creation.finalized'] = false;
      update['system.creation.freeStatPoints'] = 0;
      update['system.creation.pendingChoices'] = [];
      update['system.creation.attributeCaps'] = emptyLimits();
      update['system.creation.attributeLocks'] = emptyLimits();
      update['system.skills'] = this.initializeSkillList();
      await this.clearKitItems();
    }

    const statMods = emptyMods();
    const attributeCaps = clone(this.system.creation?.attributeCaps ?? emptyLimits());
    const attributeLocks = clone(this.system.creation?.attributeLocks ?? emptyLimits());
    let freeStatPoints = Number(this.system.creation?.freeStatPoints || 0);
    let tc = Number(this.system.resources.tc || 0);
    let rations = Number(this.system.resources.rations || 0);
    let water = Number(this.system.resources.water || 0);
    const itemsToCreate = [];
    const pendingChoices = clone(this.system.creation?.pendingChoices ?? []);
    const languages = new Set(this.system.languages ?? []);

    for (const origin of chosen) {
      const allText = [origin.kit || origin.kitText, origin.stats || origin.statsText, origin.limitations, origin.description].filter(Boolean).join(' ');
      const mods = parseStatMods(origin.stats || origin.statsText || '');
      for (const [key, value] of Object.entries(mods)) statMods[key] += Number(value || 0);
      freeStatPoints += parseFreeStatPoints(origin.stats || origin.statsText || '');
      const limits = parseAttributeLimits(allText);
      for (const key of Object.keys(attributeCaps)) {
        if (Number(limits.caps[key] ?? -1) >= 0) attributeCaps[key] = limits.caps[key];
        if (Number(limits.locks[key] ?? -1) >= 0) attributeLocks[key] = limits.locks[key];
      }

      const langSignals = parseLanguageSignals(allText, game.crichtonis.data);
      for (const lang of langSignals.found) languages.add(lang);
      pendingChoices.push(...langSignals.pending);

      for (const token of tokenizeKitText(origin.kit || origin.kitText || '')) {
        const resourceChanges = deriveResourceChanges(token, game.crichtonis.data.parsers);
        tc += resourceChanges.tc;
        rations += resourceChanges.rations;
        water += resourceChanges.water;
        const tokenChoices = parseChoiceObjects(token);
        if (tokenChoices.length) {
          pendingChoices.push(...tokenChoices.map(c => ({ ...c, source: origin.name })));
          continue;
        }
        itemsToCreate.push(makePlaceholderItem(token, game.crichtonis.data));
      }
    }

    for (const [key, value] of Object.entries(statMods)) {
      let next = 3 + Number(value || 0);
      if (Number(attributeLocks[key] ?? -1) >= 0) next = Number(attributeLocks[key]);
      if (Number(attributeCaps[key] ?? -1) >= 0) next = Math.min(next, Number(attributeCaps[key]));
      update[`system.attributes.${key}`] = next;
    }

    update['system.resources.tc'] = tc;
    update['system.resources.rations'] = rations;
    update['system.resources.water'] = water;
    update['system.languages'] = Array.from(languages).sort();
    update['system.creation.freeStatPoints'] = freeStatPoints;
    update['system.creation.pendingChoices'] = pendingChoices;
    update['system.creation.attributeCaps'] = attributeCaps;
    update['system.creation.attributeLocks'] = attributeLocks;

    await this.update(update);

    const existingKeys = new Set(this.items.map(i => `${i.type}:${i.name}`));
    const uniqueItems = itemsToCreate.filter(i => !existingKeys.has(`${i.type}:${i.name}`));
    if (uniqueItems.length) await this.createEmbeddedDocuments('Item', uniqueItems);

    const warnings = this.getBuildWarnings({ species, society, occupation });
    if (warnings.length) ui.notifications.warn(warnings.join(' | '));
    else ui.notifications.info(`${this.name}: Crichtonis creation packages applied.`);
  }

  async spendFreeStat(attributeKey, delta = 1) {
    const points = Number(this.system.creation?.freeStatPoints || 0);
    if (delta > 0 && points <= 0) return ui.notifications.warn('No free stat points remain.');
    const current = Number(this.system.attributes?.[attributeKey] || 0);
    const lock = Number(this.system.creation?.attributeLocks?.[attributeKey] ?? -1);
    if (lock >= 0) return ui.notifications.warn(`${attributeKey} is locked at ${lock}.`);
    const cap = Number(this.system.creation?.attributeCaps?.[attributeKey] ?? -1);
    let next = current + delta;
    if (cap >= 0) next = Math.min(next, cap);
    if (next === current) return ui.notifications.warn(`${attributeKey} cannot be increased further.`);
    await this.update({ [`system.attributes.${attributeKey}`]: next, 'system.creation.freeStatPoints': Math.max(0, points - delta) });
  }

  async resolvePendingChoice(choiceIndex) {
    const choices = clone(this.system.creation?.pendingChoices ?? []);
    const choice = choices[choiceIndex];
    if (!choice) return;

    const quantity = Math.max(1, Number(choice.quantity || 1));
    const options = await getCompendiumOptionsForChoice(choice);
    const defaults = {
      feat: 'feat', language: 'language', mutation: 'mutation', augmentation: 'augmentation', trinket: 'trinket',
      gem: 'gem', armor: 'armor', weapon: 'weapon', gear: 'gear', either: 'feat', attribute: 'attribute',
      mount: 'mount', vehicle: 'vehicle', psypower: 'psypower'
    };

    const selectedType = defaults[String(choice.category || '').toLowerCase()] || 'gear';
    const optionMarkup = options.length
      ? options.map(o => `<option value="${o.uuid}" data-item-type="${o.type}">${o.label}</option>`).join('')
      : '<option value="">No matching compendium entries found</option>';

    const content = `
      <form class="cric-dialog">
        <p><strong>${choice.text}</strong></p>
        <p>Remaining selections to resolve from this choice: <strong>${quantity}</strong></p>
        <div class="form-group"><label>Resolution type</label>
          <select name="type">
            ${['feat','language','mutation','augmentation','psypower','trinket','gem','armor','weapon','gear','mount','vehicle','mark'].map(t => `<option value="${t}" ${selectedType === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Choose from Crichtonis compendiums</label>
          <select name="compendiumUuid">${optionMarkup}</select>
        </div>
        <div class="form-group"><label>Manual value (languages / unmatched fallback only)</label><input type="text" name="name" value="" /></div>
      </form>`;

    const result = await foundry.applications.api.DialogV2.input({
      window: { title: 'Resolve Crichtonis Choice' },
      content,
      ok: { label: 'Resolve' },
      rejectClose: false,
      render: (event, html) => {
        const root = html?.querySelector ? html : (html?.[0] ?? null);
        if (!root) return;
        const typeSelect = root.querySelector('[name="type"]');
        const compendiumSelect = root.querySelector('[name="compendiumUuid"]');
        const manualInput = root.querySelector('[name="name"]');
        const refreshVisibility = () => {
          const t = String(typeSelect?.value || '').trim();
          const useCompendium = !['language', 'mark', 'attribute'].includes(t);
          const compendiumGroup = compendiumSelect?.closest('.form-group');
          const manualGroup = manualInput?.closest('.form-group');
          if (compendiumGroup) compendiumGroup.style.display = useCompendium ? '' : 'none';
          if (manualGroup) manualGroup.style.display = (!useCompendium || t === 'language') ? '' : 'none';
        };
        typeSelect?.addEventListener('change', refreshVisibility);
        refreshVisibility();
      }
    });

    if (!result) return;
    const type = String(result.type || '').trim();
    const uuid = String(result.compendiumUuid || '').trim();
    const name = String(result.name || '').trim();

    if (type === 'language') {
      const languages = new Set(this.system.languages ?? []);
      if (name) languages.add(name);
      await this.update({ 'system.languages': Array.from(languages).sort(), 'system.creation.pendingChoices': updateChoiceListAfterResolution(choices, choiceIndex) });
    } else if (type === 'mark') {
      await this.update({ 'system.creation.pendingChoices': updateChoiceListAfterResolution(choices, choiceIndex) });
    } else if (type === 'attribute') {
      ui.notifications.info('Use the +1 buttons beside an attribute to spend free stat points.');
      return;
    } else if (uuid) {
      await createEmbeddedItemFromUuid(this, uuid);
      await this.update({ 'system.creation.pendingChoices': updateChoiceListAfterResolution(choices, choiceIndex) });
    } else {
      const itemName = name || choice.text;
      const item = makePlaceholderItem(itemName, game.crichtonis.data, type);
      await this.createEmbeddedDocuments('Item', [{ ...item, flags: { crichtonis: { ...(item.flags?.crichtonis ?? {}), fromKit: true, resolvedChoice: true } } }]);
      await this.update({ 'system.creation.pendingChoices': updateChoiceListAfterResolution(choices, choiceIndex) });
    }
    ui.notifications.info(`${this.name}: resolved choice ${choice.text}.`);
  }


  async clearKitItems() {
    const ids = this.items.filter(i => i.flags?.crichtonis?.fromKit).map(i => i.id);
    if (ids.length) await this.deleteEmbeddedDocuments('Item', ids);
  }

  async finalizeCreation() {
    await this.update({ 'system.creation.finalized': true });
    ui.notifications.info(`${this.name}: creation finalized.`);
  }

  async reopenCreation() {
    await this.update({ 'system.creation.finalized': false });
    ui.notifications.info(`${this.name}: creation reopened.`);
  }

  async _ensureCondition(name) {
    const existing = this.items.find(i => i.type === 'condition' && i.name === name);
    if (existing) return existing;
    const source = game.crichtonis?.data?.index?.conditionByName?.[String(name).toLowerCase()];
    if (source) {
      const [created] = await this.createEmbeddedDocuments('Item', [{ name: source.name, type: 'condition', system: { description: source.description, category: 'condition', curable: source.curable, notes: 'Added by automation.' }, flags: { crichtonis: { autoCondition: true } } }]);
      return created;
    }
    const [created] = await this.createEmbeddedDocuments('Item', [{ name, type: 'condition', system: { category: 'condition', description: '', curable: '', notes: 'Added by automation.' } }]);
    return created;
  }

  async consumeRation() {
    const rationItem = this.getConsumableItems('ration').sort((a, b) => String(a.name).localeCompare(String(b.name)))[0];
    if (!rationItem) return ui.notifications.warn(`${this.name} has no rations remaining.`);
    const qty = Math.max(0, Number(rationItem.system?.quantity || 0) - 1);
    await rationItem.update({ 'system.quantity': qty });
    await this.update({ 'system.survival.daysWithoutFood': 0 });
    await this.syncConsumableResources();
    ui.notifications.info(`${this.name} consumes a ration.`);
  }

  async consumeWater() {
    const waterItem = this.getConsumableItems('water').sort((a, b) => String(a.name).localeCompare(String(b.name)))[0];
    if (!waterItem) return ui.notifications.warn(`${this.name} has no water remaining.`);
    const qty = Math.max(0, Number(waterItem.system?.quantity || 0) - 1);
    await waterItem.update({ 'system.quantity': qty });
    await this.update({ 'system.survival.daysWithoutWater': 0 });
    await this.syncConsumableResources();
    ui.notifications.info(`${this.name} drinks enough water for the day.`);
  }

  async advanceDay() {
    const updates = {};
    let foodDays = Number(this.system.survival.daysWithoutFood || 0);
    let waterDays = Number(this.system.survival.daysWithoutWater || 0);

    if (Number(this.system.resources.rations || 0) <= 0) {
      foodDays += 1;
      updates['system.survival.daysWithoutFood'] = foodDays;
      await this._ensureCondition('Starvation');
      await this.applyDamageToLimb('torso', Math.max(1, foodDays - 1));
    }
    if (Number(this.system.resources.water || 0) <= 0) {
      waterDays += 1;
      updates['system.survival.daysWithoutWater'] = waterDays;
      await this._ensureCondition('Dehydration');
      await this.applyDamageToLimb('torso', Math.max(1, waterDays));
    }
    if (!Object.keys(updates).length) {
      updates['system.survival.daysWithoutFood'] = 0;
      updates['system.survival.daysWithoutWater'] = 0;
    }
    await this.update(updates);
    ui.notifications.info(`${this.name}: survival clocks advanced by one day.`);
  }

  async clearTemporaryCombatState() {
    await this.update({ 'system.combat.cover': 0, 'system.combat.skipNextTurn': false });
    ui.notifications.info(`${this.name}: dodge and cover state cleared.`);
  }

  async setTravelAsset(itemId) {
    const item = this.items.get(itemId);
    if (!item || !['mount', 'vehicle'].includes(item.type)) return;
    await this.update({ 'system.travel.activeMountVehicleId': item.id, 'system.travel.activeMountVehicleName': item.name });
    ui.notifications.info(`${this.name} is now using ${item.name}.`);
  }

  async rollTravelAction(itemId, mode = 'maneuver') {
    const item = this.items.get(itemId ?? this.system.travel.activeMountVehicleId);
    if (!item) return ui.notifications.warn('No active mount or vehicle is set.');

    let attribute = 'precision';
    let skillName = 'Driving';
    let difficulty = mode === 'hard' ? 4 : 2;
    if (item.type === 'mount') {
      attribute = 'mind';
      skillName = 'Animal Husbandry';
    }
    const skill = (this.system.skills ?? []).find(s => s.name?.toLowerCase() === skillName.toLowerCase() || s.name?.toLowerCase() === skillName.replace(' ', '').toLowerCase());
    const rank = Number(skill?.rank || 0);
    return this.rollAttribute(attribute, { difficulty, skillRank: rank, label: `${mode === 'hard' ? 'Hard' : 'Travel'} ${item.type === 'mount' ? 'mount' : 'vehicle'} action: ${item.name}` });
  }

  async rollCraftCheck() {
    const skill = (this.system.skills ?? []).find(s => ['machinist', 'archaeology'].includes(String(s.name).toLowerCase()));
    return this.rollAttribute('mind', { difficulty: 3, skillRank: Number(skill?.rank || 0), label: 'Crafting and Gear Work' });
  }

  async openAttackDialog(itemId) {
    const item = this.items.get(itemId);
    if (!item) return ui.notifications.warn('That Crichtonis weapon could not be found.');
    const target = Array.from(game.user.targets).at(0)?.actor ?? null;
    const content = `
      <form class="cric-dialog">
        <div class="form-group"><label>Called shot?</label><input type="checkbox" name="calledShot" /></div>
        <div class="form-group"><label>Target limb</label>
          <select name="limb">
            <option value="torso">Torso</option><option value="head">Head</option><option value="leftArm">Left Arm</option><option value="rightArm">Right Arm</option><option value="leftLeg">Left Leg</option><option value="rightLeg">Right Leg</option><option value="handsFeet">Hands / Feet</option>
          </select>
        </div>
        <div class="form-group"><label>Defense</label>
          <select name="defense"><option value="none">None</option><option value="dodge">Dodge</option><option value="block">Block / Cover</option><option value="mitigation">Mitigation</option></select>
        </div>
        <p>${target ? `Target: <strong>${target.name}</strong>` : 'No target selected. This will only post the attack result to chat.'}</p>
      </form>`;

    const result = await foundry.applications.api.DialogV2.input({
      window: { title: `${item.name} attack` },
      content,
      ok: { label: 'Resolve' },
      rejectClose: false
    });
    if (!result) return;
    await this.rollWeapon(itemId, {
      calledShot: !!result.calledShot,
      limb: String(result.limb || 'torso'),
      defense: String(result.defense || 'none'),
      targetActor: target
    });
  }

  async applyDamageToLimb(limbKey, damage) {
    const limb = foundry.utils.getProperty(this.system, `limbs.${limbKey}`);
    if (!limb) return;
    const newHp = Math.max(0, Number(limb.hp || 0) - Number(damage || 0));
    const wounded = newHp <= Math.floor(Number(limb.max || 0) / 2);
    await this.update({ [`system.limbs.${limbKey}.hp`]: newHp, [`system.limbs.${limbKey}.wounded`]: wounded });
  }

  async rollWeapon(itemId, { calledShot = false, limb = 'torso', defense = 'none', targetActor = null } = {}) {
    const item = this.items.get(itemId);
    if (!item) return ui.notifications.warn('That Crichtonis weapon could not be found.');

    const ammoUse = await this.consumeAmmoForWeapon(item);
    if (!ammoUse.ok) return ui.notifications.warn(ammoUse.message);

    const activeRide = this.system.travel.activeMountVehicleId ? this.items.get(this.system.travel.activeMountVehicleId) : null;
    const mountedBonus = activeRide ? 1 : 0;
    const attackRoll = this.flipCheck('precision', calledShot ? limbDifficulty(limb) : 1, mountedBonus);
    const hit = attackRoll.pass;
    const extra = Math.max(0, attackRoll.successes - attackRoll.target);
    let damage = hit ? Number(item.system.damage ?? 0) + extra : 0;
    if (calledShot && hit) damage *= 2;

    let defenseSummary = 'No defense declared.';
    let finalDamage = damage;
    if (targetActor && hit) {
      if (defense === 'dodge') {
        const dodgeRoll = targetActor.flipCheck('precision', attackRoll.successes, 0);
        if (dodgeRoll.successes >= attackRoll.successes) {
          finalDamage = 0;
          defenseSummary = `${targetActor.name} dodged clear and sacrifices their next turn.`;
          await targetActor.update({ 'system.combat.skipNextTurn': true, 'system.combat.cover': 1 });
        } else defenseSummary = `${targetActor.name} failed to dodge the attack.`;
      } else if (defense === 'mitigation') {
        const mitigationRoll = targetActor.flipCheck('resistance', 1, 0);
        finalDamage = Math.max(0, damage - mitigationRoll.successes);
        defenseSummary = `${targetActor.name} mitigated ${mitigationRoll.successes} damage with Resistance.`;
      } else if (defense === 'block') {
        const blocker = targetActor.items.filter(i => i.type === 'armor' && (i.system.equipped ?? true)).sort((a, b) => Number(b.system.itemHealth || 0) - Number(a.system.itemHealth || 0))[0];
        let blocked = 0;
        if (blocker) {
          blocked = Math.min(Number(blocker.system.itemHealth || 0), damage);
          await blocker.update({ 'system.itemHealth': Math.max(0, Number(blocker.system.itemHealth || 0) - blocked) });
        }
        const mitigationRoll = targetActor.flipCheck('resistance', 1, 0);
        finalDamage = Math.max(0, damage - blocked - mitigationRoll.successes - Number(targetActor.system.combat.cover || 0));
        defenseSummary = blocker
          ? `${targetActor.name} blocked ${blocked} with ${blocker.name}, reduced more with cover ${targetActor.system.combat.cover || 0}, and mitigated ${mitigationRoll.successes}.`
          : `${targetActor.name} attempted to block, but had no equipped armor. Cover and mitigation still reduced the damage.`;
      }

      if (finalDamage > 0) await targetActor.applyDamageToLimb(limb, finalDamage);
    }

    const content = `
      <div class="cric-chat-card">
        <h3>${item.name}</h3>
        <p>Called shot: <strong>${calledShot ? limb : 'No'}</strong></p>
        <p>Precision flips: ${formatFlips(attackRoll.flips)}</p>
        <p>Attack successes: <strong>${attackRoll.successes}</strong> vs needed <strong>${attackRoll.target}</strong></p>
        <p>Mounted/vehicle bonus: <strong>${mountedBonus}</strong></p>
        ${ammoUse?.ammo ? `<p>Ammunition: <strong>${ammoUse.ammo.name}</strong> | Remaining: <strong>${ammoUse.ammo.system.quantity - (ammoUse.spent || 0)}</strong></p>` : (item.system.consumesAmmo ? `<p>${ammoUse.message}</p>` : '')}
        <p><strong>${hit ? 'Hit' : 'Miss'}</strong></p>
        ${hit ? `<p>Base damage: <strong>${item.system.damage ?? 0}</strong> ${item.system.damageType || 'damage'} | Final damage: <strong>${finalDamage}</strong></p>` : ''}
        <p>${defenseSummary}</p>
        ${targetActor && finalDamage > 0 ? `<p>${targetActor.name} takes ${finalDamage} to the ${limb}.</p>` : ''}
      </div>`;
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });
  }


  getAmmoItems() {
    return this.items.filter(i => i.type === 'ammo');
  }

  getLinkedAmmoForWeapon(weapon) {
    if (!weapon || weapon.type !== 'weapon') return null;
    const linkedId = String(weapon.system.linkedAmmoItemId || '').trim();
    if (linkedId) return this.items.get(linkedId) || null;
    const ammoKind = String(weapon.system.ammoKind || inferAmmoKindFromWeaponName(weapon.name) || '').trim().toLowerCase();
    if (!ammoKind) return null;
    return this.getAmmoItems().find(i => String(i.system.ammoKind || '').trim().toLowerCase() === ammoKind) || null;
  }

  async consumeAmmoForWeapon(weapon) {
    if (!weapon?.system?.consumesAmmo) return { ok: true, message: 'No ammunition required.' };
    const ammo = this.getLinkedAmmoForWeapon(weapon);
    const shots = Math.max(1, Number(weapon.system.shotsPerUse || 1));
    const ammoLabel = weapon.system.ammoItemName || weapon.system.ammoKind || 'ammunition';
    if (!ammo) return { ok: false, message: `${weapon.name} is not linked to a usable ${ammoLabel} item.` };
    const qty = Number(ammo.system.quantity || 0);
    if (qty < shots) return { ok: false, message: `${this.name} does not have enough ${ammo.name}.` };
    const spent = Number(ammo.system.spent || 0);
    const recoverable = weapon.system.recoverableAmmo ?? ammo.system.recoverable ?? true;
    await ammo.update({ 'system.quantity': qty - shots, 'system.spent': recoverable ? spent + shots : spent, 'system.consumable': true, 'system.category': ammo.system.category || 'consumable' });
    return { ok: true, ammo, spent: shots, message: `${shots} ${ammo.name} consumed.` };
  }

  async recoverAmmo(ammoItemId = '') {
    const ammoItems = ammoItemId ? [this.items.get(ammoItemId)].filter(Boolean) : this.getAmmoItems();
    let total = 0;
    for (const ammo of ammoItems) {
      const spent = Number(ammo.system.spent || 0);
      if (spent <= 0) continue;
      const qty = Number(ammo.system.quantity || 0);
      await ammo.update({ 'system.quantity': qty + spent, 'system.spent': 0 });
      total += spent;
    }
    if (!total) return ui.notifications.info(`${this.name}: no spent ammunition to recover.`);
    ui.notifications.info(`${this.name}: recovered ${total} spent ammunition.`);
  }

  getTrackedStatuses() {
    const effects = Array.from(CONFIG.statusEffects ?? []);
    const allowed = new Set(effects.map((entry) => entry.id));
    const active = [];
    for (const effect of this.effects) {
      for (const statusId of Array.from(effect.statuses || [])) {
        if (!allowed.has(statusId)) continue;
        const config = (CONFIG.statusEffects ?? []).find((entry) => entry?.id === statusId || entry?._id === statusId);
        if (config) active.push({ id: config.id, name: config.name, img: config.img, effectId: effect.id });
      }
    }
    return active.sort((a, b) => a.name.localeCompare(b.name));
  }

  async setTrackedStatus(statusId, enabled = true) {
    const config = (CONFIG.statusEffects ?? []).find((entry) => entry?.id === statusId || entry?._id === statusId);
    if (!config) return ui.notifications.warn('That Crichtonis status effect is not available.');
    const matching = this.effects.filter((effect) => Array.from(effect.statuses || []).includes(statusId));
    if (enabled) {
      if (matching.length) return matching[0];
      const [created] = await this.createEmbeddedDocuments('ActiveEffect', [{
        name: config.name,
        img: config.img,
        statuses: [statusId],
        origin: this.uuid,
        disabled: false,
        flags: { crichtonis: { coreStatus: true } }
      }]);
      return created;
    }
    if (matching.length) await this.deleteEmbeddedDocuments('ActiveEffect', matching.map((effect) => effect.id));
    return null;
  }

  async toggleTrackedStatus(statusId) {
    if (!statusId) return ui.notifications.warn('No Crichtonis status effect was selected.');
    const hasStatus = this.getTrackedStatuses().some((entry) => entry.id === statusId);
    return this.setTrackedStatus(statusId, !hasStatus);
  }

}
