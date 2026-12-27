import fs from 'fs';
import path from 'path';

const root = path.resolve(process.cwd());
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const readText = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const errors = [];
const add = (msg) => errors.push(msg);
const arr = (v) => Array.isArray(v) ? v : [];
const sys = (doc) => doc?.system ?? {};
const tags = (doc) => new Set(arr(sys(doc).choiceTags).map((t) => String(t).toLowerCase()));
const hasTag = (doc, t) => tags(doc).has(String(t).toLowerCase());
const uuid = (pack, id) => `Compendium.crichtonis.${pack}.${id}`;

const origins = readJson('compendium-source/origins.json');
const psy = readJson('compendium-source/psy-powers.json');
const equipment = readJson('compendium-source/core-equipment.json');
const gemSource = fs.existsSync(path.join(root, 'compendium-source/gems.json')) ? readJson('compendium-source/gems.json') : [];
const affinities = readJson('compendium-source/toiler-affinities.json');
const actions = readJson('compendium-source/actions.json');
const rules = readJson('compendium-source/rules-reference.json');
const mounts = readJson('compendium-source/mounts-vehicles.json');
const actorSource = readText('module/documents/actor.mjs');
const socketSource = readText('module/services/gem-socket-manager.mjs');
const itemSource = readText('module/documents/item.mjs');
const systemSource = readText('crichtonis.mjs');
const corruptionSource = readText('module/services/corruption-service.mjs');
const modelsSource = readText('module/data/models.mjs');
const itemSheet = readText('templates/item/item-sheet.hbs');
const chatWorkflowSource = readText('module/services/chat-workflow-service.mjs');

const byName = new Map(origins.map((d) => [d.name, d]));
const actionByName = new Map(actions.map((d) => [d.name, d]));

const psychshow = byName.get('Psychshows');
const psychChoices = arr(sys(psychshow).grants?.choices);
const psychPsyChoice = psychChoices.find((c) => c.category === 'psypower' || arr(c.allowedTypes).includes('psypower'));
if (!psychPsyChoice) add('Psychshows must include one tier-1 psypower creation choice.');
else {
  if (Number(psychPsyChoice.quantity ?? 0) !== 1) add('Psychshow psypower choice must have quantity 1.');
  if (!arr(psychPsyChoice.requiredTags).includes('tier-1')) add('Psychshow psypower choice must require tier-1.');
  const families = arr(psychPsyChoice.allowedFamilies).map(String);
  if (families.length < 8) add('Psychshow psypower choice must include the eight core latent power families.');
}
if (!corruptionSource.includes('psychshowPsyUpgradeThreshold') || !corruptionSource.includes('Psychshow Psy Power Threshold')) add('Psychshow corruption threshold workflow prompt is missing from corruption service.');

const gnode = byName.get('Gnodes');
const gnodeChoices = arr(sys(gnode).grants?.choices);
const gnodeMutation = gnodeChoices.find((c) => c.category === 'mutation' || arr(c.allowedTypes).includes('mutation'));
if (!gnodeMutation) add('Gnodes must include a tier-1 mutation choice.');
else {
  if (Number(gnodeMutation.quantity ?? 0) !== 3) add('Gnode mutation choice must grant three first-tier mutations.');
  if (!arr(gnodeMutation.requiredTags).includes('tier-1')) add('Gnode mutation choice must require tier-1.');
  if (gnodeMutation.grantSystem?.progressionLocked !== true) add('Gnode mutation grants must be progression locked.');
}
if (!arr(sys(gnode).grants?.items).some((g) => String(g.name ?? '').includes('Gnode Chaotic Manifestation'))) add('Gnodes must grant Gnode Chaotic Manifestation action.');
const gnodeAction = actionByName.get('Gnode Chaotic Manifestation');
if (!gnodeAction) add('Gnode Chaotic Manifestation action missing.');
else if (arr(sys(gnodeAction).randomEffects).length < 15) add('Gnode Chaotic Manifestation must include at least 15 random example effects.');

