import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(process.cwd());
const errors = [];
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const origins = readJson(path.join(root, 'compendium-source', 'origins.json'));
const actorSource = fs.readFileSync(path.join(root, 'module', 'documents', 'actor.mjs'), 'utf8');
const byName = new Map(origins.map(o => [o.name, o]));
const stats = o => o?.system?.grants?.stats ?? {};
const grants = o => o?.system?.grants ?? {};
const choices = o => grants(o).choices ?? [];
const items = o => grants(o).items ?? [];
const langs = o => grants(o).languages ?? [];
const langName = l => typeof l === 'object' ? String(l.name || '') : String(l || '');
const langMode = l => typeof l === 'object' ? String(l.grantMode || '') : 'full';
const rules = o => `${(o?.system?.rules ?? []).join(' ')} ${(o?.system?.grants?.rules ?? []).join(' ')} ${o?.system?.notes ?? ''}`.toLowerCase();
const hasItem = (o, name, qty = null) => items(o).some(i => String(i.name || '').toLowerCase() === name.toLowerCase() && (qty == null || Number(i.quantity || 1) === qty));
function req(cond, msg) { if (!cond) errors.push(msg); }

const survivalists = byName.get('The Survivalists');
req(choices(survivalists).filter(c => String(c.category).toLowerCase() === 'feat').length === 1, 'Survivalists must have exactly one feat choice.');
req(choices(survivalists).some(c => c.source === 'Survivalists Society Kit' && String(c.category).toLowerCase() === 'feat'), 'Survivalists feat choice must use source label Survivalists Society Kit.');
req(choices(survivalists).some(c => /small tech or magic relic/i.test(c.text ?? '')), 'Survivalists missing small tech/magic relic choice.');
req(choices(survivalists).some(c => /survival gear/i.test(c.text ?? '')), 'Survivalists missing survival gear choice.');

const watchtower = byName.get('Watchtower Operator');
req(choices(watchtower).filter(c => String(c.category).toLowerCase() === 'gear').length === 1, 'Watchtower Operator must have exactly one gear choice.');
req(choices(watchtower).some(c => String(c.category).toLowerCase() === 'gear' && Number(c.quantity) === 3), 'Watchtower Operator gear choice must have quantity 3.');
req(hasItem(watchtower, 'Clean Rations', 3), 'Watchtower Operator must grant Clean Rations x3.');

const jacks = byName.get('Jacks');
req(choices(jacks).filter(c => /rebreather|dust mask/i.test(c.text ?? '')).length === 1, 'Jacks must have exactly one Rebreather/Dust Mask choice.');
req(hasItem(jacks, 'Clean Rations', 5), 'Jacks must grant Clean Rations x5.');
const mech = byName.get('Mech Therapists');
req(hasItem(mech, 'Clean Rations', 5), 'Mech Therapists must grant Clean Rations x5.');

const squamch = byName.get('Squamch');
req(Number(stats(squamch).tact || 0) === 0, 'Squamch must not grant +1 Tact.');
req(Number(stats(squamch).resistance || 0) === 3, 'Squamch must grant +3 Resistance.');
req(/tact with non-squamch limited to 5/.test(rules(squamch)), 'Squamch must include Non-Squamch Tact limit note.');

const insectoids = byName.get('Insectoids');
req(!langs(insectoids).some(l => langName(l).toLowerCase() === 'trade talk'), 'Insectoids must not automatically grant Trade Talk.');
req(/broken trade talk/.test(rules(insectoids)) && /one of a kind/.test(rules(insectoids)), 'Insectoids must mention Broken Trade Talk unlocked by One of a Kind.');

