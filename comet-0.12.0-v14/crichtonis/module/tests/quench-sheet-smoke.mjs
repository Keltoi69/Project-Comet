import {
  getItemTypes,
  registerSmokeBatchWhenReady,
  renderAndClose,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun,
  loadPackDocuments
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-sheet-smoke.mjs loaded');

const ACTOR_TYPES = ['character', 'npc', 'companion', 'vehicle'];
const PRIORITY_ITEM_TYPES = [
  // Major player/WM-facing categories for sheet rendering. Exhaustive schema coverage lives in content tests.
  'weapon', 'armor', 'gear', 'tool', 'consumable', 'ammo', 'gem', 'condition',
  'feat', 'psypower', 'mutation', 'augmentation', 'mount', 'vehicle'
];

const ITEM_SOURCE_PACKS = [
  'crichtonis.crichtonis-core-equipment',
  'crichtonis.crichtonis-consumables-materials',
  'crichtonis.crichtonis-gems',
  'crichtonis.crichtonis-conditions',
  'crichtonis.crichtonis-feats',
  'crichtonis.crichtonis-psy-powers',
  'crichtonis.crichtonis-mutations',
  'crichtonis.crichtonis-augmentations',
  'crichtonis.crichtonis-mounts-vehicles'
];


function itemFixture(type) {
  const img = 'systems/crichtonis/assets/icons/defaults/item-generic.svg';
  const base = { name: `Sheet Smoke ${type}`, type, img };
  if (type === 'weapon') base.system = { damage: 1, damageType: 'stabbing', weaponClass: 'melee' };
  if (type === 'armor') base.system = { armorBonus: 1, damageReduction: 1, equipped: false };
  if (type === 'ammo') base.system = { ammoKind: 'generic', quantity: 1 };
  if (type === 'gem') base.system = { gemType: 'Smoke', category: 'gem', gemSize: 'tiny', size: 'tiny', slotSize: 1, powerLevel: 1, corruption: 0 };
  if (type === 'condition') base.system = { statusId: 'smoke-condition', severity: 1, description: 'Smoke condition fixture.' };
  if (type === 'language') base.system = { description: 'Smoke language fixture.', spoken: true };
  if (type === 'service') base.system = { description: 'Smoke service fixture.', category: 'service' };
  return base;
}


async function sourceForItemType(type) {
  for (const packId of ITEM_SOURCE_PACKS) {
    const docs = await loadPackDocuments(packId).catch(() => []);
    const doc = docs.find((entry) => entry?.type === type);
    if (!doc) continue;
    const data = doc.toObject ? doc.toObject() : foundry.utils.deepClone(doc._source || doc);
    delete data._id;
    data.name = `Sheet Smoke ${type}`;
    return data;
  }
  return itemFixture(type);
}

registerSmokeBatchWhenReady('crichtonis.sheets', 'CRICHTONIS: Sheet Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      const documents = [];

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      afterEach(async () => {
        while (documents.length) await safeDeleteDocument(documents.pop());
      });

      describe('Crichtonis sheet smoke tests', function () {
        smokeIt(meta.batch, it, 'renders actor sheets for every actor type', async function () {
          const failures = [];
          for (const type of ACTOR_TYPES) {
            let actor = null;
            try {
              actor = await Actor.create({ name: `Sheet Smoke ${type}`, type });
              if (type === 'character') await actor.update({ 'system.creation.finalized': true }).catch(() => null);
              documents.push(actor);
              await renderAndClose(actor.sheet, expect);
            } catch (err) {
              failures.push(`${type}: ${String(err?.message || err)}`);
            }
          }
          if (failures.length) throw new Error(`Actor sheet render failures:\n${failures.join('\n')}`);
        });

        smokeIt(meta.batch, it, 'renders representative item sheets', async function () {
          const itemTypes = getItemTypes();
          const typesToTest = PRIORITY_ITEM_TYPES.filter((type) => itemTypes.includes(type));
          expect(typesToTest.length, 'item types to render').to.be.greaterThan(0);

          const failures = [];
          for (const type of typesToTest) {
            let item = null;
            try {
              const source = await sourceForItemType(type);
              item = await Item.create(source);
              documents.push(item);
              await renderAndClose(item.sheet, expect);
            } catch (err) {
              failures.push(`${type}: ${String(err?.message || err)}`);
              if (item) documents.push(item);
            }
          }
          if (failures.length) throw new Error(`Representative item sheet render failures:\n${failures.join('\n')}`);
        });

        smokeIt(meta.batch, it, 'renders embedded item sheets from a character inventory', async function () {
          const actor = await Actor.create({ name: 'Sheet Smoke Inventory Actor', type: 'character' });
          documents.push(actor);
          const weapon = (await actor.createEmbeddedDocuments('Item', [{ name: 'Sheet Smoke Embedded Weapon', type: 'weapon' }]))[0];
          expect(weapon).to.exist;
          await renderAndClose(weapon.sheet, expect);
        });

        smokeIt(meta.batch, it, 'renders a vendor-capable NPC sheet without throwing', async function () {
          const actor = await Actor.create({
            name: 'Sheet Smoke Vendor NPC',
            type: 'npc',
            system: { vendor: { enabled: true, vendorType: 'general-goods', currenciesAccepted: ['TC', 'barter'] } }
          });
          documents.push(actor);
          await renderAndClose(actor.sheet, expect);
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