const oracle = byName.get('Oracles');
if (!arr(sys(oracle).grants?.items).some((g) => String(g.name ?? '').includes('Oracle Manifestation'))) add('Oracles must grant Oracle Manifestation action.');
const oracleChoice = arr(sys(oracle).grants?.choices).find((c) => c.gmApprovalRequired && (c.category === 'psypower' || arr(c.allowedTypes).includes('psypower')));
if (!oracleChoice) add('Oracles must have a normal optional GM-approved psypower choice in grants.choices.');
else {
  if (Number(oracleChoice.minQuantity ?? 1) !== 0 || oracleChoice.optional !== true) add('Oracle optional psypower choice must be skippable with minQuantity 0 and optional true.');
  if (!arr(oracleChoice.requiredTags).includes('tier-1') || !arr(oracleChoice.requiredTags).includes('oracle')) add('Oracle optional psypower choice must require tier-1 and oracle tags.');
}
const oracleAction = actionByName.get('Oracle Manifestation');
if (!oracleAction || sys(oracleAction).gmApprovedPsyPowerSupport !== true) add('Oracle Manifestation action must support GM-approved psypower attachment.');
else if (arr(sys(oracleAction).workflowButtons).length < 3) add('Oracle Manifestation action must expose workflow buttons for request/attach/open compendium.');

for (const p of psy) {
  const s = sys(p);
  const pTags = tags(p);
  const isTemplate = pTags.has('template') || pTags.has('reference') || pTags.has('reference-only') || /template/i.test(p.name);
  const t = Number(s.tier || s.progression?.currentTier || 1);
  if (isTemplate) {
    if (s.creationSearchable !== false) add(`Template/reference psy power must not be creation-searchable: ${p.name}`);
    continue;
  }
  if (t > 1 && s.creationSearchable !== false) add(`Advanced psy power is creation-searchable: ${p.name}`);
  if (t > 1 && s.creationSearchableScope !== 'advancementOnly') add(`Advanced psy power lacks advancementOnly scope: ${p.name}`);
  const prog = s.progression ?? {};
  if (!prog.familyKey || !Number(prog.currentTier || 0)) add(`Psy power lacks family/tier progression metadata: ${p.name}`);
  if (t > 1 && !prog.predecessorUuid) add(`Tier ${t} psy power lacks predecessorUuid: ${p.name}`);
  if (t < 3 && !prog.successorUuid) add(`Tier ${t} psy power lacks successorUuid: ${p.name}`);
  const auto = s.automation ?? {};
  if (!auto.activationMode || !auto.rangeTemplate || !auto.targetClass || !auto.tierScaling) add(`Psy power lacks structured action data: ${p.name}`);
  if (!s.activation?.actionType) add(`Psy power lacks activation data: ${p.name}`);
}

const gems = [...equipment, ...gemSource].filter((d) => d.type === 'gem');
if (gems.length !== 80) add(`Expected exactly 80 canonical gem records, found ${gems.length}.`);
const seenGemPairs = new Set();
for (const g of gems) {
  const s = sys(g);
  const key = `${s.gemType ?? g.name}:${s.gemSize ?? s.size}`.toLowerCase();
  if (seenGemPairs.has(key)) add(`Duplicate gem element/size pair: ${key}`);
  seenGemPairs.add(key);
  const contexts = s.contextualGemEffects ?? {};
  for (const ctx of ['toolUse','meleeWeaponSocket','rangedWeaponSocket','armorSocket','clothingSocket','vehicleMechSocket','augmentationSocket','toilerAffinityUse','synapsearmGemSocket']) {
    const effect = contexts[ctx];
    if (!effect?.suggestedEffect || !effect?.offensiveEffect || !effect?.defensiveEffect) add(`Gem ${g.name} missing full ${ctx} suggested/offensive/defensive effects.`);
    if (!effect?.actionProfile || !effect?.automation) add(`Gem ${g.name} missing ${ctx} structured automation/action profile.`);
  }
}
const generatedAff = affinities.filter((d) => sys(d).generatedFromCanonicalGem === true);
if (generatedAff.length !== 160) add(`Expected 160 generated Toiler Affinity effect variants from canonical gems, found ${generatedAff.length}.`);
const baseAff = affinities.filter((d) => hasTag(d, 'base-affinity') && sys(d).creationSearchable !== false && sys(d).creationSearchableScope === 'generalChoice');
if (baseAff.length !== 20) add(`Expected 20 base creation-facing Toiler Affinities, found ${baseAff.length}.`);
const variantGeneral = affinities.filter((d) => (hasTag(d, 'affinity-offensive') || hasTag(d, 'affinity-defensive') || hasTag(d, 'toiler-affinity-variant')) && sys(d).creationSearchable !== false);
if (variantGeneral.length) add(`Toiler offensive/defensive variants must not be creation-searchable: ${variantGeneral.map(d => d.name).join(', ')}`);
const toiler = byName.get('Toilers');
const toilerChoice = arr(sys(toiler).grants?.choices).find((c) => c.category === 'toilerAffinity');
if (!toilerChoice || !arr(toilerChoice.requiredTags).includes('base-affinity')) add('Toiler starting affinity choice must require base-affinity.');
const gemRule = rules.find((r) => r.name === 'Gem Contextual Effect Tables');
if (!gemRule) add('Gem Contextual Effect Tables rules reference missing.');

