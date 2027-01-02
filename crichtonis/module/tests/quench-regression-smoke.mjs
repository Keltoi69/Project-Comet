import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeCloseApplication,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun,
  waitForApplicationRender,
  applicationRoot
} from './smoke-test-utils.mjs';
import { openCrichtonisCreationWizard } from '../sheets/creation-wizard.mjs';

console.log('Crichtonis | quench-regression-smoke.mjs loaded');

registerSmokeBatchWhenReady('crichtonis.regression', 'CRICHTONIS: Regression Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;
      let app = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        await safeCloseApplication(app);
        app = null;
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis regression smoke tests', function () {
        smokeIt(meta.batch, it, 'keeps game.crichtonis.data loaded by ready', function () {
          expect(game.crichtonis).to.exist;
          expect(game.crichtonis.data).to.exist;
          expect(game.crichtonis.data.reference).to.exist;
        });

        smokeIt(meta.batch, it, 'keeps settlement vendor settings registered with a valid menu', function () {
          expect(game.settings.settings.get('crichtonis.settlementVendorsEnabled'), 'settlement setting').to.exist;
          expect(game.settings.settings.get('crichtonis.settlementVendorConfig'), 'settlement config setting').to.exist;
          expect(game.settings.menus.get('crichtonis.settlementVendorMenu'), 'settlement settings menu').to.exist;
          expect(game.crichtonis.settlements, 'settlement service').to.exist;
        });

        smokeIt(meta.batch, it, 'keeps Foundry V14 journal sheet API available for settlement journals', function () {
          expect(foundry.applications.sheets.journal.JournalEntrySheet, 'V14 JournalEntrySheet').to.exist;
        });

        smokeIt(meta.batch, it, 'keeps creation wizard render path from immediately closing', async function () {
          actor = await createLegacySmokeActor({ name: 'Regression Smoke Creation Wizard', type: 'character' });
          await actor.initializeNewCharacter?.();
          app = openCrichtonisCreationWizard(actor, { force: true });
          await app?._crichtonisRenderPromise?.catch(() => null);
          const rendered = await waitForApplicationRender(app, { timeoutMs: 8000 });
          expect(rendered, 'wizard rendered').to.equal(true);
          const root = applicationRoot(app);
          expect(app.rendered || root?.isConnected || app.element?.isConnected || app.element?.[0]?.isConnected, 'wizard remains rendered').to.be.ok;
        });

        smokeIt(meta.batch, it, 'keeps core UI template partials loadable', async function () {
          const templatePaths = [
            'systems/crichtonis/templates/actor/partials/durability-conditions.hbs',
            'systems/crichtonis/templates/actor/partials/asset-cargo-panel.hbs',
            'systems/crichtonis/templates/actor/partials/vendor-stock-services.hbs',
            'systems/crichtonis/templates/actor/creation-wizard.hbs'
          ];

          for (const path of templatePaths) {
            const response = await fetch(path);
            expect(response.ok, `${path} fetch ok`).to.equal(true);
            const text = await response.text();
            expect(text.length, `${path} has content`).to.be.greaterThan(50);
          }
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
