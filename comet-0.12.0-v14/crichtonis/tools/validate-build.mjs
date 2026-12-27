import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd());
const errors = [];
const badTags = new Set(['', 'n-a', 'n/a', 'na', 'none', 'null', 'undefined']);
const tagKeys = new Set(['choiceTags', 'tags', 'keywords', 'creationPromptTypes', 'preferredTags', 'requiredTags', 'excludedTags', 'includedTags']);
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const sourceDir = path.join(root, 'compendium-source');
const packsDir = path.join(root, 'packs');

function walk(value, fn, trail = []) {
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, fn, trail.concat(i)));
  else if (value && typeof value === 'object') {
    fn(value, trail);
    for (const [k, v] of Object.entries(value)) walk(v, fn, trail.concat(k));
  }
}

const uuidIndex = new Set();
const sourceFiles = fs.readdirSync(sourceDir).filter(f => f.endsWith('.json')).sort();
const textExts = new Set(['.mjs', '.hbs', '.css', '.json']);
function walkFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full);
    else if (textExts.has(path.extname(entry.name))) {
      const buffer = fs.readFileSync(full);
      for (let i = 0; i < buffer.length; i++) {
        const b = buffer[i];
        if (b < 32 && b !== 9 && b !== 10 && b !== 13) {
          errors.push(`${path.relative(root, full)}: unexpected ASCII control character 0x${b.toString(16).padStart(2, '0')} at byte ${i}`);
          break;
        }
      }
    }
  }
}
walkFiles(root);

// Runtime behavior source guards for 0.10.85 creation fixes.
const actorSource = fs.readFileSync(path.join(root, 'module', 'documents', 'actor.mjs'), 'utf8');
const wizardSource = fs.readFileSync(path.join(root, 'module', 'sheets', 'creation-wizard.mjs'), 'utf8');
const sheetSource = fs.readFileSync(path.join(root, 'module', 'sheets', 'actor-sheet.mjs'), 'utf8');
const mainSource = fs.readFileSync(path.join(root, 'crichtonis.mjs'), 'utf8');
if (!actorSource.includes('data-language-root') || !actorSource.includes('cric-language-choice-select')) errors.push('actor.mjs must render language choice options with data-language-root and cric-language-choice-select for live duplicate disabling.');
if (!actorSource.includes('Apply non-mutant Tact limit') || !actorSource.includes('Chaser Tact with non-mutants is limited to 3') || !actorSource.includes('Gnode Tact is treated as 2')) errors.push('actor.mjs must support Chaser/Gnode non-mutant Tact roll-time caps and warnings.');
if (!actorSource.includes('Non-Squamch Tact cap') || !actorSource.includes('Squamch Tact with Non-Squamch is limited to 5')) errors.push('actor.mjs must support Squamch Non-Squamch Tact prompt/cap.');
if (!actorSource.includes('non-Toiler Tact cap') || !actorSource.includes('Apply non-Toiler Tact cap')) errors.push('actor.mjs must support Toiler non-Toiler ambiguous-context prompt/manual override.');
if (!actorSource.includes('optionalApprovalRequests') || !actorSource.includes('requests WM approval')) errors.push('actor.mjs must support WM approval requests for optional selections.');
if (!actorSource.includes('creationSearchableScope') || !actorSource.includes('creationScopeAllowedForChoice')) errors.push('actor.mjs must support creationSearchableScope selector filtering.');
if (!actorSource.includes('syncDerivedLanguages') || !mainSource.includes('syncDerivedLanguages')) errors.push('derived language sync must be implemented and hooked.');
if (!wizardSource.includes('contextualFreeStatNote')) errors.push('creation wizard must expose contextual free-stat explanation note.');
if (!actorSource.includes('loaderFrameUpgrade') || !actorSource.includes('installedUpgrades') || !actorSource.includes('recordInstalledUpgradeOnParent')) errors.push('actor.mjs must support loaderFrameUpgrade links stored on Loader Frame installedUpgrades.');
if (!sheetSource.includes('knownLanguageNames')) errors.push('actor sheet must use owned language items as the displayed language source.');


