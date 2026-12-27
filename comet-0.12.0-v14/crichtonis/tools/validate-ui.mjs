import fs from 'fs';
const errors=[];
const read=p=>fs.readFileSync(p,'utf8');
const json=p=>JSON.parse(read(p));
const registry=json('data/compendium-source-registry.json');
const sys=json('system.json');
function exists(p){return fs.existsSync(p);}
for(const src of registry){ if(!exists(src.systemPath.replace('systems/crichtonis/',''))) errors.push('Missing source '+src.systemPath); if(!exists(src.packPath)) errors.push('Missing pack '+src.packPath); if(!sys.packs.some(p=>p.name===src.name && p.type===src.documentName)) errors.push('system.json pack mismatch '+src.name); }
for(const src of registry){ const local=src.systemPath.replace('systems/crichtonis/',''); const docs=json(local); if(src.documentName==='JournalEntry'){ for(const d of docs) if(!Array.isArray(d.pages)||!d.pages.length) errors.push(src.name+' journal missing pages: '+d.name); } if(src.documentName==='Item'){ for(const d of docs) if(!d.type) errors.push(src.name+' item missing type: '+d.name); } if(src.documentName==='Actor'){ for(const d of docs) if(!d.type||!d.system) errors.push(src.name+' actor missing type/system: '+d.name); } }
const actorSource=read('module/documents/actor.mjs'); if(!actorSource.includes('CrichtonisCompendiumSourceRegistry.byDocumentName')) errors.push('actor grant lookup must use registry byDocumentName.');
const rules=json('compendium-source/rules-reference.json'); for(const d of rules) if(!d.pages?.length) errors.push('rules-reference malformed '+d.name);
const lang=json('compendium-source/languages-reference.json'); for(const l of lang){ if(l.system?.sourceStatus!=='system-canon') errors.push('language not system-canon: '+l.name); if(/Crystallin/i.test(l.name) && !/pictorial|psychic/i.test(l.system?.script||'')) errors.push('Crystallin script not corrected'); if(/Buzz|Squamch/i.test(l.name) && l.system?.written===true) errors.push(l.name+' should not be written by default'); }
const skills=json('compendium-source/skills-reference.json'); for(const s of skills) if(/\((spoken|read|write)\)/i.test(s.name) && s.system?.referenceOnly!==true) errors.push('language skill must be referenceOnly: '+s.name);
const nonCore=['Will','Awareness','Agility','Might','Body','Presence']; for(const f of ['actions','psy-powers','mutations','augmentations','toiler-affinities']){ for(const d of json('compendium-source/'+f+'.json')){ const text=JSON.stringify({automation:d.system?.automation,combatProfile:d.system?.combatProfile,roll:d.system?.roll}); for(const a of nonCore) if(new RegExp('"'+a+'"','i').test(text)) errors.push('non-core automation attribute in '+f+': '+d.name+' -> '+a); }}
for(const f of ['core-equipment','mounts-vehicles','consumables-materials','augmentations','mount-modules','gems']){ for(const d of json('compendium-source/'+f+'.json')){ const sale=['weapon','armor','gear','tool','trinket','consumable','material','mount','vehicle','mountModule','augmentation','ammo','gem','container','synapsearm'].includes(d.type); if(sale && d.system?.referenceOnly!==true && d.system?.economy?.saleable!==false && d.system?.economy?.valueTC==null) errors.push('saleable item missing economy.valueTC '+f+': '+d.name); }}
for(const f of ['core-equipment','mounts-vehicles']){ for(const d of json('compendium-source/'+f+'.json')){ if(d.system?.controlledAsset?.enabled){ const t=d.system.controlledAsset.actorTemplate||{}; for(const k of ['actorType','subtype','speedValue','cargoCapacityValue','componentProfile','tokenSize']) if(t[k]==null||t[k]==='') errors.push('controlled asset missing '+k+': '+d.name); } }}
const itemSheet=read('templates/item/item-sheet.hbs'); for(const cls of ['cric-controlled-asset-metadata','cric-gem-host-panel','cric-language-reference-panel']) if(!itemSheet.includes(cls)) errors.push('item sheet missing '+cls);
if(!exists('templates/journal-settlement-sheet.hbs')) errors.push('missing settlement journal sheet template');
if(!registry.some(s=>s.name==='crichtonis-settlements')) errors.push('missing settlements registry source');
if(!registry.some(s=>s.name==='crichtonis-example-vendors')) errors.push('missing example vendors registry source');
const vendorDocs=json('compendium-source/example-vendors.json'); for(const v of vendorDocs){ if(!v.items?.length) errors.push('example vendor missing stock: '+v.name); if(v.flags?.core?.sheetClass!=='crichtonis.CrichtonisVendorSheet') errors.push('example vendor missing vendor sheet flag: '+v.name); }

