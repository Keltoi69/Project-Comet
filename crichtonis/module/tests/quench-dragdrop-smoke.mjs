import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-dragdrop-smoke.mjs loaded');

registerSmokeBatchWhenReady('crichtonis.dragdrop', 'CRICHTONIS: Drag-and-Drop Surrogate Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;
      let looseItem = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        await safeDeleteDocument(looseItem);
        looseItem = null;
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis drag-and-drop surrogate smoke tests', function () {
        smokeIt(meta.batch, it, 'embeds representative dropped gear into a character actor', async function () {
          actor = await createLegacySmokeActor({ name: 'Drag Drop Smoke Character', type: 'character' });
          const embedded = await actor.createEmbeddedDocuments('Item', [
            { name: 'Drag Drop Smoke Weapon', type: 'weapon' },
            { name: 'Drag Drop Smoke Armor', type: 'armor' },
            { name: 'Drag Drop Smoke Gear', type: 'gear' }
          ]);
          expect(embedded.length, 'embedded dropped items').to.equal(3);
          expect(actor.items.size, 'actor inventory size').to.be.greaterThan(0);
        });

        smokeIt(meta.batch, it, 'embeds character option records that normally arrive through drop flows', async function () {
          actor = await createLegacySmokeActor({ name: 'Drag Drop Smoke Options Character', type: 'character' });
          const embedded = await actor.createEmbeddedDocuments('Item', [
            { name: 'Drag Drop Smoke Feat', type: 'feat' },
            { name: 'Drag Drop Smoke Mutation', type: 'mutation' },
            { name: 'Drag Drop Smoke Psy Power', type: 'psypower' }
          ]);
          expect(embedded.length, 'embedded option records').to.equal(3);
        });

        smokeIt(meta.batch, it, 'keeps dropped gem and container-like item schemas valid', async function () {
          looseItem = await Item.create({
            name: 'Drag Drop Smoke Gem',
            type: 'gem',
            system: { slug: 'drag-drop-smoke-gem', gemType: 'smoke', gemSlots: 0 }
          });
          expect(looseItem.type, 'loose gem type').to.equal('gem');
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
