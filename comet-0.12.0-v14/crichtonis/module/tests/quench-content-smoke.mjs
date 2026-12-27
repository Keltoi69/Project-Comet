import {
  registerSmokeBatchWhenReady,
  smokeIt,
  startSmokeRun,
  finishSmokeRun,
  packById,
  indexEntries,
  loadPackDocuments
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-content-smoke.mjs loaded');

const EXPECTED_PACKS = [
  'crichtonis.crichtonis-origins',
  'crichtonis.crichtonis-feats',
  'crichtonis.crichtonis-psy-powers',
  'crichtonis.crichtonis-mounts-vehicles',
  'crichtonis.crichtonis-core-equipment',
  'crichtonis.crichtonis-gems',
  'crichtonis.crichtonis-kit-reference',
  'crichtonis.crichtonis-conditions',
  'crichtonis.crichtonis-actions',
  'crichtonis.crichtonis-adversaries',
  'crichtonis.crichtonis-pantheons',
  'crichtonis.crichtonis-gazetteer',
  'crichtonis.crichtonis-rules-reference',
  'crichtonis.crichtonis-languages-reference',
  'crichtonis.crichtonis-skills-reference',
  'crichtonis.crichtonis-economy-reference',
  'crichtonis.crichtonis-consumables-materials',
  'crichtonis.crichtonis-augmentations',
  'crichtonis.crichtonis-mutations',
  'crichtonis.crichtonis-toiler-affinities',
  'crichtonis.crichtonis-mount-modules',
  'crichtonis.crichtonis-species-society-reference',
  'crichtonis.crichtonis-species-society-relationships',
  'crichtonis.crichtonis-companion-creatures',
  'crichtonis.crichtonis-vehicles-mechs',
  'crichtonis.crichtonis-settlements',
  'crichtonis.crichtonis-example-vendors'
];


function indexCount(index, pack = null) {
  const entries = indexEntries(index, pack);
  if (entries.length) return entries.length;
  if (typeof index?.size === 'number') return index.size;
  if (typeof pack?.index?.size === 'number') return pack.index.size;
  return 0;
}


registerSmokeBatchWhenReady('crichtonis.content', 'CRICHTONIS: Content Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after }) => {
      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));

      describe('Crichtonis content smoke tests', function () {
        smokeIt(meta.batch, it, 'has all expected content packs', async function () {
          for (const packId of EXPECTED_PACKS) {
            expect(packById(packId), `${packId} exists`).to.exist;
          }
        });

        smokeIt(meta.batch, it, 'indexes all expected content packs', async function () {
          const failures = [];
          for (const packId of EXPECTED_PACKS) {
            try {
              const pack = packById(packId);
              if (!pack) throw new Error('pack is not registered');
              let count = 0;
              try {
                const index = await pack.getIndex();
                count = indexCount(index, pack);
              } catch (err) {
                // Fall back to full document loading below.
              }
              if (count <= 0) count = (await loadPackDocuments(packId, { limit: 1 })).length;
              if (count <= 0) failures.push(`${packId}: index/document load returned 0 documents`);
            } catch (err) {
              failures.push(`${packId}: ${String(err?.message || err)}`);
            }
          }
          if (failures.length) throw new Error(`Content pack indexing failures:\n${failures.join('\n')}`);
        });

        smokeIt(meta.batch, it, 'loads one document from each expected content pack', async function () {
          const failures = [];
          for (const packId of EXPECTED_PACKS) {
            try {
              const pack = packById(packId);
              if (!pack) throw new Error('pack is not registered');
              const docs = await loadPackDocuments(packId, { limit: 1 });
              const doc = docs[0];
              if (!doc) failures.push(`${packId}: no document could be loaded`);
              else if (!doc.name) failures.push(`${packId}: first document loaded but has no name`);
            } catch (err) {
              failures.push(`${packId}: ${String(err?.message || err)}`);
            }
          }
          if (failures.length) throw new Error(`Content pack document load failures:\n${failures.join('\n')}`);
        });

        smokeIt(meta.batch, it, 'keeps core reference packs accessible by role', async function () {
          const referencePacks = [
            'crichtonis.crichtonis-rules-reference',
            'crichtonis.crichtonis-languages-reference',
            'crichtonis.crichtonis-economy-reference',
            'crichtonis.crichtonis-skills-reference'
          ];

          for (const packId of referencePacks) {
            const pack = packById(packId);
            expect(pack, `${packId} exists`).to.exist;
            const index = await pack.getIndex();
            expect(indexCount(index, pack), `${packId} has reference entries`).to.be.greaterThan(0);
          }
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
