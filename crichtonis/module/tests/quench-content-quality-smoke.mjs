import {
  registerSmokeBatchWhenReady,
  smokeIt,
  startSmokeRun,
  finishSmokeRun,
  loadPackDocuments
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-content-quality-smoke.mjs loaded');

async function packDocuments(packId, { limit = 9999 } = {}) {
  return loadPackDocuments(packId, { limit });
}


function htmlToPlain(value) {
  const div = document.createElement('div');
  div.innerHTML = String(value || '');
  return div.textContent || div.innerText || '';
}

function categoryForFeat(feat) {
  const system = feat.system || {};
  const candidates = [
    system.category,
    system.featCategory,
    system.theme,
    system.group,
    system.classification,
    system.role,
    system.subtype,
    system.traitCategory,
    system.recordRole,
    system.record_role,
    system.metadata?.category,
    system.metadata?.theme
  ];
  for (const candidate of candidates) {
    const value = String(candidate || '').trim();
    if (value) return value;
  }
  if (Array.isArray(system.tags)) {
    const found = system.tags.map((tag) => String(tag || '').trim()).find((tag) => tag && !/^feat$/i.test(tag));
    if (found) return found;
  }
  if (Array.isArray(system.traits)) {
    const found = system.traits.map((tag) => String(tag || '').trim()).find((tag) => tag && !/^feat$/i.test(tag));
    if (found) return found;
  }
  return '';
}

function systemValue(doc, path) {
  return foundry.utils.getProperty(doc.system || {}, path);
}


function normalizeFolderName(value) {
  return String(value || '').split(/[\\/]/).pop().toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

async function browseIconDefaults() {
  const picker = foundry.applications.apps.FilePicker.implementation;
  if (!picker?.browse) throw new Error('Foundry FilePicker browse API is unavailable.');
  return picker.browse('data', 'systems/crichtonis/assets/icons/defaults');
}

registerSmokeBatchWhenReady('crichtonis.contentQuality', 'CRICHTONIS: Content Quality Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after }) => {
      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));

      describe('Crichtonis content quality smoke tests', function () {
        smokeIt(meta.batch, it, 'categorizes feats into useful non-generic themes', async function () {
          const feats = await packDocuments('crichtonis.crichtonis-feats');
          expect(feats.length, 'feat count').to.be.greaterThan(0);

          const categories = new Set();
          const missing = [];
          for (const feat of feats) {
            const category = categoryForFeat(feat);
            if (!category || /^feat$/i.test(category)) missing.push(feat.name);
            else categories.add(category.toLowerCase());
          }

          if (missing.length || categories.size < 3) {
            throw new Error([
              `Feat categorization is incomplete. Unique useful categories found: ${Array.from(categories).join(', ') || '(none)'}.`,
              `Feats without useful category: ${missing.slice(0, 40).join(', ')}${missing.length > 40 ? ` and ${missing.length - 40} more` : ''}`
            ].join('\n'));
          }
        });

        smokeIt(meta.batch, it, 'has gem records and slot-compatible equipment records', async function () {
          const gems = await packDocuments('crichtonis.crichtonis-gems');
          expect(gems.length, 'gem count').to.be.greaterThan(0);

          const gemMissingType = gems.filter((gem) => !String(gem.system?.gemType || gem.system?.type || gem.system?.category || '').trim());
          if (gemMissingType.length) {
            throw new Error(`Gem records missing gem type/category: ${gemMissingType.map((g) => g.name).slice(0, 30).join(', ')}`);
          }

          const equipmentPacks = [
            'crichtonis.crichtonis-core-equipment',
            'crichtonis.crichtonis-mounts-vehicles',
            'crichtonis.crichtonis-augmentations',
            'crichtonis.crichtonis-mount-modules'
          ];
          const slotTargets = [], rawSlotTargets = [], preparedLoss = [];
          for (const packId of equipmentPacks) {
            const docs = await packDocuments(packId);
            for (const doc of docs) {
              const slots = Number(doc.system?.gemSlots ?? 0);
              const rawSlots=Number(doc._source?.system?.gemSlots??0);
              if(rawSlots>0){rawSlotTargets.push(doc.name);if(slots<=0)preparedLoss.push(doc.name+' ('+rawSlots+' -> '+slots+')');}
              const integrations = doc.system?.gemIntegrations || doc.system?.socketedGems || doc.system?.gemSocketing || doc._source?.system?.gemIntegrations || doc._source?.system?.socketedGems || doc._source?.system?.gemSocketing;
              if (slots > 0 || (Array.isArray(integrations) && integrations.length > 0)) slotTargets.push(`${packId}:${doc.name}`);
            }
          }

          if (!slotTargets.length || preparedLoss.length) throw new Error('Gem slot audit '+game.system.version+': prepared='+slotTargets.length+', source='+rawSlotTargets.length+'; lost slots: '+preparedLoss.slice(0,40).join(', '));
        });

        smokeIt(meta.batch, it, 'keeps core equipment free of obvious placeholder text', async function () {
          const docs = await packDocuments('crichtonis.crichtonis-core-equipment');
          const bad = [];
          for (const doc of docs) {
            const plain = htmlToPlain(doc.system?.description || doc.system?.summary || doc.system?.notes || '');
            const haystack = `${doc.name}\n${plain}`;
            if (/\b(TODO|TBD|PLACEHOLDER|LOREM IPSUM|GENERATED KIT TEXT|FIXME)\b/i.test(haystack)) bad.push(doc.name+' ['+(doc.pack??'unknown pack')+':'+doc.id+'] marker '+haystack.match(/\b(TODO|TBD|PLACEHOLDER|LOREM IPSUM|GENERATED KIT TEXT|FIXME)\b/i)?.[0]+'; source description marker='+/\b(TODO|TBD|PLACEHOLDER|LOREM IPSUM|GENERATED KIT TEXT|FIXME)\b/i.test(htmlToPlain(doc._source?.system?.description||doc._source?.system?.summary||doc._source?.system?.notes||'')));
          }
          if (bad.length) throw new Error(`Core equipment still contains placeholder markers: ${bad.slice(0, 40).join(', ')}`);
        });

        smokeIt(meta.batch, it, 'keeps origin and kit records automation-first with structured grants', async function () {
          const originPacks = [
            'crichtonis.crichtonis-origins',
            'crichtonis.crichtonis-kit-reference',
            'crichtonis.crichtonis-species-society-reference'
          ];
          const failures = [];
          for (const packId of originPacks) {
            const docs = await packDocuments(packId);
            for (const doc of docs) {
              const role = String(doc.system?.recordRole || doc.system?.record_role || doc.system?.role || doc.system?.category || '').toLowerCase();
              const isReferenceOnly = /reference|relationship|note/.test(role) || doc.type === 'reference';
              if (isReferenceOnly) continue;
              const grants = doc.system?.grants;
              const hasStructured = grants && typeof grants === 'object' && Object.keys(grants).length > 0;
              const hasGrantArrays = ['items', 'languages', 'stats', 'choices', 'skills', 'mutations', 'feats'].some((key) => Array.isArray(grants?.[key]) && grants[key].length > 0);
              if (!hasStructured || !hasGrantArrays) failures.push(`${packId}:${doc.name}`);
            }
          }
          if (failures.length) throw new Error(`Origin/kit records without structured automation grants: ${failures.slice(0, 50).join(', ')}`);
        });

        smokeIt(meta.batch, it, 'keeps core rules reference topics available in compendia', async function () {
          const docs = await packDocuments('crichtonis.crichtonis-rules-reference');
          const names = docs.map((doc) => String(doc.name || '')).join('\n');
          const requiredPatterns = [
            /character creation/i,
            /combat/i,
            /contested/i,
            /(condition|status)/i,
            /(flip|coin|difficulty)/i
          ];
          const missing = requiredPatterns.filter((pattern) => !pattern.test(names)).map(String);
          if (missing.length) throw new Error(`Rules reference pack is missing expected smoke topics matching: ${missing.join(', ')}`);
        });

        smokeIt(meta.batch, it, 'keeps requested default icon folder structure available', async function () {
          const result = await browseIconDefaults();
          const dirs = (result.dirs || []).map(normalizeFolderName);
          const required = [
            'player characters',
            'items',
            'non player characters',
            'creatures',
            'locations',
            'maps',
            'background images',
            'token frames',
            'feature icons'
          ];
          const missing = required.filter((dir) => !dirs.includes(normalizeFolderName(dir)));
          if (missing.length) throw new Error(`Missing requested icon default folders: ${missing.join(', ')}`);
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