for (const file of sourceFiles) {
  const source = readJson(path.join(sourceDir, file));
  if (!Array.isArray(source)) errors.push(`${file}: source is not an array`);
  const seenIds = new Set();
  for (const doc of Array.isArray(source) ? source : []) {
    if (!doc._id) errors.push(`${file}:${doc.name ?? '<unnamed>'}: missing _id`);
    if (doc._id && seenIds.has(doc._id)) errors.push(`${file}: duplicate _id ${doc._id}`);
    seenIds.add(doc._id);
    if (!doc.name || /^Unnamed\b/i.test(doc.name)) errors.push(`${file}: unnamed document id=${doc._id ?? ''}`);
    const pack = `crichtonis-${file.replace(/\.json$/, '')}`;
    if (doc._id) uuidIndex.add(`Compendium.crichtonis.${pack}.${doc._id}`);
    const sys = doc.system ?? {};
    if (!sys.creationSearchableScope) errors.push(`${file}:${doc.name}: missing system.creationSearchableScope`);
    if (doc.type === 'gem' && (!sys.gemEffectSummary || !sys.contextualGemEffects?.toolUse || !sys.contextualGemEffects?.weaponArmorSocket || !sys.contextualGemEffects?.vehicleMechSocket || !sys.contextualGemEffects?.augmentationSocket || !sys.contextualGemEffects?.toilerAffinityUse)) errors.push(`${file}:${doc.name}: gem missing contextual effect table entries`);
    if (doc.grants && sys.grants && JSON.stringify(doc.grants) !== JSON.stringify(sys.grants)) errors.push(`${file}:${doc.name}: top-level grants differs from system.grants; system.grants is canonical`);
    const nameMarker = `${doc.name ?? ''} ${sys.category ?? ''} ${sys.subtype ?? ''} ${sys.itemClass ?? ''}`;
    if (/\b(template|reference template|placeholder)\b/i.test(nameMarker) && sys.creationSearchable !== false) errors.push(`${file}:${doc.name}: template/reference doc is still creationSearchable`);
    if (sys.referenceOnly === true && sys.creationSearchable !== false) errors.push(`${file}:${doc.name}: referenceOnly doc must set creationSearchable=false`);
    const scopeTags = (sys.choiceTags ?? []).map(t => String(t).toLowerCase().trim());
    const scopedReferenceTags = new Set(['kit-reference', 'reference-only', 'reference-template', 'template', 'placeholder', 'classification-reference', 'action-classification-reference-only']);
    if ((sys.referenceOnly === true || scopeTags.some(t => scopedReferenceTags.has(t))) && !['fixedGrantOnly','kitTargetOnly','gmReferenceOnly'].includes(sys.creationSearchableScope)) errors.push(`${file}:${doc.name}: reference/kit-target docs must use explicit non-general creationSearchableScope`);
    if (['Clean Rations', 'Purified Water'].includes(doc.name) && doc.type !== 'consumable' && sys.creationSearchable !== false) errors.push(`${file}:${doc.name}: must not be creation-searchable as non-consumable`);
    if (doc.name === 'Packs of Water Purification Tablets' && doc.type !== 'consumable' && sys.creationSearchable !== false) errors.push(`${file}:${doc.name}: water purification tablet pack reference must not be creation-searchable as gear`);
    const docTags = (sys.choiceTags ?? []).map(t => String(t).toLowerCase());
    if (doc.type === 'action' && (sys.referenceOnly === true || docTags.some(t => /reference-only|action-classification-reference-only/.test(t))) && sys.creationSearchable !== false) errors.push(`${file}:${doc.name}: reference-only action must not be creation-searchable`);
    if (doc.type === 'synapsearm') {
      const mk = String(sys.synapsearm?.mkVersion || '').toUpperCase().trim();
      if (!['MK1', 'MK2'].includes(mk)) errors.push(`${file}:${doc.name}: synapsearm must have explicit system.synapsearm.mkVersion of MK1 or MK2`);
    }
    if (doc.type === 'language' && ['Beast'].includes(doc.name) && sys.gmApprovalRequired !== true) errors.push(`${file}:${doc.name}: optional/non-core language must require GM/Assistant approval`);
    if (doc.type === 'language' && /01001100/.test(doc.name) && sys.gmApprovalRequired !== true) errors.push(`${file}:${doc.name}: machine/binary language must require GM/Assistant approval`);
  }
  walk(source, (obj, trail) => {
    for (const [k, v] of Object.entries(obj)) {
      if (tagKeys.has(k) && Array.isArray(v)) {
        for (const tag of v) if (badTags.has(String(tag ?? '').trim().toLowerCase().replaceAll('_', '-'))) errors.push(`${file}:${trail.concat(k).join('.')}: bad tag ${tag}`);
      }
    }
  });

  const packPath = path.join(packsDir, `crichtonis-${file.replace(/\.json$/, '')}`);
  if (!fs.existsSync(packPath) || !fs.statSync(packPath).isDirectory() || !fs.existsSync(path.join(packPath, 'CURRENT'))) errors.push(`${file}: missing native LevelDB pack ${path.basename(packPath)}`);
}