if (!actorSource.includes('itemContributesCorruptionAndPower') || !actorSource.includes('contributesCorruptionWhenOwned') || !actorSource.includes('bodyIntegrated')) add('Actor item-derived corruption must gate loose gems by active/equipped/installed/body-integrated state.');
if (!socketSource.includes('if (!activeHost) continue;')) add('Socket effects must skip inactive hosts.');
if (!socketSource.includes('meleeWeaponSocket') || !socketSource.includes('rangedWeaponSocket') || !socketSource.includes('armorSocket') || !socketSource.includes('clothingSocket')) add('Gem socket manager must use subtype-aware weapon/armor contexts.');
if (!socketSource.includes('synapsearmGemSocket')) add('Reserved synapsearmGemSocket context missing.');

for (const syn of equipment.filter((d) => d.type === 'synapsearm')) {
  const s = sys(syn);
  if (s.rareGemIntegration !== true && Number(s.gemSlots ?? 0) !== 0) add(`Rail-only Synapsearm ${syn.name} should not expose normal gemSlots.`);
  if (s.rareGemIntegration !== true && Number(s.railSlots ?? s.synapsearm?.railSlots ?? 0) <= 0) add(`Synapsearm ${syn.name} must expose rail slots.`);
}
if (!modelsSource.includes('rareGemIntegration') || !itemSheet.includes('Rare Gem Integration')) add('GM-created Synapsearms need rareGemIntegration model/template support.');

const laird = origins.find((d) => d.name === 'Lairds');
if (laird) {
  const choices = arr(sys(laird).grants?.choices);
  if (!choices.some((c) => c.attachToItemName && /clothing/i.test(c.attachToItemName))) add('Laird creation must install a chosen gem into gem-affixed clothing.');
  if (!choices.some((c) => c.attachToItemName && /crown|diadem/i.test(c.attachToItemName))) add('Laird creation must install a chosen gem into crown/diadem.');
  if (!choices.some((c) => c.attachToItemName && /wand/i.test(c.attachToItemName))) add('Laird creation must install a chosen gem into wand.');
}
const lairdHostChecks = [
  [/luxurious.*gem-affixed clothing/i, 'Luxurious Gem-Affixed Clothing'],
  [/star metal amplifier crown|diadem/i, 'Star Metal Amplifier Crown/Diadem'],
  [/small gem wand/i, 'Small Gem Wand']
];
for (const [rx, label] of lairdHostChecks) {
  const doc = equipment.find((d) => rx.test(d.name));
  if (!doc || Number(sys(doc).gemSlots || 0) <= 0) add(`Laird gem host missing socket: ${label}`);
}
const mantledSuit = equipment.find((d) => d.name === 'Basic Star Metal Alloy Suit');
if (!mantledSuit || Number(sys(mantledSuit).gemSlots || 0) !== 1 || !hasTag(mantledSuit, 'one-gem-only')) add('Mantled Basic Star Metal Alloy Suit must have exactly one gem slot and one-gem-only tag.');
const loader = mounts.find((d) => d.name === 'Loader Frame');
if (!loader || Number(sys(loader).installedUpgradeCapacity || 0) !== 2) add('Loader Frame must enforce installed upgrade capacity 2.');
if (!actorSource.includes('Override Installed Upgrade Capacity')) add('Loader Frame installed upgrade capacity override workflow missing.');

