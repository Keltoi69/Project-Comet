import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-effects-smoke.mjs loaded');

registerSmokeBatchWhenReady('crichtonis.effects', 'CRICHTONIS: Active Effect and Condition Lifecycle Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;
      let item = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      afterEach(async () => {
        await safeDeleteDocument(item);
        item = null;
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis active effect and condition lifecycle smoke tests', function () {
        smokeIt(meta.batch, it, 'creates and removes an ActiveEffect on a character actor', async function () {
          actor = await Actor.create({ name: 'Effect Smoke Character', type: 'character' });
          const effects = await actor.createEmbeddedDocuments('ActiveEffect', [{
            name: 'Effect Smoke Bonus',
            icon: 'icons/svg/aura.svg',
            changes: [],
            disabled: false
          }]);
          expect(effects.length, 'created effects').to.equal(1);
          expect(actor.effects.get(effects[0].id), 'effect exists on actor').to.exist;
          await actor.deleteEmbeddedDocuments('ActiveEffect', [effects[0].id]);
          expect(actor.effects.get(effects[0].id), 'effect removed from actor').to.equal(undefined);
        });

        smokeIt(meta.batch, it, 'creates a condition item and embeds it without schema failure', async function () {
          actor = await Actor.create({ name: 'Effect Smoke Condition Actor', type: 'character' });
          const embedded = await actor.createEmbeddedDocuments('Item', [{
            name: 'Effect Smoke Condition',
            type: 'condition',
            system: { slug: 'effect-smoke-condition', stackingRule: 'replace' }
          }]);
          expect(embedded.length, 'embedded condition count').to.equal(1);
          expect(embedded[0].type, 'embedded condition type').to.equal('condition');
        });

        smokeIt(meta.batch, it, 'keeps Crichtonis condition service available for lifecycle handling', function () {
          expect(game.crichtonis?.conditions, 'condition service').to.exist;
        });

        smokeIt(meta.batch, it, 'creates gem-compatible effect source data without corrupting item schema', async function () {
          item = await Item.create({
            name: 'Effect Smoke Gem Source',
            type: 'gem',
            system: { slug: 'effect-smoke-gem-source', gemType: 'smoke', gemSlots: 0 }
          });
          expect(item, 'gem item').to.exist;
          expect(item.type, 'gem item type').to.equal('gem');
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