const origins = readJson(path.join(sourceDir, 'origins.json'));
for (const origin of origins) {
  const grants = origin.system?.grants ?? {};
  for (const item of grants.items ?? []) {
    if (!item.uuid) errors.push(`origins:${origin.name}: fixed grant lacks uuid: ${item.name}`);
    else if (!uuidIndex.has(item.uuid)) errors.push(`origins:${origin.name}: fixed grant uuid does not resolve: ${item.name} -> ${item.uuid}`);
  }
  const sigs = new Map();
  for (const choice of grants.choices ?? []) {
    if (/\b(specie|societie)\s+Kit\b/i.test(choice.source ?? '')) errors.push(`origins:${origin.name}: typo source label ${choice.source}`);
    const sig = [String(choice.source ?? '').trim().toLowerCase(), String(choice.category ?? '').trim().toLowerCase(), Number(choice.quantity || 1), (choice.allowedTypes ?? []).map(t => String(t).trim().toLowerCase()).sort().join('|')].join('::');
    if (sigs.has(sig)) errors.push(`origins:${origin.name}: duplicate choice prompt (${sigs.get(sig)} / ${choice.text})`);
    sigs.set(sig, choice.text ?? 'choice');
  }
}


const originByName = new Map(origins.map(o => [o.name, o]));
const langGrantName = l => typeof l === 'object' ? String(l.name || '') : String(l || '');
for (const origin of origins) {
  for (const languageGrant of origin.system?.grants?.languages ?? []) {
    if (langGrantName(languageGrant) === 'Kings') errors.push(`origins:${origin.name}: fixed language grants must use Ancient Kings or Modern Kings, not legacy Kings`);
  }
}
const chasers = originByName.get('Chasers');
if (Number(chasers?.system?.grants?.attributeCaps?.tact ?? -1) >= 0) errors.push('origins:Chasers must not have a global Tact cap; use conditional non-mutant cap.');
const historian = originByName.get('Historian of the Before');
if (!(historian?.system?.grants?.choices ?? []).some(c => c.requireReadableOrWritable === true && String(c.type) === 'written_language')) errors.push('origins:Historian written language choice must require readable/writeable language fields.');
const lifters = originByName.get('Lifters');
const loaderChoice = (lifters?.system?.grants?.choices ?? []).find(c => String(c.category).toLowerCase() === 'loaderframeupgrade');
if (!loaderChoice || Number(loaderChoice.minQuantity) !== 1 || Number(loaderChoice.quantity) !== 2 || (loaderChoice.allowedTypes ?? []).includes('mount') || (loaderChoice.allowedTypes ?? []).includes('vehicle')) errors.push('origins:Lifters must use loaderFrameUpgrade with 1-2 selections and no mount/vehicle allowed types.');

const equipment = readJson(path.join(root, 'data', 'equipment.json'));
const coreDocs = readJson(path.join(sourceDir, 'core-equipment.json'));
for (const doc of coreDocs) {
  const sys = doc.system ?? {};
  const tags = (sys.choiceTags ?? []).map(t => String(t).toLowerCase());
  if (tags.includes('prime-ones-kit') && sys.creationSearchable !== false) errors.push(`core-equipment:${doc.name}: Prime Ones kit records must not be globally creation-searchable`);
}
const equipmentChecks = [['feats', 'feats.json'], ['psyPowers', 'psy-powers.json'], ['mountsVehicles', 'mounts-vehicles.json'], ['coreEquipment', 'core-equipment.json'], ['gems', 'gems.json'], ['augmentations', 'augmentations.json']];
for (const [key, file] of equipmentChecks) {
  const source = readJson(path.join(sourceDir, file));
  if ((equipment[key] ?? []).length !== source.length) errors.push(`data/equipment.json ${key} count ${(equipment[key] ?? []).length} !== ${file} ${source.length}`);
}



