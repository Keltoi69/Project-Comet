import {
  registerSmokeBatchWhenReady,
  smokeIt,
  startSmokeRun,
  finishSmokeRun,
  loadPackDocuments
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-content-canon-smoke.mjs loaded');

const PROHIBITED_BORROWED_TERMS = [
  /\bstimpak\b/i,
  /\bstimpack\b/i,
  /\bpip-boy\b/i,
  /\bnuka\b/i,
  /\bmentats\b/i,
  /\bhyperion\b/i
];

async function packDocs(packId, { limit = 9999 } = {}) {
  return loadPackDocuments(packId, { limit });
}


function plainText(value) {
  const div = document.createElement('div');
  div.innerHTML = String(value || '');
  return div.textContent || div.innerText || '';
}

function descriptionOf(doc) {
  return plainText(doc.system?.description || doc.system?.text || doc.system?.body || doc.system?.summary || doc.description || '');
}

registerSmokeBatchWhenReady('crichtonis.contentCanon', 'CRICHTONIS: Content Canon Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after }) => {
      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));

      describe('Crichtonis content canon smoke tests', function () {
        smokeIt(meta.batch, it, 'keeps equipment content free of prohibited borrowed setting terms', async function () {
          const packIds = [
            'crichtonis.crichtonis-core-equipment',
            'crichtonis.crichtonis-consumables-materials',
            'crichtonis.crichtonis-gems'
          ];
          const offenders = [];
          for (const packId of packIds) {
            const docs = await packDocs(packId);
            for (const doc of docs) {
              const haystack = `${doc.name}\n${descriptionOf(doc)}\n${plainText(doc.system?.notes || '')}`;
              const hit = PROHIBITED_BORROWED_TERMS.find((rx) => rx.test(haystack));
              if (hit) offenders.push(`${packId}:${doc.name} matched ${hit}`);
            }
          }
          if (offenders.length) throw new Error(`Borrowed/prohibited setting terms found:\n${offenders.slice(0, 50).join('\n')}`);
        });

        smokeIt(meta.batch, it, 'keeps languages reference records structured', async function () {
          const docs = await packDocs('crichtonis.crichtonis-languages-reference');
          expect(docs.length, 'language reference record count').to.be.greaterThan(0);
          const failures = [];
          for (const doc of docs) {
            const slug = doc.system?.slug || doc.system?.id || doc.system?.languageId || doc.name;
            if (!String(slug || '').trim()) failures.push(`${doc.name}: missing slug/id`);
            if (!descriptionOf(doc).trim()) failures.push(`${doc.name}: missing description/body`);
          }
          if (failures.length) throw new Error(`Language reference records incomplete:\n${failures.join('\n')}`);
        });

        smokeIt(meta.batch, it, 'keeps conditions reference records mechanically usable', async function () {
          const docs = await packDocs('crichtonis.crichtonis-conditions');
          expect(docs.length, 'condition record count').to.be.greaterThan(0);
          const failures = [];
          for (const doc of docs) {
            if (!String(doc.img || '').trim()) failures.push(`${doc.name}: missing icon`);
            if (!descriptionOf(doc).trim()) failures.push(`${doc.name}: missing description`);
          }
          if (failures.length) throw new Error(`Condition records incomplete:\n${failures.slice(0, 60).join('\n')}`);
        });

        smokeIt(meta.batch, it, 'keeps adversary records with usable combat-facing data', async function () {
          const docs = await packDocs('crichtonis.crichtonis-adversaries');
          expect(docs.length, 'adversary count').to.be.greaterThan(0);
          const failures = [];
          for (const doc of docs) {
            const system = doc.system || {};
            const hasStats = system.stats || system.attributes || system.traits;
            if(doc.type==='vehicle'){
              const pair=doc.getFlag('crichtonis','cometMountedPair');
              const rider=docs.find(d=>d.id===pair?.riderId);
              if(!hasStats||!system.vehicle||!system.assetSystems||!rider||rider.getFlag('crichtonis','cometMountedPair')?.vehicleId!==doc.id)failures.push(doc.name+': missing vehicle profile or reciprocal rider');
              continue;
            }
            const hasAttacks = (doc.items && doc.items.size > 0) || Array.isArray(system.attacks) || system.attack || system.tactics;
            if (!hasStats) failures.push(`${doc.name}: missing stats/attributes`);
            if (!hasAttacks) failures.push(`${doc.name}: missing attacks/tactics/items`);
          }
          if (failures.length) throw new Error(`Adversary records incomplete:\n${failures.slice(0, 60).join('\n')}`);
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
