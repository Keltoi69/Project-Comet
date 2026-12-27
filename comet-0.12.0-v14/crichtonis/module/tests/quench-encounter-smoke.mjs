import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-encounter-smoke.mjs loaded');

async function safeDelete(doc) {
  if (!doc?.delete) return;
  await doc.delete().catch(() => null);
}

registerSmokeBatchWhenReady('crichtonis.encounter', 'CRICHTONIS: Combat Tracker and Encounter Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let scene = null;
      let combat = null;
      let actor = null;
      let npc = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      afterEach(async () => {
        await safeDelete(combat);
        combat = null;
        await safeDelete(scene);
        scene = null;
        await safeDeleteDocument(actor);
        actor = null;
        await safeDeleteDocument(npc);
        npc = null;
      });

      describe('Crichtonis combat tracker and encounter smoke tests', function () {
        smokeIt(meta.batch, it, 'creates a combat encounter with character and NPC combatants', async function () {
          actor = await Actor.create({ name: 'Encounter Smoke Character', type: 'character' });
          npc = await Actor.create({ name: 'Encounter Smoke NPC', type: 'npc' });
          scene = await Scene.create({ name: 'Encounter Smoke Scene', active: false, width: 1000, height: 1000, padding: 0.25, grid: { size: 100 } });
          const tokens = await scene.createEmbeddedDocuments('Token', [
            { name: actor.name, actorId: actor.id, x: 100, y: 100, width: 1, height: 1 },
            { name: npc.name, actorId: npc.id, x: 300, y: 100, width: 1, height: 1 }
          ]);
          combat = await Combat.create({ scene: scene.id, active: false, combatants: tokens.map((token) => ({ tokenId: token.id, sceneId: scene.id, actorId: token.actorId })) });
          expect(combat, 'combat').to.exist;
          expect(combat.combatants.size, 'combatant count').to.equal(2);
        });

        smokeIt(meta.batch, it, 'advances a combat turn without throwing', async function () {
          actor = await Actor.create({ name: 'Encounter Smoke Turn Character', type: 'character' });
          npc = await Actor.create({ name: 'Encounter Smoke Turn NPC', type: 'npc' });
          combat = await Combat.create({ active: false });
          await combat.createEmbeddedDocuments('Combatant', [
            { actorId: actor.id, name: actor.name, initiative: 10 },
            { actorId: npc.id, name: npc.name, initiative: 5 }
          ]);
          await combat.update({ round: 1, turn: 0 }).catch((err) => {
            throw new Error(`Combat turn state update failed: ${String(err?.message || err)}`);
          });
          expect(combat.combatants.size, 'combatants remain available after turn-state update').to.be.greaterThan(0);
          expect(Number.isFinite(Number(combat.turn ?? 0)), 'combat turn is numeric or safely defaultable').to.equal(true);
        });

        smokeIt(meta.batch, it, 'keeps Crichtonis combat service available during encounter workflows', function () {
          expect(game.crichtonis?.combat, 'combat service').to.exist;
          expect(game.crichtonis?.vehicleCombat, 'vehicle combat service').to.exist;
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