for (const n of ['Mechanic: Add Gem Capacity','Mechanic: Repair Damaged Gem','Mechanic: Combine Small Gems into Rod','Spellbrand: Engrave Gem Effect','Spellbrand: Create Print Plate']) {
  if (!actionByName.has(n)) add(`Missing gem workflow action card: ${n}`);
}
for (const [originName, expected] of [['Mechanic',['Mechanic: Add Gem Capacity','Mechanic: Repair Damaged Gem','Mechanic: Combine Small Gems into Rod']], ['Spellbrand Illuminator',['Spellbrand: Engrave Gem Effect','Spellbrand: Create Print Plate']]]) {
  const origin = byName.get(originName);
  const grants = arr(sys(origin).grants?.items).map((i) => i.name);
  for (const n of expected) if (!grants.includes(n)) add(`${originName} does not grant workflow action ${n}.`);
}



// 0.10.91 psy/gem workflow checks.
const CORE_ATTRS_091 = new Set(['mind','power','resistance','precision','tact','']);
for (const p of psy) {
  const s = sys(p);
  for (const attr of [s.rollAttribute, s.automation?.rollAttribute, s.combatProfile?.rollAttribute, s.activation?.rollAttribute]) {
    if (attr !== undefined && !CORE_ATTRS_091.has(String(attr || '').toLowerCase())) add(`Psy power ${p.name} uses non-core roll attribute: ${attr}`);
  }
  if (!s.psychicRollCard || !s.combatProfile?.failureOrBackfireNote) add(`Psy power ${p.name} lacks full psychic roll card metadata.`);
}
for (const aff of affinities) if (typeof sys(aff).tier !== 'number') add(`Toiler Affinity ${aff.name} must use numeric system.tier.`);
for (const g of gems) {
  const effects = sys(g).contextualGemEffects ?? {};
  for (const ctx of ['toolUse','meleeWeaponSocket','rangedWeaponSocket','armorSocket','clothingSocket','vehicleMechSocket','augmentationSocket','toilerAffinityUse','arcaneFocusSocket','gemWandSocket','synapsearmGemSocket']) {
    if (!effects[ctx]?.actionProfile?.resolutionModel) add(`Gem ${g.name} ${ctx} lacks resolution model.`);
  }
}
if (!actorSource.includes('approvePsychshowPsyUpgrade') || !actorSource.includes('advancedTo')) add('Psychshow approval workflow must mark old power advancedTo successor.');
if (!itemSource.includes('isCrichtonisPendingOrDisabled') || !itemSource.includes('pending approval or disabled')) add('Item activation must hard block pending/disabled items.');
if (!systemSource.includes('handleCrichtonisApprovalRequest') || !systemSource.includes('registerCrichtonisChatWorkflowButtons')) add('Central approval socket listener and chat workflow buttons missing.');


