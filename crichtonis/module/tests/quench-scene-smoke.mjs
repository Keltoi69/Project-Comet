import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-scene-smoke.mjs loaded');

async function safeDeleteScene(scene) {
  if (!scene?.delete) return;
  await scene.delete().catch(() => null);
}

registerSmokeBatchWhenReady('crichtonis.scene', 'CRICHTONIS: Scene, Token, and Controlled Asset Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let scene = null;
      let actor = null;
      let npc = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        await safeDeleteScene(scene);
        scene = null;
        await safeDeleteDocument(actor);
        actor = null;
        await safeDeleteDocument(npc);
        npc = null;
      });

      describe('Crichtonis scene, token, and controlled asset smoke tests', function () {
        smokeIt(meta.batch, it, 'creates a smoke scene without throwing', async function () {
          scene = await Scene.create({ name: 'Scene Smoke Test', width: 1000, height: 1000, padding: 0.25, grid: { size: 100 } });
          expect(scene, 'scene').to.exist;
          expect(scene.name, 'scene name').to.equal('Scene Smoke Test');
        });

        smokeIt(meta.batch, it, 'creates character and NPC token documents in a scene', async function () {
          actor = await createLegacySmokeActor({ name: 'Scene Smoke Character', type: 'character' });
          npc = await createLegacySmokeActor({ name: 'Scene Smoke NPC', type: 'npc' });
          scene = await Scene.create({ name: 'Scene Smoke Tokens', width: 1000, height: 1000, padding: 0.25, grid: { size: 100 } });
          const tokens = await scene.createEmbeddedDocuments('Token', [
            { name: actor.name, actorId: actor.id, x: 100, y: 100, width: 1, height: 1 },
            { name: npc.name, actorId: npc.id, x: 300, y: 100, width: 1, height: 1 }
          ]);
          expect(tokens.length, 'created tokens').to.equal(2);
          expect(tokens[0].actor, 'character token actor').to.exist;
          expect(tokens[1].actor, 'npc token actor').to.exist;
        });

        smokeIt(meta.batch, it, 'keeps controlled asset and vehicle helper namespaces available', function () {
          expect(game.crichtonis?.controlledAssets, 'controlled assets service').to.exist;
          expect(game.crichtonis?.vehicleCombat, 'vehicle combat service').to.exist;
        });

        smokeIt(meta.batch, it, 'keeps scene control buttons hook-compatible', function () {
          expect(Hooks, 'Hooks global').to.exist;
          expect(game.crichtonis?.gmTools || game.crichtonis?.controlledAssets, 'scene-control-facing service').to.exist;
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
