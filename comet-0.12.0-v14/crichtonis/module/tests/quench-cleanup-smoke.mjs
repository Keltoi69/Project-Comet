import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-cleanup-smoke.mjs loaded');

function smokeActors() {
  return Array.from(game.actors ?? []).filter((actor) => /(?:^|\b)(Quench|Sheet|Creation|Mechanics|Regression|Cypress|Permission|Scene|Encounter|Effect|Drag Drop|Matrix|Cleanup|UI Layout|Content|Asset|Chat) Smoke/.test(actor.name || ''));
}

function smokeItems() {
  return Array.from(game.items ?? []).filter((item) => /(?:^|\b)(Quench|Sheet|Creation|Mechanics|Regression|Cypress|Permission|Scene|Encounter|Effect|Drag Drop|Matrix|Cleanup|UI Layout|Content|Asset|Chat) Smoke/.test(item.name || ''));
}

async function smokeScenes() {
  return Array.from(game.scenes ?? []).filter((scene) => /^(Scene|Encounter|Cleanup) Smoke/.test(scene.name || ''));
}

registerSmokeBatchWhenReady('crichtonis.cleanup', 'CRICHTONIS: Cleanup and Idempotency Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after }) => {
      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));

      describe('Crichtonis cleanup and idempotency smoke tests', function () {
        smokeIt(meta.batch, it, 'can create and delete smoke actors and items cleanly', async function () {
          const actor = await Actor.create({ name: 'Cleanup Smoke Actor', type: 'character' });
          const item = await Item.create({ name: 'Cleanup Smoke Item', type: 'gear' });
          await safeDeleteDocument(actor);
          await safeDeleteDocument(item);
          expect(game.actors.get(actor.id), 'deleted actor absent').to.equal(undefined);
          expect(game.items.get(item.id), 'deleted item absent').to.equal(undefined);
        });

        smokeIt(meta.batch, it, 'leaves no orphaned smoke actors or items from prior runs after cleanup pass', async function () {
          for (const actor of smokeActors()) await actor.delete().catch(() => null);
          for (const item of smokeItems()) await item.delete().catch(() => null);
          await new Promise((resolve) => setTimeout(resolve, 100));
          for (const actor of smokeActors()) await actor.delete().catch(() => null);
          for (const item of smokeItems()) await item.delete().catch(() => null);
          expect(smokeActors().length, 'remaining smoke actors').to.equal(0);
          expect(smokeItems().length, 'remaining smoke items').to.equal(0);
        });

        smokeIt(meta.batch, it, 'leaves no orphaned smoke scenes from prior runs after cleanup pass', async function () {
          for (const scene of await smokeScenes()) await scene.delete().catch(() => null);
          expect((await smokeScenes()).length, 'remaining smoke scenes').to.equal(0);
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