// 0.10.92 workflow/schema checks.
const CORE_ATTRS_092 = new Set(['mind','power','resistance','precision','tact']);
const ATTR_FIELDS_092 = ['rollAttribute','linkedAttribute','opposedAttribute','saveAttribute','saveResistType'];
const allowedNonAttr = new Set(['', 'n/a', 'na', 'none', 'wm adjudicated', 'wastemaster adjudicated']);
for (const p of psy) {
  const s = sys(p);
  const pTags = tags(p);
  const isTemplate = pTags.has('template') || pTags.has('reference') || pTags.has('reference-only') || /template/i.test(p.name);
  const t = Number(s.tier || s.progression?.currentTier || 1);
  const actionSources = [s.automation ?? {}, s.combatProfile ?? {}];
  for (const source of actionSources) for (const field of ATTR_FIELDS_092) {
    const raw = source[field];
    const norm = String(raw ?? '').toLowerCase();
    if (raw !== undefined && !allowedNonAttr.has(norm) && !CORE_ATTRS_092.has(norm)) add(`${p.name}: automation-facing ${field} uses non-core attribute '${raw}'. Preserve legacy terms only in workbookFields/legacyAttributeReferences.`);
  }
  if (!isTemplate) {
    const card = s.psyCard ?? {};
    for (const field of ['schemaVersion','activationMode','rollAttribute','difficulty','targetClass','range','defense','duration','tierScaling','failureOrBackfireNote']) {
      if (card[field] === undefined || card[field] === '') add(`${p.name}: missing psyCard.${field}`);
    }
    if (!s.psyCardSchemaVersion) add(`${p.name}: missing psyCardSchemaVersion.`);
    if (!Number(s.automation?.difficulty || 0) || !Number(s.combatProfile?.difficulty || 0)) add(`${p.name}: missing explicit automation/combat difficulty.`);
    if (t === 1) {
      for (const field of ['targetClass','rangeTemplate','duration','tierScaling','failureOrBackfireNote']) if (!s.automation?.[field] || /^wm adjudicated$/i.test(String(s.automation[field]))) add(`${p.name}: tier-1 card must be fully populated, not placeholder-only (${field}).`);
    }
    if (t > 1) {
      for (const field of ['targetClass','rangeTemplate','duration','tierScaling','failureOrBackfireNote']) if (!s.automation?.[field]) add(`${p.name}: tier ${t} must retain placeholder-valid ${field}.`);
    }
  }
}
const expansionPsy = psy.filter(p => tags(p).has('suggested-expansion') && p.type === 'psypower');
if (expansionPsy.length < 6) add(`Expected at least 6 suggested expansion psy power records, found ${expansionPsy.length}.`);
for (const family of ['cryokinesis','empathic_projection']) {
  const familyPowers = psy.filter(p => sys(p).progression?.familyKey === family);
  if (familyPowers.length !== 3) add(`Suggested expansion family ${family} must have exactly tiers 1-3.`);
}
if (!chatWorkflowSource.includes('renderChatMessageHTML') || !chatWorkflowSource.includes('registerAction') || !systemSource.includes('CrichtonisChatWorkflowService.registerAction')) add('Chat-card workflow buttons must be centralized through CrichtonisChatWorkflowService and V14 renderChatMessageHTML.');
for (const action of ['resolveDefense','approveOracleManifestation','rejectOracleManifestation','approvePsychshowUpgrade','rejectPsychshowUpgrade','createCraftingDraft','refreshGemSockets']) if (!systemSource.includes(`'${action}'`) && !systemSource.includes(`"${action}"`)) add(`Central chat workflow action missing: ${action}`);
if (!corruptionSource.includes('pending → approved/rejected → applied') || !corruptionSource.includes('postPersistentPsychshowUpgradeRequest')) add('Psychshow advancement must use persistent approval request state and not only a threshold flag.');
if (!actorSource.includes('updatePersistentApprovalRequest') || !actorSource.includes('resolvePersistentApprovalForItem')) add('Actor must expose persistent approval request resolution helpers.');
if (!socketSource.includes('loaderFrameUpgrade')) add('Gem socket manager must include loaderFrameUpgrade context.');
for (const g of gems) if (!sys(g).contextualGemEffects?.loaderFrameUpgrade?.suggestedEffect) add(`Gem ${g.name} missing loaderFrameUpgrade contextual effect.`);
if (!actorSource.includes("item.type === 'gem' && (system.installedIn") || !actorSource.includes('prevents a socketed gem from contributing once as an item')) add('Socketed/installed gems must not self-contribute corruption in addition to active host effects.');
const mantled = byName.get('Mantled');
if (!arr(sys(mantled).grants?.choices).some(c => c.category === 'mantledSuitGem' && c.attachToItemName === 'Basic Star Metal Alloy Suit')) add('Mantled must choose one starting Small Gem installed in the suit.');
const lairdWandChoice = arr(sys(laird).grants?.choices).find(c => c.category === 'lairdWandGem');
if (!lairdWandChoice || lairdWandChoice.grantSystem?.active !== false || lairdWandChoice.grantSystem?.activeSocketedEffects !== false || lairdWandChoice.grantSystem?.inventoryState !== 'installed') add('Laird wand gem choice must be installed but inactive until the wand is readied.');
if (!systemSource.includes('GM/Assistant reminder') || !systemSource.includes('validateCraftingPlan')) add('Crafting workflow must validate source/materials/difficulty and remind GM/Assistant to remove consumed materials manually.');
for (const syn of equipment.filter((d) => d.type === 'synapsearm')) {
  const s = sys(syn);
  const rare = s.synapsearm?.rareGemIntegration === true || s.rareGemIntegration === true;
  if (!rare && Number(s.gemSlots || 0) !== 0) add(`default Synapsearm gemSlots must be 0: ${syn.name}`);
  if (!rare && Number(s.railSlots ?? s.synapsearm?.railSlots ?? 0) <= 0) add(`default Synapsearm railSlots must be > 0: ${syn.name}`);
}
if (!socketSource.includes("'synapsearmGemSocket' : 'synapsearmRail'") || !socketSource.includes('rareGemIntegration')) add('Synapsearm rare gem integration must route false to rail and true to synapsearmGemSocket.');
if (!modelsSource.includes('rareGemIntegration') || !itemSheet.includes('Rare Gem Integration')) add('Legacy/current rareGemIntegration model and sheet support missing.');