const spec = byName.get('Specialists');
req(!items(spec).some(i => i.type === 'synapsearm'), 'Specialists should choose a specific MK1 Synapsearm, not receive a fixed generic Synapsearm.');
req(choices(spec).some(c => String(c.category).toLowerCase() === 'synapsearm' && (c.requiredTags ?? []).map(t => String(t).toLowerCase()).includes('mk1')), 'Specialists must have a MK1 Synapsearm choice.');
req(/\+2 precision/.test(rules(spec)), 'Specialists must include +2 Precision while Synapsearm functional rule.');
const blender = byName.get('Blender');
req(/mk2/.test(rules(blender)) && /mk1/.test(rules(blender)), 'Blender must include MK1/MK2 conditional Synapsearm rule.');

const delver = byName.get('Starlight Delver');
req(Number(stats(delver).resistance || 0) === 2 && Number(stats(delver).precision || 0) === 2, 'Starlight Delver must grant +2 Resistance and +2 Precision.');
const wrangler = byName.get('Star Wranglers');
req(Number(stats(wrangler).resistance || 0) === 1 && Number(stats(wrangler).precision || 0) === 1 && /\+2 precision/.test(rules(wrangler)), 'Star Wranglers must be +1/+1 plus +2 companion-connected rule.');
for (const name of ['Aetheric Pilots','Tamers','Symbiants']) req(/separated/.test(rules(byName.get(name))) && /-2 tact/.test(rules(byName.get(name))), `${name} must include separated mount Tact penalty toggle rule.`);

