import {
  getActorTypes,
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-smoke.mjs loaded');

registerSmokeBatchWhenReady('crichtonis.smoke', 'CRICHTONIS: Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, afterEach, before, after }) => {
      let actor = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      afterEach(async () => {
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis smoke tests', function () {
        smokeIt(meta.batch, it, 'loads the Crichtonis system', function () {
          expect(game.system.id).to.equal('crichtonis');
          expect(game.system.version).to.exist;
        });

        smokeIt(meta.batch, it, 'has expected Crichtonis API services', function () {
          expect(game.crichtonis).to.exist;
          expect(game.crichtonis.combat).to.exist;
          expect(game.crichtonis.conditions).to.exist;
          expect(game.crichtonis.gems).to.exist;
        });

        smokeIt(meta.batch, it, 'has expected actor document types', function () {
          const actorTypes = getActorTypes();
          expect(actorTypes).to.include('character');
          expect(actorTypes).to.include('npc');
        });

        smokeIt(meta.batch, it, 'creates a character actor', async function () {
          actor = await Actor.create({ name: 'Quench Smoke Character', type: 'character' });
          expect(actor).to.exist;
          expect(actor.type).to.equal('character');
          expect(actor.system).to.exist;
        });

        smokeIt(meta.batch, it, 'creates an NPC actor', async function () {
          actor = await Actor.create({ name: 'Quench Smoke NPC', type: 'npc' });
          expect(actor).to.exist;
          expect(actor.type).to.equal('npc');
          expect(actor.system).to.exist;
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
