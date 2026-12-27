import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd());
const readJson = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const origins = readJson('compendium-source/origins.json');
const actorSource = fs.readFileSync(path.join(root, 'module', 'documents', 'actor.mjs'), 'utf8');
const core = readJson('compendium-source/core-equipment.json');
const gemSource = fs.existsSync(path.join(root, 'compendium-source/gems.json')) ? readJson('compendium-source/gems.json') : [];
const affinities = readJson('compendium-source/toiler-affinities.json');
const errors = [];
const byName = new Map(origins.map(o => [o.name, o]));
const stackableTypes = new Set(['consumable', 'material', 'ammo']);
function err(msg) { errors.push(msg); }
function tags(doc) { return (doc.system?.choiceTags ?? []).map(t => String(t).toLowerCase()); }
function isStackableGrant(item) {
  const marker = [item.name, item.type, item.system?.category, item.system?.subtype, ...(item.system?.choiceTags ?? [])].filter(Boolean).join(' ').toLowerCase();
  return stackableTypes.has(String(item.type || '').toLowerCase()) || /\b(ration|rations|water|ammo|ammunition|dose|material|supply|supplies)\b/.test(marker);
}
function applyOriginSet(names) {
  const inventory = new Map();
  for (const name of names) {
    const origin = byName.get(name);
    if (!origin) { err(`Missing origin ${name}`); continue; }
    for (const item of origin.system?.grants?.items ?? []) {
      const key = `${item.type || 'gear'}:${item.name || ''}`;
      const qty = Math.max(1, Number(item.quantity || 1));
      if (isStackableGrant(item)) inventory.set(key, (inventory.get(key) || 0) + qty);
      else if (!inventory.has(key)) inventory.set(key, qty);
    }
  }
  return inventory;
}

const specialistStack = applyOriginSet(['Insectoids', 'Watchtower Operator', 'Specialists']);
if ((specialistStack.get('consumable:Clean Rations') || 0) !== 8) err(`Expected Watchtower Operator + Specialists Clean Rations stack to merge to 8, found ${specialistStack.get('consumable:Clean Rations') || 0}`);

const mk1Options = core.filter(d => d.type === 'synapsearm' && d.system?.creationSearchable !== false && tags(d).includes('mk1'));
if (mk1Options.length < 8) err(`Specialist MK1 Synapsearm selector has too few options: ${mk1Options.length}`);
const badMk = core.filter(d => d.type === 'synapsearm' && !['MK1', 'MK2'].includes(String(d.system?.synapsearm?.mkVersion || '').toUpperCase()));
if (badMk.length) err(`Synapsearms missing valid mkVersion: ${badMk.map(d => d.name).join(', ')}`);

const toilers = byName.get('Toilers');
const toilerChoice = (toilers?.system?.grants?.choices ?? []).find(c => String(c.category || '').toLowerCase() === 'toileraffinity');
if (!toilerChoice || !(toilerChoice.allowedTypes ?? []).includes('toilerAffinity') || (toilerChoice.allowedTypes ?? []).includes('gem')) err('Toiler selector must allow only pre-built Toiler Affinity items, not normal gems.');
if (!(toilerChoice?.requiredTags ?? []).map(t => String(t).toLowerCase()).includes('tier-1')) err('Toiler selector must require tier-1.');
const tier1Toiler = affinities.filter(d => d.type === 'toilerAffinity' && d.system?.creationSearchable !== false && tags(d).includes('tier-1'));
if (!tier1Toiler.length) err('Toiler selector has no pre-built tier-1 affinity variants.');
const searchableHigherTier = affinities.filter(d => d.type === 'toilerAffinity' && d.system?.creationSearchable !== false && !tags(d).includes('tier-1'));
if (searchableHigherTier.length) err(`Higher-tier Toiler affinities must not be creation-searchable: ${searchableHigherTier.map(d => d.name).join(', ')}`);
for (const aff of affinities) {
  const tier = Number(aff.system?.affinity?.currentTier || aff.system?.tier || 1);
  const expected = {1: 3, 2: 2, 3: 1}[tier] ?? 1;
  if (Number(aff.system?.affinity?.usesPerDay || 0) !== expected) err(`${aff.name} usesPerDay ${aff.system?.affinity?.usesPerDay} !== ${expected}`);
}