if (errors.length) {
  console.error(errors.map((e) => `- ${e}`).join('\n'));
  process.exit(1);
}
console.log('Psy/Gem validation passed.');


// 0.10.94 fixture-table and psy-card schema checks.
const fixturesPath = path.join(root, 'data/gem-context-fixtures.json');
if (!fs.existsSync(fixturesPath)) add('Gem context fixture table data/gem-context-fixtures.json missing.');
else {
  const fixtures = readJson('data/gem-context-fixtures.json');
  const fixtureKeys = new Set(fixtures.map(f => `${String(f.gemType).toLowerCase()}::${String(f.gemSize).toLowerCase()}::${String(f.context)}`));
  for (const g of gems) {
    const s = sys(g);
    const gt = String(s.gemType || g.name.split(' ')[0]).toLowerCase();
    const gs = String(s.gemSize || s.size || '').toLowerCase();
    for (const ctx of ['toolUse','meleeWeaponSocket','rangedWeaponSocket','armorSocket','clothingSocket','vehicleMechSocket','augmentationSocket','toilerAffinityUse','loaderFrameUpgrade','synapsearmGemSocket']) {
      if (!fixtureKeys.has(`${gt}::${gs}::${ctx}`)) add(`Gem fixture missing ${g.name} ${ctx}`);
    }
  }
}
const requiredPsyCard = ['schemaVersion','activationMode','rollAttribute','difficulty','targetClass','range','defense','duration','damageOrHealing','conditions','tierScaling','failureOrBackfireNote'];
for (const p of psy) {
  const s = sys(p);
  const t = Number(s.tier || s.progression?.currentTier || 1);
  if ((s.choiceTags || []).includes('template')) continue;
  const card = s.psyCard || {};
  for (const key of requiredPsyCard) {
    if (!(key in card)) add(`Psy card schema missing ${key}: ${p.name}`);
    if (t === 1 && (card[key] === '' || card[key] === null || card[key] === undefined)) add(`Tier-1 psy card field ${key} empty: ${p.name}`);
  }
  if (!['mind','power','resistance','precision','tact'].includes(String(card.rollAttribute || '').toLowerCase())) add(`Psy card non-core roll attribute: ${p.name}`);
}