// 0.10.91 semantic runtime validation.
const CORE_ATTRS_091 = new Set(['mind','power','resistance','precision','tact','']);
for (const file of fs.readdirSync(sourceDir).filter(f => f.endsWith('.json'))) {
  const docs = readJson(path.join(sourceDir, file));
  for (const doc of docs) {
    const sys = doc.system ?? {};
    const attrs = [sys.rollAttribute, sys.attribute, sys.automation?.rollAttribute, sys.combatProfile?.rollAttribute, sys.activation?.rollAttribute].filter(v => v !== undefined);
    for (const attr of attrs) if (!CORE_ATTRS_091.has(String(attr || '').toLowerCase())) errors.push(`${file}:${doc.name}: non-core roll attribute ${attr}`);
    const arrayFields = ['embeddedGems','installedUpgrades','socketedGemDetails','socketedGemEffects'];
    for (const field of arrayFields) {
      const arr = sys[field];
      if (Array.isArray(arr)) for (const v of arr) if (typeof v === 'string' && /^\s*(?:n\/?a|none|null|undefined|0(?:\.0)?|-)\s*$/i.test(v)) errors.push(`${file}:${doc.name}: placeholder value ${v} in system.${field}`);
    }
    if (doc.type === 'toilerAffinity' && typeof sys.tier !== 'number') errors.push(`${file}:${doc.name}: Toiler Affinity system.tier must be numeric`);
    if ((sys.approvalStatus === 'pending' || sys.creationPendingApproval === true) && sys.disabled !== true) errors.push(`${file}:${doc.name}: pending item must be disabled`);
  }
}


// 0.10.93 language/vendor checks
const languageServiceSource93 = fs.existsSync(path.join(root, 'module', 'services', 'language-chat-service.mjs')) ? fs.readFileSync(path.join(root, 'module', 'services', 'language-chat-service.mjs'), 'utf8') : '';
const vendorServiceSource93 = fs.existsSync(path.join(root, 'module', 'services', 'settlement-vendor-service.mjs')) ? fs.readFileSync(path.join(root, 'module', 'services', 'settlement-vendor-service.mjs'), 'utf8') : '';
if (!languageServiceSource93.includes('languageRegistry') || !languageServiceSource93.includes('renderChatMessageHTML') || !languageServiceSource93.includes('chatMessage')) errors.push('0.10.93: native language chat service/settings are missing.');
if (!mainSource.includes('CrichtonisLanguageChatService.registerSettings') || !mainSource.includes('CrichtonisLanguageChatService.register();')) errors.push('0.10.93: language chat service must be registered from crichtonis.mjs.');
if (!vendorServiceSource93.includes('settlementVendorsEnabled') || !vendorServiceSource93.includes('vendorList') || !vendorServiceSource93.includes('renderJournal')) errors.push('0.10.93: settlement vendor journal service/settings are missing.');
if (!mainSource.includes('CrichtonisSettlementVendorService.registerSettings') || !mainSource.includes('CrichtonisSettlementVendorService.register();')) errors.push('0.10.93: settlement vendor service must be registered from crichtonis.mjs.');
if (!sheetSource.includes('system.vendor.enabled') || !sheetSource.includes('cric-link-vendor-settlement')) errors.push('0.10.93: actor sheet must expose vendor actor controls.');
const npcTemplate93 = fs.readFileSync(path.join(root, 'templates', 'actor', 'npc-sheet.hbs'), 'utf8');
const vendorPartial93 = fs.existsSync(path.join(root, 'templates', 'actor', 'partials', 'vendor-stock-services.hbs')) ? fs.readFileSync(path.join(root, 'templates', 'actor', 'partials', 'vendor-stock-services.hbs'), 'utf8') : '';
const npcVendorUi93 = `${npcTemplate93}
${vendorPartial93}`;
if (!npcVendorUi93.includes('Vendor / Settlement Shop') || !npcVendorUi93.includes('system.vendor.servicesText')) errors.push('0.10.93: NPC sheet missing vendor/shop layout.');
const itemTemplate93 = fs.readFileSync(path.join(root, 'templates', 'item', 'item-sheet.hbs'), 'utf8');
if (!itemTemplate93.includes('Shop / Economy Metadata') || !itemTemplate93.includes('system.economy.scarcityTags')) errors.push('0.10.93: item sheet missing shop/economy metadata fields.');
const languageDocs93 = readJson(path.join(sourceDir, 'languages-reference.json'));
for (const lang of languageDocs93.filter(d => d.type === 'language')) {
  if (!lang.system?.chatFont || !lang.system?.chatCipher) errors.push(`0.10.93: language ${lang.name} missing chatFont/chatCipher.`);
}