for (const doc of core) {
  if (['Clean Rations', 'Purified Water'].includes(doc.name) && doc.type !== 'consumable' && doc.system?.creationSearchable !== false) err(`${doc.name} non-consumable is searchable.`);
  if (tags(doc).includes('prime-ones-kit') && doc.system?.creationSearchable !== false) err(`${doc.name} Prime Ones kit record is globally searchable.`);
}


const languages = readJson('compendium-source/languages-reference.json');
for (const name of ['Trade Talk','Kings','Mystongue','Crystallin','Buzz','Squamch','Broken Trade Talk','Local Language (WM Generated)']) if (!languages.some(l => l.name === name && l.type === 'language')) err(`Missing language ${name}`);
for (const originName of ['The Liaison','Statesmen']) {
  const origin = byName.get(originName);
  const langChoices = (origin?.system?.grants?.choices ?? []).filter(c => String(c.category).toLowerCase() === 'language');
  if (originName === 'The Liaison' && langChoices.length < 2) err('Liaison language selector choices missing.');
  if (originName === 'Statesmen' && langChoices.length < 2) err('Statesmen language selector choices missing.');
}
const gnodeChoices = byName.get('Gnodes')?.system?.grants?.choices ?? [];
if (gnodeChoices.filter(c => /damaged staff|wand|amulet|body-merged implant/i.test(c.text ?? '')).length !== 1) err('Gnodes damaged source choice is duplicated or missing.');
if (!(byName.get('Courtier')?.system?.grants?.items ?? []).some(i => i.name === 'Artistic Token')) err('Courtier missing Artistic Token.');
if (!(byName.get('Mechanic')?.system?.grants?.choices ?? []).some(c => /protective mechanic workwear/i.test(c.text ?? ''))) err('Mechanic missing protective workwear choice.');
const mounts = readJson('compendium-source/mounts-vehicles.json');
if (!mounts.some(d => d.name === 'Loader Frame' && tags(d).includes('lifter-suit') && (d.system?.conditionalEffects ?? []).some(e => Number(e.statDeltas?.power || 0) === 5))) err('Loader Frame missing lifter +5 Power conditional effect metadata.');