const toilers = byName.get('Toilers');
const toilerChoices = choices(toilers).filter(c => String(c.category).toLowerCase() === 'toileraffinity');
req(toilerChoices.length === 1, 'Toiler must have exactly one Toiler Affinity starting choice.');
req(toilerChoices.some(c => (c.allowedTypes ?? []).includes('toilerAffinity') && !(c.allowedTypes ?? []).includes('gem') && (c.requiredTags ?? []).map(t => String(t).toLowerCase()).includes('tier-1') && (c.requiredTags ?? []).map(t => String(t).toLowerCase()).includes('base-affinity')), 'Toiler choice must show pre-built tier-1 base Toiler Affinities only.');
req(!/convert normal gem/i.test(`${toilers.system?.notes ?? ''} ${(toilers.system?.rules ?? []).join(' ')}`), 'Toiler origin must not keep normal-gem conversion wording.');
const affinities = readJson(path.join(root, 'compendium-source', 'toiler-affinities.json'));
const gemDerivedAffinities = affinities.filter(a => (a.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('gem-converted'));
const validGemCount = readJson(path.join(root, 'compendium-source', 'core-equipment.json')).filter(d => d.type === 'gem' && d.system?.creationSearchable !== false).length;
req(gemDerivedAffinities.length >= validGemCount, `Every valid gem should have a pre-built Toiler Affinity variant (${gemDerivedAffinities.length}/${validGemCount}).`);
for (const a of affinities) {
  const tier = Number(a.system?.affinity?.currentTier || 1);
  const expected = {1:3,2:2,3:1}[tier];
  req(Number(a.system?.affinity?.usesPerDay || 0) === expected, `${a.name}: tier ${tier} uses/day must be ${expected}.`);
  const tagList = (a.system?.choiceTags ?? []).map(t => String(t).toLowerCase());
  const isBase = tagList.includes('base-affinity');
  if (tier === 1 && isBase) req(a.system?.creationSearchable !== false, `${a.name}: tier-1 base Toiler affinities must be creation-searchable.`);
  if (tier === 1 && !isBase) req(a.system?.creationSearchable === false, `${a.name}: tier-1 non-base Toiler affinity variants must not be general creation choices.`);
  if (tier > 1) req(a.system?.creationSearchable === false, `${a.name}: tier ${tier} Toiler affinity must be advancement-only / not creation-searchable.`);
}
const prime = byName.get('The Prime Ones');
for (const name of ['Ancient Knowledge Archives','Security Drones','Self-Sustaining Hydroponic Systems','Surveillance Networks','Holographic Education Modules','Relic ID Card']) req(hasItem(prime, name), `Prime Ones missing ${name}.`);
req(/gm\/assistant approval/.test(rules(prime)), 'Prime Ones must require GM/Assistant approval.');

for (const origin of origins) {
  req(Number(origin.system?.grants?.resources?.rations || 0) === 0, `${origin.name}: rations must be item stacks, not resources.`);
  req(Number(origin.system?.grants?.resources?.water || 0) === 0, `${origin.name}: water must be item stacks, not resources.`);
}

const synapsearms = readJson(path.join(root, 'compendium-source', 'core-equipment.json')).filter(d => d.type === 'synapsearm');
req(synapsearms.filter(d => d.system?.synapsearm?.mkVersion === 'MK1' && d.system?.creationSearchable !== false).length >= 8, 'At least eight playable MK1 Synapsearms should be available for Specialist choices.');
req(synapsearms.filter(d => d.system?.synapsearm?.mkVersion === 'MK2' && d.system?.creationSearchable !== false).length >= 6, 'At least six playable MK2 Synapsearms should be available for Blender/loot use.');
for (const s of synapsearms) req(['MK1','MK2'].includes(String(s.system?.synapsearm?.mkVersion || '').toUpperCase()), `${s.name}: invalid mkVersion.`);

const langsData = readJson(path.join(root, 'compendium-source', 'languages-reference.json'));
for (const name of ['Trade Talk','Kings','Mystongue','Crystallin','Buzz','Squamch','Broken Trade Talk','Local Language (WM Generated)']) req(langsData.some(l => l.name === name && l.type === 'language'), `Language pack missing ${name}.`);
for (const l of langsData) {
  req(typeof l.system?.spoken === 'boolean', `${l.name}: language must define system.spoken.`);
  req(typeof l.system?.read === 'boolean', `${l.name}: language must define system.read.`);
  req(typeof l.system?.write === 'boolean', `${l.name}: language must define system.write.`);
}
req(langsData.some(l => l.name === 'Broken Trade Talk' && l.system?.creationSearchable === false && l.system?.spoken === true && l.system?.read === false && l.system?.write === false), 'Broken Trade Talk language item must exist as derived spoken-only/non-searchable language.');
req(langsData.some(l => l.name === 'Local Language (WM Generated)' && (l.system?.choiceTags ?? []).includes('local') && l.system?.creationSearchable !== false), 'Local Language template must be present and creation-searchable for WM-generated settlement languages.');
const liaison = byName.get('The Liaison');
req(choices(liaison).some(c => String(c.category).toLowerCase() === 'language' && Number(c.quantity) === 1 && (c.requiredTags ?? []).includes('ancient')), 'Liaison must choose 1 ancient language.');
req(choices(liaison).some(c => String(c.category).toLowerCase() === 'language' && Number(c.quantity) === 2 && (c.requiredTags ?? []).includes('modern')), 'Liaison must choose 2 modern languages.');
const statesmen = byName.get('Statesmen');
req(choices(statesmen).some(c => String(c.category).toLowerCase() === 'language' && Number(c.quantity) === 2 && (c.requiredTags ?? []).includes('ancient')), 'Statesmen must choose 2 ancient languages.');
req(choices(statesmen).some(c => String(c.category).toLowerCase() === 'language' && Number(c.quantity) === 1 && (c.requiredTags ?? []).includes('modern')), 'Statesmen must choose 1 modern language.');


const gnodes = byName.get('Gnodes');
req(choices(gnodes).filter(c => /damaged staff|wand|amulet|body-merged implant/i.test(c.text ?? '')).length === 1, 'Gnodes must have exactly one damaged source item choice.');
const lifters = byName.get('Lifters');
req(/lifter suit operational/.test(rules(lifters)) && /\+5 power/.test(rules(lifters)), 'Lifters must include Lifter Suit Operational +5 Power toggle rule.');
const courtier = byName.get('Courtier');
req(hasItem(courtier, 'Artistic Token'), 'Courtier must grant Artistic Token.');
const mechanic = byName.get('Mechanic');
req(choices(mechanic).some(c => /protective mechanic workwear/i.test(c.text ?? '') && (c.requiredTags ?? []).includes('protective') && (c.requiredTags ?? []).includes('mechanic') && (c.requiredTags ?? []).includes('workwear')), 'Mechanic must have a mundane protective mechanic workwear choice.');
for (const name of ['Mechanic','Sacred Alchemist','Spellbrand Illuminator']) req(/rule badge/.test(rules(byName.get(name))), `${name} must expose passive rule badge text.`);
for (const name of ['Gnodes','Lifters','Mantled','Starlight Delver','Stellar Scraper','Star Wranglers','Mechanic']) req((byName.get(name)?.system?.choiceTags ?? []).includes('toiler-allowed'), `${name} should be tagged toiler-allowed or reviewed.`);

const coreDocs = readJson(path.join(root, 'compendium-source', 'core-equipment.json'));
for (const name of ['Clean Rations','Purified Water']) req(!coreDocs.some(d => d.name === name && d.type !== 'consumable' && d.system?.creationSearchable !== false), `${name}: non-consumable copy must be absent or hidden.`);
const mountDocs = readJson(path.join(root, 'compendium-source', 'mounts-vehicles.json'));
req(mountDocs.some(d => d.name === 'Loader Frame' && (d.system?.choiceTags ?? []).includes('lifter-suit') && (d.system?.conditionalEffects ?? []).some(e => e.key === 'lifterSuitOperational' && Number(e.statDeltas?.power || 0) === 5)), 'Loader Frame must carry Lifter Suit Operational conditional effect metadata.');
req(coreDocs.some(d => d.name === 'Mechanic Work Apron' && (d.system?.choiceTags ?? []).includes('protective') && (d.system?.choiceTags ?? []).includes('mechanic') && (d.system?.choiceTags ?? []).includes('workwear')), 'Mechanic Work Apron must exist as mundane protective workwear.');


// 0.10.84 canon fidelity checks
for (const origin of origins) req(!origin.grants, `${origin.name}: top-level grants must be removed; use system.grants only.`);
const toilersCheck = byName.get('Toilers');
req(Number(grants(toilersCheck).attributeCaps?.tact ?? -1) < 0, 'Toilers must not have a global Tact cap.');
req(/tact with non-toilers limited to 3/.test(rules(toilersCheck)), 'Toilers must have conditional non-Toiler Tact limit note.');
req(choices(toilersCheck).some(c => String(c.category).toLowerCase() === 'toileraffinity' && (c.allowedTypes ?? []).length === 1 && (c.allowedTypes ?? [])[0] === 'toilerAffinity' && (c.requiredTags ?? []).includes('tier-1')), 'Toiler starting affinity choice must allow only tier-1 toilerAffinity records.');
const langNames = new Set(langsData.map(l => l.name));
req(langNames.has('Ancient Kings') && langNames.has('Modern Kings'), 'Ancient Kings and Modern Kings language variants must both exist.');
req(langsData.some(l => l.name === 'Kings' && l.system?.creationSearchable === false), 'Generic Kings base language should not be creation-searchable after splitting ancient/modern variants.');
req(langs(byName.get('Augmented Humans')).some(l => langName(l) === 'Modern Kings' && langMode(l) === 'spokenOnly') && langs(byName.get('Augmented Humans')).some(l => langName(l) === 'Trade Talk' && langMode(l) === 'spokenOnly'), 'Augmented Humans must receive spoken-only Modern Kings and Trade Talk.');
req(langs(byName.get('Robots')).some(l => langName(l) === 'Ancient Kings' && langMode(l) === 'speakRead'), 'Robots must receive speak/read Ancient Kings.');
req(langs(byName.get('Human Purists')).some(l => langName(l) === 'Ancient Kings'), 'Human Purists must receive Ancient Kings, not legacy Kings.');
req(!origins.some(o => langs(o).some(l => langName(l) === 'Kings')), 'Fixed origin grants should not use legacy Kings; use Ancient Kings or Modern Kings.');

for (const originName of ['The Liaison','Statesmen']) req(choices(byName.get(originName)).filter(c => String(c.category).toLowerCase() === 'language').every(c => c.grantMode === 'speakRead' && c.preventDuplicateWithinSource === true), `${originName}: language choices must use speakRead mode and prevent duplicates.`);
req(choices(byName.get('Humans')).some(c => String(c.category).toLowerCase() === 'language' && c.localLanguagePrompt === true), 'Humans settlement language choice must prompt for local language name.');
req(hasItem(byName.get('Rain Collector'), 'Water Purification Tablets', 2), 'Rain Collector must grant Water Purification Tablets x2 as consumables.');
req(!hasItem(byName.get('Rain Collector'), 'Packs of Water Purification Tablets'), 'Rain Collector must not grant gear/reference Packs of Water Purification Tablets.');
req(hasItem(byName.get('Historian of the Before'), 'Quill and Ink'), 'Historian of the Before must grant Quill and Ink.');
const actions = readJson(path.join(root, 'compendium-source', 'actions.json'));
req(actions.some(d => d.name === 'Augmented Companion Animal' && d.system?.referenceOnly === true && d.system?.creationSearchable === false), 'Augmented Companion Animal action must be referenceOnly and creationSearchable=false.');
const protectiveChoices = coreDocs.filter(d => (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('protective') && (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('mechanic') && (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('workwear') && (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('mundane') && d.system?.creationSearchable !== false);
req(protectiveChoices.length >= 5, `Mechanic protective workwear selector should have at least 5 mundane options, found ${protectiveChoices.length}.`);
const forbiddenProtective = protectiveChoices.filter(d => (d.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).some(t => ['star-metal','starmetal','tech','high-tech','magic','arcane','relic','crichtonium'].includes(t)));
req(!forbiddenProtective.length, `Mechanic protective workwear contains forbidden tags: ${forbiddenProtective.map(d => d.name).join(', ')}`);


const chasers = byName.get('Chasers');
req(Number(chasers?.system?.grants?.attributeCaps?.tact ?? -1) < 0, 'Chasers must not have global Tact cap; use conditional non-mutant cap.');
req(/tact with non-mutants is limited to 3/.test(rules(chasers)), 'Chasers must include non-mutant Tact limit rule.');
req(/treated as 2/.test(rules(gnodes)) && /non-mutants/.test(rules(gnodes)), 'Gnodes must include treated-as-2 Tact rule with non-mutants.');
const loaderLifters = byName.get('Lifters');
const loaderChoice = choices(loaderLifters).find(c => String(c.category).toLowerCase() === 'loaderframeupgrade');
req(loaderChoice && Number(loaderChoice.quantity) === 2 && Number(loaderChoice.minQuantity) === 1, 'Lifters must use loaderFrameUpgrade choice with 1-2 selections.');
req(loaderChoice && !(loaderChoice.allowedTypes ?? []).includes('mount') && !(loaderChoice.allowedTypes ?? []).includes('vehicle'), 'Lifter loaderFrameUpgrade choice must exclude mounts/vehicles.');
req(choices(byName.get('Historian of the Before')).some(c => c.requireReadableOrWritable === true && String(c.type) === 'written_language'), 'Historian written-language choice must filter by readable/writeable language fields.');
req(langsData.some(l => l.name === 'Beast' && l.system?.gmApprovalRequired === true), 'Beast language must be WM-approved/gated.');
req(langsData.some(l => /01001100/.test(l.name) && l.system?.gmApprovalRequired === true), 'Machine/binary language must be WM-approved/gated.');



// 0.10.86 contextual cap, scope, approval, and gem table checks.
const squamchCheck = byName.get('Squamch');
req(/Tact with Non-Squamch limited to 5/i.test([...(squamchCheck?.system?.rules ?? []), ...(squamchCheck?.system?.grants?.rules ?? [])].join(' ')), 'Squamch must document Non-Squamch Tact limit.');
req(actorSource.includes('Apply Non-Squamch Tact cap') && actorSource.includes('Squamch Tact with Non-Squamch is limited to 5'), 'Actor roll flow must include Squamch Non-Squamch Tact prompt/cap.');
req(actorSource.includes('Apply non-Toiler Tact cap') && actorSource.includes('non-Toiler'), 'Actor roll flow must include Toiler non-Toiler prompt/manual override.');
req(actorSource.includes('optionalApprovalRequests') && actorSource.includes('requests WM approval'), 'Optional WM-approved choices must create approval requests.');
for (const doc of coreDocs.filter(d => d.type === 'gem')) req(doc.system?.gemEffectSummary && doc.system?.contextualGemEffects?.toolUse && doc.system?.contextualGemEffects?.weaponArmorSocket && doc.system?.contextualGemEffects?.vehicleMechSocket && doc.system?.contextualGemEffects?.augmentationSocket && doc.system?.contextualGemEffects?.toilerAffinityUse, `${doc.name} missing contextual gem effect table.`);
req(readJson('compendium-source/rules-reference.json').some(d => d.name === 'Gem Contextual Effect Tables'), 'Rules reference must include Gem Contextual Effect Tables.');
for (const file of fs.readdirSync('compendium-source').filter(f => f.endsWith('.json'))) {
  for (const doc of readJson(`compendium-source/${file}`)) req(!!doc.system?.creationSearchableScope, `${file}:${doc.name} missing creationSearchableScope.`);
}

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Crichtonis canon validation passed.');

// 0.10.87 psy/gem/socket canon checks.
const actionsData = readJson(path.join(root, 'compendium-source', 'actions.json'));
const core87 = readJson(path.join(root, 'compendium-source', 'core-equipment.json'));
const psy87 = readJson(path.join(root, 'compendium-source', 'psy-powers.json'));
const mutations87 = readJson(path.join(root, 'compendium-source', 'mutations.json'));
const aff87 = readJson(path.join(root, 'compendium-source', 'toiler-affinities.json'));
const psychshow87 = byName.get('Psychshows');
req(choices(psychshow87).some(c => String(c.category).toLowerCase() === 'psypower' && (c.requiredTags ?? []).includes('tier-1') && (c.requiredTags ?? []).includes('psychshow')), 'Psychshows must require one tier-1 Psychshow psy power choice.');
req(/corruption threshold.*upgrade one owned psy power/i.test([...(psychshow87?.system?.grants?.rules ?? []), ...(psychshow87?.system?.rules ?? [])].join(' ')), 'Psychshows must include corruption-threshold psy power upgrade prompt rule.');
const gnode87 = byName.get('Gnodes');
const gnodeMutationChoice87 = choices(gnode87).find(c => String(c.category).toLowerCase() === 'mutation' && /three first-tier/i.test(c.text || ''));
req(!!gnodeMutationChoice87 && Number(gnodeMutationChoice87.quantity) === 3 && (gnodeMutationChoice87.requiredTags ?? []).includes('tier-1'), 'Gnodes must choose three first-tier mutations.');
req(gnodeMutationChoice87?.grantSystem?.progressionLocked === true, 'Gnode mutation choice must lock progression.');
req(items(gnode87).some(i => i.name === 'Gnode Chaotic Manifestation' && i.type === 'action'), 'Gnodes must receive Gnode Chaotic Manifestation action.');
const gnodeAction87 = actionsData.find(a => a.name === 'Gnode Chaotic Manifestation');
req((gnodeAction87?.system?.randomEffects ?? []).length >= 15, 'Gnode Chaotic Manifestation must include at least 15 random WM example effects.');
const oracle87 = byName.get('Oracles');
req(items(oracle87).some(i => i.name === 'Oracle Manifestation' && i.type === 'action'), 'Oracles must receive Oracle Manifestation action.');
req(actionsData.some(a => a.name === 'Oracle Manifestation' && a.system?.gmApprovedPsyPowerSupport === true), 'Oracle Manifestation action must support GM-approved psy powers.');
for (const p of psy87) {
  const tier = Number(p.system?.tier || p.system?.progression?.currentTier || 1);
  const tags = (p.system?.choiceTags ?? []).map(t => String(t).toLowerCase());
  if (tier > 1) req(p.system?.creationSearchable === false && (p.system?.creationSearchableScope === 'advancementOnly' || tags.includes('advancement-only')), `${p.name}: tier ${tier} psy powers must be advancement-only.`);
  if (tags.includes('template') || tags.includes('reference-only')) req(p.system?.creationSearchable === false, `${p.name}: template/reference psy power must not be creation-searchable.`);
}
const gemDocs87 = core87.filter(d => d.type === 'gem');
req(gemDocs87.length === 80, `Expected 80 canonical gems (20 types x 4 sizes), found ${gemDocs87.length}.`);
const gemPairs87 = new Set();
for (const g of gemDocs87) {
  const key = `${g.system?.gemType}:${g.system?.gemSize}`;
  req(!gemPairs87.has(key), `Duplicate canonical gem pair ${key}.`);
  gemPairs87.add(key);
  req(/^Tiny |^Small |^Reg |^Big /.test(g.name), `${g.name}: canonical gem must include size prefix.`);
  for (const k of ['toolUse','weaponArmorSocket','vehicleMechSocket','augmentationSocket','toilerAffinityUse']) {
    req(!!g.system?.contextualGemEffects?.[k]?.suggestedEffect, `${g.name}: missing ${k} suggested effect.`);
    req(!!g.system?.contextualGemEffects?.[k]?.offensiveEffect, `${g.name}: missing ${k} offensive effect.`);
    req(!!g.system?.contextualGemEffects?.[k]?.defensiveEffect, `${g.name}: missing ${k} defensive effect.`);
  }
}
const generatedAff87 = aff87.filter(a => (a.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('gem-converted'));
req(generatedAff87.length === 160, `Expected 160 gem-derived Toiler Affinities (80 canonical gems x offensive/defensive), found ${generatedAff87.length}.`);
const affKeys87 = new Set();
for (const a of generatedAff87) {
  const key = `${a.system?.sourceGemUuid}:${a.system?.subtype}`;
  req(!affKeys87.has(key), `Duplicate generated Toiler Affinity ${key}.`);
  affKeys87.add(key);
}
for (const s of core87.filter(d => d.type === 'synapsearm')) {
  req(Number(s.system?.gemSlots || 0) === 0, `${s.name}: Synapsearms should use railSlots, not normal gemSlots.`);
  req(Number(s.system?.synapsearm?.railSlots || s.system?.railSlots || 0) > 0, `${s.name}: Synapsearms must define railSlots.`);
}
req(actorSource.includes('contextualCap') && actorSource.includes('Contextual cap:'), 'Roll cards must include visible contextual Tact cap math.');
const gemSocketSource87 = fs.readFileSync(path.join(root, 'module', 'services', 'gem-socket-manager.mjs'), 'utf8');
req(gemSocketSource87.includes('hostSocketEffectsActive') && gemSocketSource87.includes('activeSocketedEffects'), 'Gem socket manager must only apply effects from active/equipped hosts.');
req(gemSocketSource87.includes("type: 'action'") && gemSocketSource87.includes('gem-socket-action'), 'Gem socket manager must generate contextual socket action items.');
const actorSheet87 = fs.readFileSync(path.join(root, 'module', 'sheets', 'actor-sheet.mjs'), 'utf8');
req(actorSheet87.includes('isInstalledComponent'), 'Actor sheet must hide installed Loader Frame components from normal loose inventory.');
const crichtonis87 = fs.readFileSync(path.join(root, 'crichtonis.mjs'), 'utf8');
req(crichtonis87.includes("game.socket?.on?.('system.crichtonis'") && actorSource.includes("game.socket?.emit?.('system.crichtonis'"), 'Optional WM approval must emit and handle a system socket request.');
req(crichtonis87.includes('bindCrichtonisLanguageChoiceSelects') && !actorSource.includes('<script>\n          (() =>'), 'Language duplicate disabling should use render hooks, not inline dialog scripts.');