// 0.10.94 static/runtime regression guards.
const languageServiceSource94 = fs.readFileSync(path.join(root, 'module', 'services', 'language-chat-service.mjs'), 'utf8');
const settlementServiceSource94 = fs.readFileSync(path.join(root, 'module', 'services', 'settlement-vendor-service.mjs'), 'utf8');
if (!mainSource.includes('game.crichtonis = foundry.utils.mergeObject') || !mainSource.includes('ui: {') || !mainSource.includes('configureLanguages')) errors.push('0.10.94: public helpers must live under game.crichtonis.ui.');
if (languageServiceSource94.includes('originalPlainText') || languageServiceSource94.includes('plaintext')) errors.push('0.10.94: language chat must not store public plaintext flags.');
if (!languageServiceSource94.includes('splitTranslation:true') || !languageServiceSource94.includes('whisper:recipients') || !languageServiceSource94.includes('actorKnowsLanguage')) errors.push('0.10.94: split-message language model and known-language filtering are missing.');
if (!languageServiceSource94.includes('submitWorldSettingsRequest')) errors.push('0.10.94: Assistant GM language settings request path missing.');
if (!settlementServiceSource94.includes('markSettlement') || !settlementServiceSource94.includes('if(!data.enabled)') || !settlementServiceSource94.includes('reconcileSettlementVendors')) errors.push('0.10.94: settlement-only journal mode and reconciliation service missing.');
if (!npcVendorUi93.includes('cric-vendor-focused-sheet') || !npcVendorUi93.includes('Restricted / Black Market Stock')) errors.push('0.10.94: focused vendor sheet mode and restricted stock UI missing.');
if (!fs.existsSync(path.join(sourceDir, 'gems.json'))) errors.push('0.10.94: compendium-source/gems.json missing.');
if (!fs.existsSync(path.join(root, 'data', 'gem-context-fixtures.json'))) errors.push('0.10.94: gem context fixture table missing.');
if (!fs.existsSync(path.join(root, 'module', 'services', 'approval-service.mjs')) || !mainSource.includes('CrichtonisApprovalService.register')) errors.push('0.10.94: central approval service must exist and register.');
if (!fs.existsSync(path.join(root, 'module', 'services', 'crafting-workflow-validator.mjs'))) errors.push('0.10.94: named crafting workflow validator missing.');
if (!fs.existsSync(path.join(root, 'module', 'services', 'barter-engine.mjs'))) errors.push('0.10.94: barter engine helper missing.');
const adversaries94 = readJson(path.join(sourceDir, 'adversaries.json'));
const exampleVendorDocs = fs.existsSync(path.join(root, 'compendium-source/example-vendors.json')) ? readJson('compendium-source/example-vendors.json') : adversaries94.filter(d => d.flags?.crichtonis?.folderName === 'Example Vendors');
const exampleVendorCount = exampleVendorDocs.filter(d => d.system?.vendor?.enabled === true).length;
if (exampleVendorCount < 6) errors.push(`0.10.98: expected at least 6 Example Vendors, found ${exampleVendorCount}.`);
for (const rel of ['assets/icons/defaults/player-characters/player_characters.svg','assets/icons/defaults/vendors/vendors.svg','assets/icons/defaults/feature-icons/feature_icons.svg']) if (!fs.existsSync(path.join(root, rel))) errors.push(`0.10.94: missing default icon placeholder ${rel}`);
for (const rel of ['LIVE_SMOKE_TEST_0.10.94.md','ACTOR_VERTICAL_TABS_RECOMMENDATION_0.10.94.md','BARTER_ENGINE_DESIGN_0.10.94.md','BUILD_HOTFIX_0.10.94.md']) if (!fs.existsSync(path.join(root, rel))) errors.push(`0.10.94: missing doc ${rel}`);


