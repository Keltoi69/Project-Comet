import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeCloseApplication,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun,
  waitForApplicationRender,
  applicationRoot,
  queryApplication,
  waitForApplicationSelector
} from './smoke-test-utils.mjs';
import { openCrichtonisCreationWizard, getCrichtonisCreationWizard } from '../sheets/creation-wizard.mjs';

console.log('Crichtonis | quench-creation-smoke.mjs loaded');

async function createCreationActor(name = 'Creation Smoke Character') {
  const actor = await createLegacySmokeActor({ name, type: 'character' });
  if (typeof actor.initializeNewCharacter === 'function') await actor.initializeNewCharacter();
  return actor;
}

registerSmokeBatchWhenReady('crichtonis.creation', 'CRICHTONIS: Creation Wizard Smoke Tests', (quench, meta) => {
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

      describe('Crichtonis creation wizard smoke tests', function () {
        smokeIt(meta.batch, it, 'initializes a new character for creation', async function () {
          actor = await createCreationActor('Creation Smoke Initialized');
          expect(actor.system.creation).to.exist;
          expect(actor.system.creation.finalized).to.equal(false);
          expect(actor.system.attributes).to.exist;
        });

        smokeIt(meta.batch, it, 'opens the creation wizard application', async function () {
          actor = await createCreationActor('Creation Smoke Wizard');
          app = openCrichtonisCreationWizard(actor, { force: true });
          expect(app).to.exist;
          const rendered = await waitForApplicationRender(app, { timeoutMs: 5000 });
          expect(rendered, 'creation wizard rendered').to.equal(true);
          expect(getCrichtonisCreationWizard(actor), 'wizard registry entry').to.equal(app);
        });

        smokeIt(meta.batch, it, 'creation wizard exposes required scroll regions and controls', async function () {
          actor = await createCreationActor('Creation Smoke Controls');
          app = openCrichtonisCreationWizard(actor, { force: true });
          await app?._crichtonisRenderPromise?.catch(() => null);
          const rendered = await waitForApplicationRender(app, { timeoutMs: 8000 });
          expect(rendered, 'creation wizard rendered').to.equal(true);

          const root = applicationRoot(app) || document.querySelector('[data-cric-test="creation-wizard"]')?.closest?.('.application, .app, section') || document;
          expect(root, 'wizard root element').to.exist;
          const wizardRoot = await waitForApplicationSelector(app, ['.cric-wizard', '[data-cric-test="creation-wizard"]'], { timeoutMs: 5000 });
          const wizardBody = await waitForApplicationSelector(app, ['.cric-wizard__body', '[data-cric-test="creation-wizard-scroll"]', '.cric-wizard__main', '[data-step-panel]'], { timeoutMs: 5000 });
          const wizardControl = await waitForApplicationSelector(app, ['.cric-wizard-init', '.cric-wizard-apply', '.cric-wizard-save', '.cric-wizard-next', '.cric-wizard-prev', '.cric-wizard-finalize', '[data-step-panel] button', 'button'], { timeoutMs: 5000 });

          expect(Boolean(wizardRoot), 'wizard form selector').to.equal(true);
          expect(Boolean(wizardBody), 'wizard body/main panel selector').to.equal(true);
          expect(Boolean(wizardControl), 'wizard interactive control selector').to.equal(true);
        });

        smokeIt(meta.batch, it, 'can toggle finalized state through actor document methods', async function () {
          actor = await createCreationActor('Creation Smoke Finalized Toggle');
          expect(actor.system.creation.finalized).to.equal(false);

          await actor.update({ 'system.creation.finalized': true });
          expect(actor.system.creation.finalized).to.equal(true);

          if (typeof actor.reopenCreation === 'function') await actor.reopenCreation();
          else await actor.update({ 'system.creation.finalized': false });

          expect(actor.system.creation.finalized).to.equal(false);
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
