import {
  getActorTypes,
  getItemTypes,
  registerSmokeBatchWhenReady,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-build-smoke.mjs loaded');

async function loadSystemManifest() {
  const response = await fetch('systems/crichtonis/system.json');
  if (!response.ok) throw new Error(`Unable to fetch system.json: HTTP ${response.status}`);
  return response.json();
}

async function fetchText(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.text();
}

registerSmokeBatchWhenReady('crichtonis.build', 'CRICHTONIS: Build Compatibility Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after }) => {
      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));

      describe('Crichtonis build compatibility smoke tests', function () {
        smokeIt(meta.batch, it, 'keeps the system manifest V14-compatible', async function () {
          const manifest = await loadSystemManifest();
          expect(manifest.id, 'system id').to.equal('crichtonis');
          expect(String(manifest.version || ''), 'system version').to.match(/^\d+\.\d+\.\d+/);
          expect(manifest.compatibility, 'compatibility block').to.exist;
          expect(String(manifest.compatibility.minimum), 'minimum compatibility').to.match(/^14/);
          expect(String(manifest.compatibility.minimum), 'minimum supported Foundry build').to.equal('14.371');
          expect(String(manifest.compatibility.verified), 'declared compatibility target').to.equal('14.371');
          expect(String(manifest.compatibility.maximum), 'maximum supported Foundry build').to.equal('14.371');
          expect(String(manifest.version), 'semantic version (including a development prerelease)').to.match(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?$/);
          expect(manifest.manifestPlusVersion, 'manifestPlusVersion removed').to.equal(undefined);
        });

        smokeIt(meta.batch, it, 'keeps expected Actor document types registered', function () {
          const actorTypes = getActorTypes();
          for (const type of ['character', 'npc', 'companion', 'vehicle']) {
            expect(actorTypes, `Actor type ${type}`).to.include(type);
          }
        });

        smokeIt(meta.batch, it, 'keeps expected Item document types registered including ammo', function () {
          const itemTypes = getItemTypes();
          const required = [
            'weapon', 'armor', 'gear', 'ammo', 'feat', 'psypower', 'mutation', 'augmentation',
            'mount', 'vehicle', 'trinket', 'gem', 'condition', 'society', 'background', 'species',
            'occupation', 'consumable', 'material', 'tool', 'container', 'mountModule', 'kit',
            'language', 'action', 'armorMod', 'reference', 'skill', 'spellbrand', 'printPlate',
            'synapsearm', 'service', 'toilerAffinity'
          ];
          for (const type of required) expect(itemTypes, `Item type ${type}`).to.include(type);
        });

        smokeIt(meta.batch, it, 'keeps expected sheet classes and services registered', function () {
          expect(game.crichtonis, 'game.crichtonis namespace').to.exist;
          for (const key of ['combat', 'conditions', 'movement', 'gems', 'languages', 'settlements', 'controlledAssets', 'vehicleCombat', 'gmTools']) {
            expect(game.crichtonis[key], `game.crichtonis.${key}`).to.exist;
          }
          expect(CONFIG.Actor.trackableAttributes?.character, 'character trackable attributes').to.exist;
          expect(CONFIG.Actor.trackableAttributes?.npc, 'npc trackable attributes').to.exist;
        });

        smokeIt(meta.batch, it, 'keeps required sheet and wizard templates loadable', async function () {
          const paths = [
            'systems/crichtonis/templates/actor/character-sheet.hbs',
            'systems/crichtonis/templates/actor/npc-sheet.hbs',
            'systems/crichtonis/templates/actor/companion-sheet.hbs',
            'systems/crichtonis/templates/actor/vehicle-sheet.hbs',
            'systems/crichtonis/templates/actor/creation-wizard.hbs',
            'systems/crichtonis/templates/item/item-sheet.hbs',
            'systems/crichtonis/templates/actor/partials/durability-conditions.hbs',
            'systems/crichtonis/templates/actor/partials/asset-cargo-panel.hbs',
            'systems/crichtonis/templates/actor/partials/vendor-stock-services.hbs'
          ];
          for (const path of paths) {
            const text = await fetchText(path);
            expect(text.length, `${path} has content`).to.be.greaterThan(50);
          }
        });

        smokeIt(meta.batch, it, 'keeps notes and biography fields represented in the actor sheet template', async function () {
          const text = await fetchText('systems/crichtonis/templates/actor/character-sheet.hbs');
          expect(text, 'biography field').to.match(/biography/i);
          expect(text, 'notes field').to.match(/notes/i);
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