// 0.10.95 companion/vehicle controlled asset checks.
const controlledAssetSource95 = fs.existsSync(path.join(root, 'module', 'services', 'controlled-asset-service.mjs')) ? fs.readFileSync(path.join(root, 'module', 'services', 'controlled-asset-service.mjs'), 'utf8') : '';
const modelSource95 = fs.readFileSync(path.join(root, 'module', 'data', 'models.mjs'), 'utf8');
const companionTemplate95 = fs.existsSync(path.join(root, 'templates', 'actor', 'companion-sheet.hbs')) ? fs.readFileSync(path.join(root, 'templates', 'actor', 'companion-sheet.hbs'), 'utf8') : '';
const vehicleTemplate95 = fs.existsSync(path.join(root, 'templates', 'actor', 'vehicle-sheet.hbs')) ? fs.readFileSync(path.join(root, 'templates', 'actor', 'vehicle-sheet.hbs'), 'utf8') : '';
const system95 = readJson(path.join(root, 'system.json'));
if (!system95.documentTypes?.Actor?.companion || !system95.documentTypes?.Actor?.vehicle) errors.push('0.10.95: system.json must declare companion and vehicle actor document types.');
if (!modelSource95.includes('CrichtonisCompanionData') || !modelSource95.includes('CrichtonisVehicleActorData') || !modelSource95.includes('defineAssetActorSchema')) errors.push('0.10.95: companion/vehicle actor data models and asset schema missing.');
if (!modelSource95.includes('defineControlledAssetItemSchema') || !modelSource95.includes('controlledAsset: defineControlledAssetItemSchema()')) errors.push('0.10.95: item controlledAsset link schema missing.');
if (!mainSource.includes('CrichtonisControlledAssetService') || !mainSource.includes("types: ['companion']") || !mainSource.includes("types: ['vehicle']")) errors.push('0.10.95: companion/vehicle sheets and controlled asset service must be registered in crichtonis.mjs.');
if (!controlledAssetSource95.includes('ensureControlledActorForItem') || !controlledAssetSource95.includes('syncControlledActorOwnership') || !controlledAssetSource95.includes('controlledKindForItem')) errors.push('0.10.95: controlled asset service missing create/open/sync helpers.');
if (!sheetSource.includes('controlledAssetRows') || !sheetSource.includes('cric-open-controlled-asset') || !sheetSource.includes('cric-create-controlled-asset') || !sheetSource.includes('hasCompanionsOrVehicles')) errors.push('0.10.95: actor sheet missing linked companion/vehicle rows and controls.');
if (!sheetSource.includes('sheetTabs') || !sheetSource.includes('hasPsyOrMutations') || !sheetSource.includes('hasGemsOrSockets')) errors.push('0.10.95: actor sheet must build conditional tab navigation from actor/item state.');
if (!companionTemplate95.includes('system.asset.ownerActorName') || !companionTemplate95.includes('cric-open-owner-actor') || !companionTemplate95.includes('subtype-template') || !companionTemplate95.includes('Gems / Bond')) errors.push('0.10.95/0.10.96: companion sheet template missing owner/subtype/gem controls.');
const cargoPartial95 = fs.existsSync(path.join(root, 'templates', 'actor', 'partials', 'asset-cargo-panel.hbs')) ? fs.readFileSync(path.join(root, 'templates', 'actor', 'partials', 'asset-cargo-panel.hbs'), 'utf8') : '';
if (!`${vehicleTemplate95}
${cargoPartial95}`.includes('Cargo & Containers') || !vehicleTemplate95.includes('system.vehicle.vehicleType') || !vehicleTemplate95.includes('cric-open-owner-actor') || !vehicleTemplate95.includes('Crew & Handling') || !vehicleTemplate95.includes('Systems / Fuel / Gem Core')) errors.push('0.10.95/0.10.96: vehicle sheet template missing owner/cargo/crew/system controls.');
for (const rel of ['BUILD_HOTFIX_0.10.95.md','LIVE_SMOKE_TEST_0.10.95.md']) if (!fs.existsSync(path.join(root, rel))) errors.push(`0.10.95: missing doc ${rel}`);