for (const origin of origins) if (origin.grants) err(`${origin.name}: top-level grants must not exist.`);
const toilerOrigin = byName.get('Toilers');
if (Number(toilerOrigin?.system?.grants?.attributeCaps?.tact ?? -1) >= 0) err('Toilers still have a global Tact cap.');
const langDocs = readJson('compendium-source/languages-reference.json');
if (!langDocs.some(l => l.name === 'Ancient Kings' && (l.system?.choiceTags ?? []).includes('ancient'))) err('Ancient Kings missing ancient tag.');
if (!langDocs.some(l => l.name === 'Modern Kings' && (l.system?.choiceTags ?? []).includes('modern'))) err('Modern Kings missing modern tag.');
const rainItems = byName.get('Rain Collector')?.system?.grants?.items ?? [];
if (!rainItems.some(i => i.name === 'Water Purification Tablets' && i.type === 'consumable' && Number(i.quantity) === 2)) err('Rain Collector must grant consumable Water Purification Tablets x2.');
if (rainItems.some(i => i.name === 'Packs of Water Purification Tablets')) err('Rain Collector still grants gear Packs of Water Purification Tablets.');
if (!(byName.get('Historian of the Before')?.system?.grants?.items ?? []).some(i => i.name === 'Quill and Ink')) err('Historian missing Quill and Ink.');
const protective = core.filter(d => (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('protective') && (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('mechanic') && (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('workwear') && (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('mundane') && d.system?.creationSearchable !== false);
if (protective.length < 5) err(`Expected at least 5 mechanic protective workwear options, found ${protective.length}.`);


// 0.10.85 targeted creation simulations and data-shape checks.
const originLangName = l => typeof l === 'object' ? String(l.name || '') : String(l || '');
for (const origin of origins) {
  for (const l of origin.system?.grants?.languages ?? []) if (originLangName(l) === 'Kings') err(`${origin.name}: fixed language grants must use Ancient Kings/Modern Kings, not legacy Kings.`);
}
for (const l of langDocs) {
  if ((l.name === 'Beast' || /01001100/.test(l.name)) && l.system?.gmApprovalRequired !== true) err(`${l.name}: optional language must be GM/Assistant approved.`);
}
const chaserOrigin = byName.get('Chasers');
if (Number(chaserOrigin?.system?.grants?.attributeCaps?.tact ?? -1) >= 0) err('Chasers must use conditional non-mutant Tact cap, not global cap.');
if (!/tact with non-mutants is limited to 3/i.test([...(chaserOrigin?.system?.rules ?? []), ...(chaserOrigin?.system?.grants?.rules ?? [])].join(' '))) err('Chasers missing non-mutant Tact limit rule.');
const gnodeOrigin = byName.get('Gnodes');
if (!/treated as 2/i.test([...(gnodeOrigin?.system?.rules ?? []), ...(gnodeOrigin?.system?.grants?.rules ?? [])].join(' ')) || !/non-mutants/i.test([...(gnodeOrigin?.system?.rules ?? []), ...(gnodeOrigin?.system?.grants?.rules ?? [])].join(' '))) err('Gnodes missing non-mutant treated-as-2 rule.');
const lifterChoice = (byName.get('Lifters')?.system?.grants?.choices ?? []).find(c => String(c.category || '').toLowerCase() === 'loaderframeupgrade');
if (!lifterChoice || Number(lifterChoice.minQuantity) !== 1 || Number(lifterChoice.quantity) !== 2) err('Lifter loaderFrameUpgrade must support 1-2 selections.');
if ((lifterChoice?.allowedTypes ?? []).includes('mount') || (lifterChoice?.allowedTypes ?? []).includes('vehicle')) err('Lifter loaderFrameUpgrade must exclude mount/vehicle types.');
const histChoice = (byName.get('Historian of the Before')?.system?.grants?.choices ?? []).find(c => String(c.type) === 'written_language');
if (!histChoice || histChoice.requireReadableOrWritable !== true) err('Historian written-language choice must require readable/writeable languages.');
const wranglerRules = [...(byName.get('Star Wranglers')?.system?.rules ?? []), ...(byName.get('Star Wranglers')?.system?.grants?.rules ?? [])].join(' ');
if (!/\+1 base kit Precision plus \+2 while connected.*= \+3 Precision while connected/i.test(wranglerRules)) err('Star Wranglers must display +1 base/+2 connected = +3 Precision math.');
for (const originName of ['The Liaison','Statesmen']) {
  const langChoices = (byName.get(originName)?.system?.grants?.choices ?? []).filter(c => String(c.category || '').toLowerCase() === 'language');
  if (!langChoices.every(c => c.preventDuplicateWithinSource === true)) err(`${originName}: language prompts must prevent duplicate roots within source.`);
}
if (!(byName.get('Humans')?.system?.grants?.choices ?? []).some(c => c.localLanguagePrompt === true)) err('Humans must prompt for a named local/settlement language.');



// 0.10.86 side-effect simulations.
if (!actorSource.includes('recordInstalledUpgradeOnParent') || !actorSource.includes('sourceUuid')) err('Loader Frame upgrade links must be stored on Loader Frame installedUpgrades with sourceUuid.');
if (!actorSource.includes('Apply Non-Squamch Tact cap')) err('Squamch roll prompt fallback missing.');
if (!actorSource.includes('Apply non-Toiler Tact cap')) err('Toiler roll prompt fallback/manual override missing.');
if (!actorSource.includes('optionalApprovalRequests')) err('Optional WM-approved language approval request path missing.');
for (const doc of core.filter(d => d.type === 'gem')) {
  const effects = doc.system?.contextualGemEffects ?? {};
  for (const key of ['toolUse','weaponArmorSocket','vehicleMechSocket','augmentationSocket','toilerAffinityUse']) if (!effects[key]?.suggestedEffect) err(`${doc.name} missing contextual effect ${key}.`);
}
for (const doc of [...core, ...languages]) if (!doc.system?.creationSearchableScope) err(`${doc.name} missing creationSearchableScope.`);



// 0.10.91 workflow simulations.
const actorSource91 = fs.readFileSync('module/documents/actor.mjs', 'utf8');
const itemSource91 = fs.readFileSync('module/documents/item.mjs', 'utf8');
const systemSource91 = fs.readFileSync('crichtonis.mjs', 'utf8');
if (!actorSource91.includes('persistentApprovalRequests')) err('Persistent approval request state missing.');
if (!itemSource91.includes('pending approval or disabled')) err('Pending/disabled item activation guard missing.');
if (!systemSource91.includes('createCraftingDraft')) err('Chat workflow draft item button listener missing.');
const badPsyAttrs91 = readJson('compendium-source/psy-powers.json').filter(d => {
  const s = d.system ?? {};
  return [s.automation?.rollAttribute, s.combatProfile?.rollAttribute].some(a => a && !['mind','power','resistance','precision','tact'].includes(String(a).toLowerCase()));
});
if (badPsyAttrs91.length) err(`Non-core psy roll attributes remain: ${badPsyAttrs91.map(d => d.name).join(', ')}`);
// Final error check intentionally deferred until after all appended simulations.

// 0.10.87 psy/gem/socket side-effect simulations.
const psy87 = readJson('compendium-source/psy-powers.json');
const actions87 = readJson('compendium-source/actions.json');
const aff87 = readJson('compendium-source/toiler-affinities.json');
const psych87 = byName.get('Psychshows');
const psychChoice87 = (psych87?.system?.grants?.choices ?? []).find(c => String(c.category || '').toLowerCase() === 'psypower');
if (!psychChoice87) err('Psychshow tier-1 psy power choice missing.');
const psychOptions87 = psy87.filter(d => d.type === 'psypower' && d.system?.creationSearchable !== false && tags(d).includes('psychshow') && tags(d).includes('tier-1') && !tags(d).includes('template'));
if (psychOptions87.length < 8) err(`Psychshow tier-1 psy selector expected at least 8 options, found ${psychOptions87.length}.`);
const gnode87 = byName.get('Gnodes');
const gnodeMutChoice87 = (gnode87?.system?.grants?.choices ?? []).find(c => String(c.category || '').toLowerCase() === 'mutation' && /three first-tier/i.test(c.text || ''));
if (!gnodeMutChoice87 || Number(gnodeMutChoice87.quantity) !== 3 || gnodeMutChoice87.grantSystem?.progressionLocked !== true) err('Gnode mutation choice must be quantity 3 and progression locked.');
const tier1Muts87 = readJson('compendium-source/mutations.json').filter(d => d.type === 'mutation' && d.system?.creationSearchable !== false && tags(d).includes('tier-1') && !tags(d).includes('template'));
if (tier1Muts87.length < 3) err('Gnode tier-1 mutation selector has too few non-template options.');
if (!actions87.some(a => a.name === 'Gnode Chaotic Manifestation' && (a.system?.randomEffects ?? []).length >= 15)) err('Gnode Chaotic Manifestation action/table missing.');
if (!actions87.some(a => a.name === 'Oracle Manifestation' && a.system?.gmApprovedPsyPowerSupport === true)) err('Oracle Manifestation support action missing.');
const higherPsySearchable87 = psy87.filter(d => Number(d.system?.tier || 1) > 1 && d.system?.creationSearchable !== false);
if (higherPsySearchable87.length) err(`Tier 2/3 psy powers still searchable: ${higherPsySearchable87.map(d => d.name).join(', ')}`);
const gemDocs87 = [...core, ...gemSource].filter(d => d.type === 'gem');
const gemPairSet87 = new Set(gemDocs87.map(g => `${g.system?.gemType}:${g.system?.gemSize}`));
if (gemDocs87.length !== 80 || gemPairSet87.size !== 80) err(`Canonical gem set invalid: docs=${gemDocs87.length} pairs=${gemPairSet87.size}`);
if (aff87.filter(a => tags(a).includes('gem-converted')).length !== 160) err('Toiler Affinities were not regenerated from canonical gems only.');
for (const s of core.filter(d => d.type === 'synapsearm')) if (Number(s.system?.gemSlots || 0) !== 0 || Number(s.system?.synapsearm?.railSlots || s.system?.railSlots || 0) <= 0) err(`${s.name}: invalid synapsearm rail/gem slot shape.`);
const gemSocketSource = fs.readFileSync('module/services/gem-socket-manager.mjs', 'utf8');
if (!gemSocketSource.includes('if (!activeHost) continue;')) err('Socket effects must skip inactive hosts.');
if (!gemSocketSource.includes('gem-socket-action')) err('Socket effects must generate contextual action records.');
const sheetSource = fs.readFileSync('module/sheets/actor-sheet.mjs', 'utf8');
if (!sheetSource.includes('!isInstalledComponent(i)')) err('Installed Loader upgrades must be hidden from normal inventory lists.');

// 0.10.92 persistent approvals, socketing, and workflow regression simulations.
const chatWorkflowSource92 = fs.readFileSync('module/services/chat-workflow-service.mjs', 'utf8');
if (!chatWorkflowSource92.includes('renderChatMessageHTML') || !chatWorkflowSource92.includes('registerAction')) err('Central V14 chat workflow service missing renderChatMessageHTML/registerAction.');
for (const action of ['resolveDefense','approveOracleManifestation','rejectOracleManifestation','approvePsychshowUpgrade','rejectPsychshowUpgrade','createCraftingDraft','refreshGemSockets']) if (!systemSource91.includes(action)) err(`Central workflow action not registered: ${action}.`);
if (!actorSource91.includes('resolvePersistentApprovalForItem')) err('Item approval/rejection must update actor persistent request state.');
const itemSheetSource92 = fs.readFileSync('module/sheets/item-sheet.mjs', 'utf8');
if (!itemSheetSource92.includes("resolvePersistentApprovalForItem?.(this.item, 'approved'") || !itemSheetSource92.includes("resolvePersistentApprovalForItem?.(this.item, 'rejected'")) err('Item sheet approve/reject buttons do not resolve persistent requests.');
const psy92 = readJson('compendium-source/psy-powers.json');
const allowedAttr92 = new Set(['mind','power','resistance','precision','tact','', 'n/a', 'na', 'none', 'wm adjudicated']);
for (const d of psy92) {
  const s = d.system ?? {};
  for (const [sourceName, source] of [['automation', s.automation ?? {}], ['combatProfile', s.combatProfile ?? {}]]) for (const field of ['rollAttribute','linkedAttribute','opposedAttribute','saveAttribute','saveResistType']) {
    const value = String(source[field] ?? '').toLowerCase();
    if (!allowedAttr92.has(value)) err(`${d.name}: non-core automation-facing ${sourceName}.${field} = ${source[field]}`);
  }
  const tags92 = (s.choiceTags ?? []).map(t => String(t).toLowerCase());
  const isTemplate92 = tags92.includes('template') || tags92.includes('reference-only') || /template/i.test(d.name);
  if (!isTemplate92 && (!s.psyCardSchemaVersion || !s.psyCard?.failureOrBackfireNote || !s.psyCard?.difficulty)) err(`${d.name}: missing psyCard schema metadata.`);
}
if (psy92.filter(d => (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('suggested-expansion')).length < 6) err('At least 6 suggested expansion psy powers are required.');
const mantled92 = byName.get('Mantled');
if (!(mantled92?.system?.grants?.choices ?? []).some(c => c.category === 'mantledSuitGem' && c.attachToItemName === 'Basic Star Metal Alloy Suit')) err('Mantled starting suit gem choice missing.');
const lairdWand92 = (byName.get('Lairds')?.system?.grants?.choices ?? []).find(c => c.category === 'lairdWandGem');
if (!lairdWand92 || lairdWand92.grantSystem?.active !== false || lairdWand92.grantSystem?.activeSocketedEffects !== false) err('Laird wand gem must be installed inactive until readied.');
for (const g of core.filter(d => d.type === 'gem')) if (!g.system?.contextualGemEffects?.loaderFrameUpgrade?.suggestedEffect) err(`${g.name}: loaderFrameUpgrade context missing.`);
if (!gemSocketSource.includes('loaderFrameUpgrade')) err('Gem socket manager missing loaderFrameUpgrade context.');
if (!actorSource91.includes('prevents a socketed gem from contributing once as an item')) err('Socketed gems can still double count corruption/power.');
if (!systemSource91.includes('validateCraftingPlan') || !systemSource91.includes('Remove or reduce the consumed materials')) err('Crafting validation/removal note missing.');



// 0.10.93 language/vendor simulations.
const languageServiceSource93 = fs.readFileSync('module/services/language-chat-service.mjs', 'utf8');
const vendorServiceSource93 = fs.readFileSync('module/services/settlement-vendor-service.mjs', 'utf8');
if (!languageServiceSource93.includes('DEFAULT_LANGUAGE_REGISTRY') || !languageServiceSource93.includes('font') || !languageServiceSource93.includes('cipherText')) err('Language-chat registry/font/cipher implementation missing.');
if (!systemSource91.includes('game.crichtonis = foundry.utils.mergeObject') || !systemSource91.includes('ui: {') || !systemSource91.includes('configureLanguages') || !systemSource91.includes('configureSettlementVendors')) err('GM helper functions for language/vendor settings missing.');
if (!vendorServiceSource93.includes('Settlement Vendors') || !vendorServiceSource93.includes('addVendor') || !vendorServiceSource93.includes('vendorList')) err('Settlement journal vendor implementation missing.');
const modelSource93 = fs.readFileSync('module/data/models.mjs', 'utf8');
if (!modelSource93.includes('normalizeVendorData') || !modelSource93.includes('vendor: new fields.ObjectField')) err('NPC vendor data fields missing from actor model.');
const itemSheet93 = fs.readFileSync('templates/item/item-sheet.hbs', 'utf8');
if (!itemSheet93.includes('Base Value TC') || !itemSheet93.includes('system.economy.currenciesAccepted')) err('Item pricing/scarcity sheet fields missing.');
for (const d of readJson('compendium-source/languages-reference.json').filter(d => d.type === 'language')) if (!d.system?.chatFont || !d.system?.chatCipher) err(`${d.name}: missing assigned Foundry-safe chat font/cipher.`);



// 0.10.95 companion/vehicle simulations.
const systemJson95 = readJson('system.json');
if (!systemJson95.documentTypes?.Actor?.companion || !systemJson95.documentTypes?.Actor?.vehicle) err('system.json must expose companion and vehicle actor types.');
const controlledAssetSource95 = fs.readFileSync('module/services/controlled-asset-service.mjs', 'utf8');
const companionTemplate95 = fs.readFileSync('templates/actor/companion-sheet.hbs', 'utf8');
const vehicleTemplate95 = fs.readFileSync('templates/actor/vehicle-sheet.hbs', 'utf8');
const mountsVehicles95 = readJson('compendium-source/mounts-vehicles.json');
if (!systemSource91.includes('CrichtonisControlledAssetService') || !systemSource91.includes("types: ['companion']") || !systemSource91.includes("types: ['vehicle']")) err('Companion/vehicle actor sheets and controlled asset service not registered.');
if (!controlledAssetSource95.includes('ensureControlledActorForItem') || !controlledAssetSource95.includes('controlledKindForItem')) err('Controlled asset service cannot create linked actor sheets.');
if (!sheetSource.includes('controlledAssetRows') || !sheetSource.includes('cric-open-controlled-asset') || !sheetSource.includes('cric-sync-controlled-assets')) err('Actor sheet missing controlled companion/vehicle UI.');
if (!sheetSource.includes('sheetTabs') || !sheetSource.includes('hasCompanionsOrVehicles')) err('Conditional sheet tabs for companions/vehicles missing.');
const cargoPartial95 = fs.readFileSync('templates/actor/partials/asset-cargo-panel.hbs', 'utf8');
if (!companionTemplate95.includes('Open Owner') || !companionTemplate95.includes('subtype-template') || !`${companionTemplate95}
${cargoPartial95}`.includes('Cargo & Containers')) err('Companion sheet missing subtype/cargo/owner controls.');
if (!vehicleTemplate95.includes('Open Owner') || !vehicleTemplate95.includes('Crew & Handling') || !vehicleTemplate95.includes('Systems / Fuel / Gem Core') || !`${vehicleTemplate95}
${cargoPartial95}`.includes('Cargo & Containers')) err('Vehicle sheet missing cargo/owner/crew/system controls.');
if (!controlledAssetSource95.includes('repairControlledAssetRegistry') || !controlledAssetSource95.includes('syncCargoBetweenItemAndActor') || !controlledAssetSource95.includes('Player Assets') || !controlledAssetSource95.includes('openRegistryDashboard')) err('Controlled asset registry/cargo/folder/dashboard helpers missing.');
if (!companionTemplate95.includes('data-tab="token"') || !vehicleTemplate95.includes('data-tab="token"')) err('Companion/vehicle Scene / Token tabs missing.');
for (const d of mountsVehicles95.filter(d => ['mount','vehicle'].includes(d.type))) {
  const ca = d.system?.controlledAsset;
  if (!ca?.enabled || !ca?.kind || !ca?.actorTemplate?.type || !ca?.actorTemplate?.attributes) err(`${d.name}: missing controlledAsset actor template metadata.`);
  if (/Thunderhorse|Aether Glider|Loader Frame|Motorbike/i.test(d.name) && ca.kind !== 'vehicle') err(`${d.name}: should create vehicle controlled actor.`);
}
if (!mountsVehicles95.some(d => ['mount','vehicle'].includes(d.type))) err('No mount/vehicle compendium records available for controlled asset linking.');

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Crichtonis headless creation simulation passed.');
