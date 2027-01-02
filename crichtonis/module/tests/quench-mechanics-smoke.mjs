import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-mechanics-smoke.mjs loaded');

function firstConditionStatusId() {
  const definitions = game.crichtonis?.conditions?.definitions?.();
  if (!definitions) return '';
  if (Array.isArray(definitions)) return definitions[0]?.id || definitions[0]?.statusId || '';
  const firstKey = Object.keys(definitions)[0];
  const firstValue = definitions[firstKey];
  return firstValue?.id || firstValue?.statusId || firstKey || '';
}

registerSmokeBatchWhenReady('crichtonis.mechanics', 'CRICHTONIS: Mechanics Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      const documents = [];

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        while (documents.length) await safeDeleteDocument(documents.pop());
      });

      describe('Crichtonis mechanics smoke tests', function () {
        smokeIt(meta.batch, it, 'registers expected mechanics services', function () {
          const expected = [
            'combat', 'conditions', 'wounds', 'itemEffects', 'movement', 'gems', 'areas',
            'modifiers', 'gemWorkbench', 'contested', 'survival', 'corruption', 'approval',
            'languages', 'settlements', 'controlledAssets', 'vehicleCombat', 'gmTools'
          ];

          for (const key of expected) expect(game.crichtonis[key], `game.crichtonis.${key}`).to.exist;
        });

        smokeIt(meta.batch, it, 'calculates movement and corruption without throwing', async function () {
          const actor = await createLegacySmokeActor({ name: 'Mechanics Smoke Character', type: 'character' });
          documents.push(actor);

          const movement = game.crichtonis.movement.calculate(actor);
          expect(movement, 'movement calculation').to.exist;

          const corruption = game.crichtonis.corruption.evaluate(actor);
          expect(corruption, 'corruption evaluation').to.exist;
        });

        smokeIt(meta.batch, it, 'applies and removes one condition if definitions exist', async function () {
          const actor = await createLegacySmokeActor({ name: 'Mechanics Smoke Condition Actor', type: 'character' });
          documents.push(actor);

          const statusId = firstConditionStatusId();
          expect(statusId, 'condition status id').to.exist;

          await game.crichtonis.conditions.apply(actor, statusId, { source: 'Smoke Test' });
          await game.crichtonis.conditions.remove(actor, statusId);
        });

        smokeIt(meta.batch, it, 'quotes barter and settlement values without throwing', async function () {
          const item = await Item.create({ name: 'Mechanics Smoke Trade Good', type: 'gear', system: { economy: { valueTC: 10 } } });
          documents.push(item);

          const quote = game.crichtonis.settlements.barterQuote({ item, baseValue: 10 });
          expect(quote, 'settlement barter quote').to.exist;
          expect(Number(quote.buyValueTC), 'buy value').to.be.greaterThan(0);
        });

        smokeIt(meta.batch, it, 'checks gem socket compatibility without throwing', async function () {
          const actor = await createLegacySmokeActor({ name: 'Mechanics Smoke Gem Actor', type: 'character' });
          documents.push(actor);

          const items = await actor.createEmbeddedDocuments('Item', [
            { name: 'Mechanics Smoke Host Gear', type: 'gear', system: { gemSlots: 1, gemSlotTypes: ['universal'] } },
            { name: 'Mechanics Smoke Gem', type: 'gem', system: { gemType: 'universal', compatibleSlots: ['universal'] } }
          ]);

          const [host, gem] = items;
          const canSocket = game.crichtonis.gems.canSocket(host, gem);
          expect(canSocket, 'gem canSocket result').to.exist;
          if (typeof canSocket === 'object') {
            expect(canSocket).to.have.property('ok');
          } else {
            expect(typeof canSocket, 'gem canSocket primitive result').to.equal('boolean');
          }
          await game.crichtonis.gems.refresh(actor, host.id);
        });

        smokeIt(meta.batch, it, 'checks language options and actor knowledge without throwing', async function () {
          const actor = await createLegacySmokeActor({ name: 'Mechanics Smoke Language Actor', type: 'character' });
          documents.push(actor);

          const options = game.crichtonis.languages.optionsForActor(actor, { includeAll: true });
          expect(Array.isArray(options), 'language options').to.equal(true);
          expect(options.length, 'language option count').to.be.greaterThan(0);

          const knowsTrade = game.crichtonis.languages.actorKnowsLanguage(actor, 'Trade Talk');
          expect(typeof knowsTrade, 'language knowledge check returns boolean').to.equal('boolean');
        });

        smokeIt(meta.batch, it, 'checks controlled asset helpers and vehicle actions without throwing', async function () {
          const actor = await createLegacySmokeActor({ name: 'Mechanics Smoke Vehicle Actor', type: 'vehicle' });
          documents.push(actor);

          const actions = game.crichtonis.vehicleCombat.actionDefinitions(actor);
          expect(Array.isArray(actions), 'vehicle action definitions').to.equal(true);

          const candidate = { type: 'mount', system: {} };
          const isAsset = game.crichtonis.controlledAssets.isControlledAssetItem(candidate);
          expect(typeof isAsset, 'controlled asset check returns boolean').to.equal('boolean');
        });

        smokeIt(meta.batch, it, 'runs modifier and wound helper methods without throwing', async function () {
          const actor = await createLegacySmokeActor({ name: 'Mechanics Smoke Wound Actor', type: 'character' });
          documents.push(actor);

          const bonus = game.crichtonis.modifiers.rollBonus(actor, { attribute: 'mind' });
          expect(bonus, 'modifier bonus result').to.exist;

          const penaltyMap = game.crichtonis.wounds.woundPenaltyMap(actor);
          expect(penaltyMap, 'wound penalty map').to.exist;
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
