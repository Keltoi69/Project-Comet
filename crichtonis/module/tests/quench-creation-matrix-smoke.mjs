import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  safeCloseApplication,
  smokeIt,
  startSmokeRun,
  finishSmokeRun,
  waitForApplicationRender,
  queryApplication
} from './smoke-test-utils.mjs';
import { openCrichtonisCreationWizard } from '../sheets/creation-wizard.mjs';

console.log('Crichtonis | quench-creation-matrix-smoke.mjs loaded');

const REPRESENTATIVE_PATHS = [
  { name: 'Human baseline path', speciesName: /human/i },
  { name: 'Squamch representative path', speciesName: /squamch/i },
  { name: 'Mutant representative path', optionName: /mutation|mutant/i },
  { name: 'Psy representative path', optionName: /psy|power/i },
  { name: 'Language-selection representative path', optionName: /language|linguist/i }
];

async function packSearch(packId, matcher) {
  const pack = game.packs.get(packId);
  if (!pack) return null;
  const index = await pack.getIndex();
  const entries = Array.isArray(index?.contents) ? index.contents : Array.from(index.values?.() ?? []);
  const entry = entries.find((e) => matcher.test(String(e.name || '')));
  if (!entry) return null;
  return pack.getDocument(entry._id || entry.id);
}

function rootOf(app) {
  return app?.element?.querySelector ? app.element : app?.element?.[0] || null;
}

registerSmokeBatchWhenReady('crichtonis.creationMatrix', 'CRICHTONIS: Character Creation Matrix Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;
      let app = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        await safeCloseApplication(app);
        app = null;
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis character creation matrix smoke tests', function () {
        smokeIt(meta.batch, it, 'loads representative creation source records for matrix paths', async function () {
          const failures = [];
          for (const path of REPRESENTATIVE_PATHS) {
            let doc = null;
            if (path.speciesName) doc = await packSearch('crichtonis.crichtonis-origins', path.speciesName);
            if (!doc && path.optionName) {
              doc = await packSearch('crichtonis.crichtonis-feats', path.optionName)
                || await packSearch('crichtonis.crichtonis-mutations', path.optionName)
                || await packSearch('crichtonis.crichtonis-psy-powers', path.optionName)
                || await packSearch('crichtonis.crichtonis-languages-reference', path.optionName);
            }
            if (!doc) failures.push(`${path.name}: no representative source document found`);
          }
          if (failures.length) throw new Error(`Representative creation matrix source gaps:\n${failures.join('\n')}`);
        });

        smokeIt(meta.batch, it, 'initializes multiple representative creation actors without resetting base data', async function () {
          for (const path of REPRESENTATIVE_PATHS.slice(0, 3)) {
            actor = await createLegacySmokeActor({ name: `Matrix Smoke ${path.name}`, type: 'character' });
            await actor.initializeNewCharacter?.();
            expect(actor.system?.creation, `${path.name} creation data`).to.exist;
            await safeDeleteDocument(actor);
            actor = null;
          }
        });

        smokeIt(meta.batch, it, 'opens the creation wizard for a representative actor', async function () {
          actor = await createLegacySmokeActor({ name: 'Matrix Smoke Wizard Actor', type: 'character' });
          await actor.initializeNewCharacter?.();
          app = openCrichtonisCreationWizard(actor, { force: true });
          expect(await waitForApplicationRender(app, { timeoutMs: 8000 }), 'creation wizard rendered').to.equal(true);
          expect(queryApplication(app, ['button', 'input', 'select']), 'wizard interactive controls').to.exist;
        });

        smokeIt(meta.batch, it, 'keeps reference-only species and society kit records out of generic gear drop logic', async function () {
          const packs = ['crichtonis.crichtonis-origins', 'crichtonis.crichtonis-core-equipment'];
          const failures = [];
          for (const packId of packs) {
            const pack = game.packs.get(packId);
            if (!pack) continue;
            const index = await pack.getIndex();
            const entries = Array.isArray(index?.contents) ? index.contents : Array.from(index.values?.() ?? []);
            for (const entry of entries) {
              const doc = await pack.getDocument(entry._id || entry.id);
              if (!doc) continue;
              const isReferenceOnly = doc.system?.referenceOnly === true || doc.system?.recordRole === 'reference' || doc.system?.record_role === 'reference' || doc.type === 'species' || doc.type === 'society';
              const looksLikeGear = ['gear', 'tool', 'container', 'kit'].includes(doc.type);
              const searchable = doc.system?.creationSearchable === true || doc.system?.applyOnDrop === true;
              const scope = String(doc.system?.creationSearchableScope || '').toLowerCase();
              const gmOnly = /gm|reference/.test(scope);
              if (isReferenceOnly && looksLikeGear && searchable && !gmOnly) failures.push(`${packId}:${doc.name} is reference-only, gear-like, and still generally searchable/drop-enabled`);
            }
          }
          if (failures.length) throw new Error(`Reference-only creation kit leakage detected:\n${failures.slice(0, 50).join('\n')}`);
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
