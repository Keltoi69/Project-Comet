import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-migration-smoke.mjs loaded');

async function fetchText(path) {
  const response = await fetch(path);
  if (!response.ok) return '';
  return response.text();
}

registerSmokeBatchWhenReady('crichtonis.migrations', 'CRICHTONIS: Migration Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;
      let item = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        await safeDeleteDocument(item);
        item = null;
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis migration smoke tests', function () {
        smokeIt(meta.batch, it, 'keeps migration code discoverable in the system entrypoint', async function () {
          const text = await fetchText('systems/crichtonis/crichtonis.mjs');
          expect(text, 'migration function or migration hook is present').to.match(/migration|migrate|runCrichtonisMigration/i);
        });

        smokeIt(meta.batch, it, 'loads legacy-shaped actor data without DataModel validation failure', async function () {
          actor = await createLegacySmokeActor({
            name: 'Migration Smoke Legacy Actor',
            type: 'character',
            system: {
              creation: {
                finalized: false,
                oldWizardFlag: true,
                spentStatPoints: { strength: 1 }
              }
            }
          });
          expect(actor, 'legacy actor').to.exist;
          expect(actor.system, 'legacy actor system data').to.exist;
        });

        smokeIt(meta.batch, it, 'loads legacy-shaped item economy and gem defaults without validation failure', async function () {
          item = await Item.create({
            name: 'Migration Smoke Legacy Gear',
            type: 'gear',
            system: {
              value: 1,
              economy: { valueTC: 1 },
              gemSlots: 0,
              legacyGemSlots: []
            }
          });
          expect(item, 'legacy item').to.exist;
          expect(item.system, 'legacy item system data').to.exist;
        });

        smokeIt(meta.batch, it, 'keeps game.crichtonis.data loaded after ready migration pass', function () {
          expect(game.crichtonis?.data, 'game.crichtonis.data').to.exist;
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
