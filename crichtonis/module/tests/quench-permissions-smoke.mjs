import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-permissions-smoke.mjs loaded');

const PLAYER_USER_NAME = 'agenttest';

function userByName(name) {
  return Array.from(game.users ?? []).find((user) => String(user.name || '').toLowerCase() === String(name || '').toLowerCase());
}

function ownershipLevels() {
  return globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS ?? { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 };
}

registerSmokeBatchWhenReady('crichtonis.permissions', 'CRICHTONIS: Permission and Role Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis permission and role smoke tests', function () {
        smokeIt(meta.batch, it, 'has a GM user and the configured player test user', function () {
          const gm = Array.from(game.users ?? []).find((user) => user.isGM);
          const player = userByName(PLAYER_USER_NAME);
          expect(gm, 'GM user exists').to.exist;
          expect(player, `${PLAYER_USER_NAME} user exists`).to.exist;
          expect(player.isGM, `${PLAYER_USER_NAME} is not a GM`).to.equal(false);
        });

        smokeIt(meta.batch, it, 'allows GM user to access Crichtonis GM-facing services', function () {
          expect(game.user?.isGM, 'current Quench user is GM').to.equal(true);
          expect(game.crichtonis, 'game.crichtonis').to.exist;
          for (const key of ['gmTools', 'settlements', 'controlledAssets']) {
            expect(game.crichtonis[key], `game.crichtonis.${key}`).to.exist;
          }
        });

        smokeIt(meta.batch, it, 'can assign player ownership to a character actor', async function () {
          const player = userByName(PLAYER_USER_NAME);
          expect(player, `${PLAYER_USER_NAME} user`).to.exist;
          const levels = ownershipLevels();
          actor = await createLegacySmokeActor({
            name: 'Permission Smoke Owned Character',
            type: 'character',
            ownership: {
              default: levels.NONE ?? 0,
              [player.id]: levels.OWNER ?? 3
            }
          });
          expect(actor, 'owned actor').to.exist;
          expect(actor.ownership?.[player.id], 'player ownership level').to.equal(levels.OWNER ?? 3);
        });

        smokeIt(meta.batch, it, 'does not expose settlement vendor configuration as a broken settings menu', function () {
          const menu = game.settings.menus?.get?.('crichtonis.settlementVendorMenu');
          expect(menu, 'settlement vendor settings menu').to.exist;
          expect(menu.type, 'settlement vendor settings menu type').to.be.a('function');
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
