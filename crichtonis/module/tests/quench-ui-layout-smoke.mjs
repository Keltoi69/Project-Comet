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
import { openCrichtonisCreationWizard } from '../sheets/creation-wizard.mjs';

console.log('Crichtonis | quench-ui-layout-smoke.mjs loaded');

function rootOf(app) {
  return applicationRoot(app);
}

function visibleText(root) {
  return String(root?.innerText || root?.textContent || '');
}

registerSmokeBatchWhenReady('crichtonis.uiLayout', 'CRICHTONIS: UI Layout Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;
      let item = null;
      let app = null;

      // Capture real browser promise rejections without preventing default or
      // swallowing Foundry errors. Keep the stack and exact current case.
      const rejections=[];
      const onRejection=event=>{const reason=event.reason;rejections.push({case:globalThis.crichtonisCurrentSmokeCase??null,message:String(reason?.message??reason),stack:String(reason?.stack??''),at:new Date().toISOString()});};
      before(()=>{startSmokeRun(meta.batch);window.addEventListener('unhandledrejection',onRejection);});
      after(()=>{window.removeEventListener('unhandledrejection',onRejection);finishSmokeRun(meta.batch);if(rejections.length){console.error('Crichtonis | UI layout unhandled promises',rejections);throw Error(rejections.map(r=>r.message+' '+r.stack).join('\n'));}});

      registerLegacyCaseCleanup(meta.batch, async () => {
        await safeCloseApplication(app);
        app = null;
        await safeDeleteDocument(item);
        item = null;
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis UI layout smoke tests', function () {
        smokeIt(meta.batch, it, 'keeps Foundry core shell visible after Crichtonis CSS loads', function () {
          expect(document.querySelector('#ui-left, #sidebar, #hotbar, #chat'), 'core Foundry UI shell').to.exist;
          const bodyText = document.body?.innerText || '';
          expect(bodyText.length, 'visible body text').to.be.greaterThan(10);
        });

        smokeIt(meta.batch, it, 'renders finalized character sheet with tab controls and scrollable content', async function () {
          actor = await createLegacySmokeActor({ name: 'UI Layout Smoke Character', type: 'character' });
          await actor.update({ 'system.creation.finalized': true });
          app = actor.sheet;
          await app.render(true);
          expect(await waitForApplicationRender(app, { timeoutMs: 8000 }), 'actor sheet rendered').to.equal(true);
          const root = rootOf(app);
          expect(root, 'sheet root').to.exist;
          expect(root.querySelector('.tabs, .sheet-tabs, [data-group="primary"]'), 'sheet tabs').to.exist;
          const scrollCandidate = root.querySelector('.scrollable, .cric-scroll-body, .sheet-body, .tab.active') || root;
          expect(scrollCandidate, 'scroll candidate').to.exist;
        });

        smokeIt(meta.batch, it, 'renders NPC/adversary sheet as a focused Waste Master tool', async function () {
          actor = await createLegacySmokeActor({ name: 'UI Layout Smoke NPC', type: 'npc' });
          app = actor.sheet;
          await app.render(true);
          expect(await waitForApplicationRender(app, { timeoutMs: 8000 }), 'npc sheet rendered').to.equal(true);
          const root = rootOf(app);
          const text = visibleText(root);
          const expectedAny = [/Stats/i, /Movement/i, /Conditions/i, /Tactics/i, /Combat/i, /Inventory/i];
          const hitCount = expectedAny.filter((pattern) => pattern.test(text)).length;
          expect(hitCount, `npc sheet WM-facing labels in: ${text.slice(0, 500)}`).to.be.greaterThan(1);
        });

        smokeIt(meta.batch, it, 'renders creation wizard with visible scroll body and core controls', async function () {
          actor = await createLegacySmokeActor({ name: 'UI Layout Smoke Wizard', type: 'character' });
          await actor.initializeNewCharacter?.();
          app = openCrichtonisCreationWizard(actor, { force: true });
          await app?._crichtonisRenderPromise;
          expect(await waitForApplicationRender(app, { timeoutMs: 10000 }), 'wizard rendered').to.equal(true);
          const root = rootOf(app);
          expect(root, 'wizard application root').to.exist;
          const wizardRoot = await waitForApplicationSelector(app, ['.cric-wizard', '[data-cric-test="creation-wizard"]'], { timeoutMs: 5000 });
          const wizardBody = await waitForApplicationSelector(app, ['.cric-wizard__body', '[data-cric-test="creation-wizard-scroll"]', '.cric-wizard__main', '[data-step-panel]'], { timeoutMs: 5000 });
          const wizardControls = await waitForApplicationSelector(app, ['button', 'input', 'select', '.cric-wizard-next', '.cric-wizard-prev'], { timeoutMs: 5000 });

          expect(Boolean(wizardRoot), 'wizard root selector').to.equal(true);
          expect(Boolean(wizardBody), 'wizard scroll body/panel selector').to.equal(true);
          expect(Boolean(wizardControls), 'wizard controls selector').to.equal(true);
        });

        smokeIt(meta.batch, it, 'keeps roll-facing UI terminology aligned to flip language', async function () {
          actor = await createLegacySmokeActor({ name: 'UI Layout Smoke Flip Text', type: 'character' });
          await actor.update({ 'system.creation.finalized': true });
          app = actor.sheet;
          await app.render(true);
          expect(await waitForApplicationRender(app, { timeoutMs: 8000 }), 'actor sheet rendered').to.equal(true);
          const text = visibleText(rootOf(app));
          expect(text, 'sheet includes flip terminology').to.match(/flip|coin/i);
        });

        smokeIt(meta.batch, it, 'renders representative item sheet controls', async function () {
          item = await Item.create({ name: 'UI Layout Smoke Weapon', type: 'weapon' });
          app = item.sheet;
          await app.render(true);
          expect(await waitForApplicationRender(app, { timeoutMs: 8000 }), 'item sheet rendered').to.equal(true);
          const root = rootOf(app);
          expect(root?.querySelector('input[name="name"], input[name="system.slug"], textarea, button'), 'item controls').to.exist;
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