// 0.10.96 sheet/UI regression checks.
const partialDurability96 = path.join(root, 'templates', 'actor', 'partials', 'durability-conditions.hbs');
const partialCargo96 = path.join(root, 'templates', 'actor', 'partials', 'asset-cargo-panel.hbs');
const partialVendor96 = path.join(root, 'templates', 'actor', 'partials', 'vendor-stock-services.hbs');
for (const rel of [partialDurability96, partialCargo96, partialVendor96]) if (!fs.existsSync(rel)) errors.push(`0.10.96: missing shared sheet partial ${path.relative(root, rel)}`);
if (!sheetSource.includes('getSheetTabs(state = {})') || !sheetSource.includes('CrichtonisCompanionSheet') || !sheetSource.includes('CrichtonisVehicleSheet')) errors.push('0.10.96: each actor sheet class must provide a getSheetTabs method.');
if (!sheetSource.includes("id: 'psy'") || !sheetSource.includes("id: 'mutations'") || !sheetSource.includes("id: 'augments'") || !sheetSource.includes("id: 'gems'")) errors.push('0.10.96: build-profile tabs for psy/mutations/augments/gems missing.');
if (!sheetSource.includes('Animal / Beast') || !sheetSource.includes('Robot / Drone') || !sheetSource.includes('Golem / Magical Construct') || !sheetSource.includes('Bonded Mount') || !sheetSource.includes('Pack Animal')) errors.push('0.10.96: companion subtype template selector is incomplete.');
for (const tab of ['character-sheet','subtype-template','cargo','token','gems','damage','combat','notes']) if (!companionTemplate95.includes(`data-tab="${tab}"`)) errors.push(`0.10.96: companion template missing data-tab ${tab}.`);
for (const tab of ['character-sheet','crew-handling','cargo','token','systems','modules','damage','notes']) if (!vehicleTemplate95.includes(`data-tab="${tab}"`)) errors.push(`0.10.96: vehicle template missing data-tab ${tab}.`);
for (const field of ['system.vehicle.crew','system.vehicle.capacity','system.vehicle.terrain','system.vehicle.fuel','system.vehicle.moduleNotes','system.vehicle.conditionNotes']) if (!vehicleTemplate95.includes(field)) errors.push(`0.10.96: vehicle sheet missing field ${field}.`);
for (const field of ['system.bond','system.commandMode','system.carryingRole','system.tactics']) if (!companionTemplate95.includes(field)) errors.push(`0.10.96: companion sheet missing field ${field}.`);
if (npcTemplate93.includes('restrictedVendorItems')) errors.push('0.10.96: forbidden legacy variable restrictedVendorItems remains in NPC/vendor template.');
if (!npcTemplate93.includes('vendor-stock-services.hbs')) errors.push('0.10.96: NPC vendor UI must use the shared vendor stock/services partial.');
if (!controlledAssetSource95.includes('repairControlledAssetRegistry') || !controlledAssetSource95.includes('syncCargoBetweenItemAndActor') || !controlledAssetSource95.includes('ensureAssetFolder') || !controlledAssetSource95.includes('Player Assets') || !controlledAssetSource95.includes('openRegistryDashboard') || !mainSource.includes('openControlledAssetDashboard')) errors.push('0.10.96: controlled asset registry, bidirectional cargo sync, dashboard, or owner-based folders missing.');
const mountsVehicles96 = readJson(path.join(sourceDir, 'mounts-vehicles.json'));
for (const doc of mountsVehicles96.filter(d => ['mount','vehicle'].includes(d.type))) {
  const ca = doc.system?.controlledAsset;
  if (!ca?.enabled || !ca?.kind || !ca?.actorTemplate?.type || !ca?.actorTemplate?.attributes) errors.push(`0.10.96: ${doc.name} missing controlledAsset actorTemplate metadata.`);
  if (/Thunderhorse|Aether Glider|Loader Frame|Motorbike/i.test(doc.name) && ca.kind !== 'vehicle') errors.push(`0.10.96: ${doc.name} must classify as vehicle controlled asset.`);
}

// 0.10.99 manifest download/version guard
if ((system95.download || '').includes('0.10.') && !(system95.download || '').includes(system95.version)) errors.push('0.10.99: manifest download URL must be blank for test builds or match system version.');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Crichtonis build validation passed.');

// document shape checks 0.10.98
{ const sys=JSON.parse(fs.readFileSync('system.json','utf8')); for (const p of sys.packs||[]) { const src='compendium-source/'+p.name.replace(/^crichtonis-/,'')+'.json'; } }