// 0.10.99 expanded UI/content validation
function findMethodCalls(text){return [...text.matchAll(/\.([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]);}
const settlementService=read('module/services/settlement-vendor-service.mjs');
if(settlementService.includes('saveSettlementDetailsFromPanel') && !/static\s+async\s+saveSettlementDetailsFromPanel/.test(settlementService)) errors.push('settlement save handler is referenced but not implemented.');
if(!settlementService.includes('normalizeSettlementCurrencies')) errors.push('settlement currencies must normalize CSV/string values to arrays.');
const wiz=read('module/sheets/creation-wizard.mjs'); const wizTpl=read('templates/actor/creation-wizard.hbs');
for(const token of ['story','collectStoryBlockers','cric-wizard-add-skill','wastemasterStoryKit','system.biography']) if(!wiz.includes(token)&&!wizTpl.includes(token)) errors.push('creation wizard missing '+token);
if(!/Finalize Character<\/button>/.test(wizTpl)||!wizTpl.includes('disabled title="Complete blockers')) errors.push('creation wizard finalize button must be disabled when blocked.');
const npcTpl=read('templates/actor/npc-sheet.hbs'); const npcPages=[...npcTpl.matchAll(/data-tab="([^"]+)"/g)].map(m=>m[1]); for(const tab of ['character-sheet','gear-body','inventory','combat','notes']) if(!npcPages.includes(tab)) errors.push('NPC sheet missing tab page '+tab);
const registryTypeMismatches=[]; for(const src of registry){ if(src.documentName==='Item'){ const docs=json(src.systemPath.replace('systems/crichtonis/','')); const actual=[...new Set(docs.map(d=>d.type).filter(Boolean))].sort(); const declared=[...(src.itemTypes||[])].sort(); for(const t of actual) if(!declared.includes(t)) registryTypeMismatches.push(src.name+': missing '+t); }} if(registryTypeMismatches.length) errors.push('registry item type mismatch '+registryTypeMismatches.join('; '));
for(const f of ['compendium-source/core-equipment.json','compendium-source/mount-modules.json','compendium-source/mounts-vehicles.json']){ for(const d of json(f)){ const ca=d.system?.controlledAsset; if(ca?.enabled && !['companion','vehicle'].includes(ca.kind)) errors.push('controlled actor metadata on non actor-spawning asset: '+d.name); if(ca?.enabled && d.system?.assetAccessory?.enabled) errors.push('asset cannot both spawn actor and be accessory: '+d.name); }}
const manifest=json('system.json'); if(manifest.download && !String(manifest.download).includes(manifest.version)) errors.push('manifest download version does not match system version.');
if(!read('templates/item/item-sheet.hbs').includes('cric-item-sheet-tabs')) errors.push('item sheet missing conditional tab navigation.');
if(!read('templates/journal-settlement-sheet.hbs').includes('data-tab="trade"')||!read('templates/journal-settlement-sheet.hbs').includes('data-tab="factions"')) errors.push('settlement journal sheet missing trade/faction tabs.');

// 0.11.0 expanded UI / compendium semantic checks
function uuidFor(pack, id) { return `Compendium.crichtonis.${pack}.${id}`; }
const itemTpl110 = read('templates/item/item-sheet.hbs');
for (const tab of ['core','economy','combat','activation','sockets','controlled-asset','language','grants','advanced']) {
  if (!itemTpl110.includes(`data-tab="${tab}"`)) errors.push(`0.11.0: item sheet missing tab page ${tab}.`);
}
if (!itemTpl110.includes('visibleItemTabs')) errors.push('0.11.0: item sheet nav must be generated from visibleItemTabs.');
const itemSheetSrc110 = read('module/sheets/item-sheet.mjs');
for (const token of ['activateItemTabs','CrichtonisLanguageItemSheet','CrichtonisGemItemSheet','CrichtonisControlledAssetItemSheet','CrichtonisOriginItemSheet','CrichtonisReferenceItemSheet']) {
  if (!itemSheetSrc110.includes(token)) errors.push(`0.11.0: item sheet missing ${token}.`);
}
const mainSrc110 = read('crichtonis.mjs');
for (const token of ['CrichtonisLanguageItemSheet','CrichtonisGemItemSheet','CrichtonisControlledAssetItemSheet','CrichtonisOriginItemSheet','CrichtonisReferenceItemSheet']) {
  if (!mainSrc110.includes(token)) errors.push(`0.11.0: specialized item sheet not registered/imported: ${token}.`);
}
const settlementTpl110 = read('templates/journal-settlement-sheet.hbs');
if (!settlementTpl110.includes('cric-save-settlement-sheet')) errors.push('0.11.0: settlement sheet must include explicit Save Settlement button.');
const settlementService110 = read('module/services/settlement-vendor-service.mjs');
for (const token of ['activateSettlementTabs','saveSettlementFromSheet','saveSettlementDetailsFromPanel']) if (!settlementService110.includes(token)) errors.push(`0.11.0: settlement service missing ${token}.`);
const settlements110 = json('compendium-source/settlements.json');
const vendors110 = json('compendium-source/example-vendors.json');
const settlementUuids110 = new Map(settlements110.map(s => [uuidFor('crichtonis-settlements', s._id), s]));
for (const s of settlements110) {
  if (s.flags?.core?.sheetClass !== 'crichtonis.CrichtonisSettlementJournalSheet') errors.push(`0.11.0: settlement missing sheetClass: ${s.name}`);
  const st = s.flags?.crichtonis?.settlement ?? {};
  if (st.enabled !== true) errors.push(`0.11.0: settlement not enabled: ${s.name}`);
  if (st.linkedGazetteerUuid && !String(st.linkedGazetteerUuid).startsWith('Compendium.crichtonis.crichtonis-gazetteer.')) errors.push(`0.11.0: settlement linkedGazetteerUuid malformed: ${s.name}`);
}
for (const v of vendors110) {
  const vuuid = uuidFor('crichtonis-example-vendors', v._id);
  const suuid = v.system?.vendor?.settlementJournalUuid;
  if (!settlementUuids110.has(suuid)) errors.push(`0.11.0: vendor settlement link invalid: ${v.name}`);
  const settlement = settlementUuids110.get(suuid);
  const linked = (settlement?.flags?.crichtonis?.settlement?.vendorList ?? []).some(row => row.actorUuid === vuuid);
  if (!linked) errors.push(`0.11.0: settlement does not link back to vendor: ${v.name}`);
  if ((v.items ?? []).length < 8) errors.push(`0.11.0: example vendor should have at least 8 stock records: ${v.name}`);
  for (const item of v.items ?? []) {
    if (!item.type || !item.system?.economy || item.system.economy.valueTC == null) errors.push(`0.11.0: vendor stock missing type/economy: ${v.name} -> ${item.name}`);
  }
}
const gaz110 = json('compendium-source/gazetteer.json');
for (const g of gaz110) {
  const link = g.flags?.crichtonis?.operationalSettlementUuid;
  if (link && !settlementUuids110.has(link)) errors.push(`0.11.0: gazetteer operational settlement link invalid: ${g.name}`);
}
const wizTpl110 = read('templates/actor/creation-wizard.hbs');
const wizSrc110 = read('module/sheets/creation-wizard.mjs');
if (!wizTpl110.includes('canManageStoryKit') || !wizSrc110.includes('canManageStoryKit')) errors.push('0.11.0: story kit edit guard missing.');
if (!wizSrc110.includes('rankPattern = [3, 3, 2, 2]')) errors.push('0.11.0: ranked skill seed pattern missing.');
const langSkills110 = json('compendium-source/skills-reference.json').filter(s => /\((spoken|read|write)\)/i.test(s.name));
for (const s of langSkills110) {
  if (!s.system?.referenceOnly || s.system?.creationSearchable !== false || !s.system?.linkedLanguage) errors.push(`0.11.0: language skill reference not properly linked/hidden: ${s.name}`);
}
for (const f of ['compendium-source/core-equipment.json','compendium-source/mounts-vehicles.json','compendium-source/mount-modules.json','compendium-source/consumables-materials.json']) {
  for (const d of json(f)) {
    const ca = d.system?.controlledAsset;
    if (ca?.enabled) {
      if (!['companion','vehicle'].includes(ca.kind)) errors.push(`0.11.0: controlled actor metadata on non-spawning asset: ${d.name}`);
      const t = ca.actorTemplate ?? {};
      if (t.movement && t.speedValue !== t.movement.speedValue) errors.push(`0.11.0: controlled asset speed mismatch: ${d.name}`);
      if (t.cargoCapacity && t.cargoCapacityValue !== t.cargoCapacity.value) errors.push(`0.11.0: controlled asset cargo mismatch: ${d.name}`);
      if (/tool kit|saddle|harness|module|rack|rig|fins|transmitter|housing|personality core/i.test(d.name) && !/cart|drone|robot|golem|horse|beast|thunderhorse|glider|frame|buggy/i.test(d.name)) errors.push(`0.11.0: likely accessory misclassified as actor-spawning asset: ${d.name}`);
    }
  }
}
const registryJson110 = JSON.stringify(json('data/compendium-source-registry.json'), null, 2);
const registryJs110 = read('module/utils/compendium-source-registry.mjs');
if (!registryJs110.includes('// Generated from data/compendium-source-registry.json')) errors.push('0.11.0: registry JS must be generated-only.');
const matchRegistry110 = registryJs110.match(/export const CRICHTONIS_COMPENDIUM_SOURCE_REGISTRY = ([\s\S]*?);\n\nexport class/);
if (!matchRegistry110) errors.push('0.11.0: registry JS export parse failed.');
else {
  const parsed = JSON.parse(matchRegistry110[1]);
  if (JSON.stringify(parsed) !== JSON.stringify(json('data/compendium-source-registry.json'))) errors.push('0.11.0: registry JS and JSON differ semantically.');
}
const manifest110 = json('system.json');
if (!String(manifest110.version || '').startsWith('0.12.')) errors.push('0.11.0+: development system version must be 0.12.x.');
if (manifest110.download && !String(manifest110.download).includes(manifest110.version)) errors.push('0.11.0: manifest download must be blank or match version.');


// 0.11.1 ActiveEffects, combat, and item risk checks
if(!fs.existsSync('tools/validate-combat.mjs')) errors.push('0.11.1: validate-combat.mjs missing.');
if(!fs.existsSync('tools/validate-items.mjs')) errors.push('0.11.1: validate-items.mjs missing.');
const condSrc111 = read('module/services/condition-engine.mjs');
for (const token of ['processTurnConditions','damageOverTime','skipTurn']) if(!condSrc111.includes(token)) errors.push('0.11.1: condition engine missing '+token);
if(!read('module/services/gem-workbench-service.mjs').includes('gem-slot-addition')) errors.push('0.11.1: Add Gem Slot must create approval request for non-WM users.');
if(!read('module/services/combat-service.mjs').includes('targetTokenUuid')) errors.push('0.11.1: defense chat cards must store token/actor UUID context.');
if(!read('module/services/wound-service.mjs').includes('effectiveAttribute')) errors.push('0.11.1: explicit wound service must derive wound penalties.');
if(!String(json('system.json').version || '').startsWith('0.12.')) errors.push('0.11.x: development system version must be 0.12.x.');

// 0.11.2 effect/combat/item UX regression checks
for (const token of ['skipTurnEnforcement','dyingAutomationMode']) if(!read('module/services/rule-settings.mjs').includes(token)) errors.push('0.11.2: missing setting '+token);
if(!fs.existsSync('module/services/item-effect-service.mjs')) errors.push('0.11.2: item-effect-service.mjs missing.');
if(!read('module/services/movement-service.mjs').includes('conditionSpeedPenalty')) errors.push('0.11.2: movement must derive condition speed penalties.');
if(!read('module/services/condition-engine.mjs').includes('targetLimb')) errors.push('0.11.2: condition damage must track target limb.');
if(!read('templates/actor/character-sheet.hbs').includes('cric-lost-corruption-banner')) errors.push('0.11.2: lost-to-corruption sheet banner missing.');
if(errors.length){ console.error(errors.join('\n')); process.exit(1);}
console.log('validate-ui passed');
