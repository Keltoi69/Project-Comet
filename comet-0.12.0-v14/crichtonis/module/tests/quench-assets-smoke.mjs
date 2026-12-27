import {
  registerSmokeBatchWhenReady,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-assets-smoke.mjs loaded');

const EXPECTED_DEFAULT_ICON_FOLDERS = [
  'Player Characters',
  'Items',
  'Non Player Characters',
  'Creatures',
  'Locations',
  'Maps',
  'Background Images',
  'Token Frames',
  'Feature Icons'
];


function normalizeFolderName(value) {
  return String(value || '').split(/[\\/]/).pop().toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

async function folderExists(rootPath, folder) {
  const normalized = normalizeFolderName(folder);
  const slug = normalized.replace(/ /g, '-');
  const candidates = [folder, normalized, slug].filter(Boolean);
  for (const candidate of candidates) {
    try {
      const result = await browse(`${rootPath}/${candidate}`);
      if (result) return true;
    } catch (_err) {
      // Try next spelling.
    }
    try {
      if (await fetchOk(`${rootPath}/${candidate}/.gitkeep`)) return true;
    } catch (_err) {
      // Try next spelling.
    }
  }
  return false;
}

async function browse(path) {
  const picker = foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
  if (!picker?.browse) throw new Error('Foundry FilePicker browse API is unavailable.');
  return picker.browse('data', path);
}

async function fetchOk(path) {
  const response = await fetch(path, { method: 'GET' });
  return response.ok;
}

registerSmokeBatchWhenReady('crichtonis.assets', 'CRICHTONIS: Asset and Icon Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after }) => {
      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));

      describe('Crichtonis asset and icon smoke tests', function () {
        smokeIt(meta.batch, it, 'keeps the default icon asset root browseable', async function () {
          const root = await browse('systems/crichtonis/assets/icons/defaults');
          expect(root, 'default icon root browse result').to.exist;
          expect(Array.isArray(root.files), 'default icon root files array').to.equal(true);
        });

        smokeIt(meta.batch, it, 'provides the requested default asset folder structure', async function () {
          const rootPath = 'systems/crichtonis/assets/icons/defaults';
          const root = await browse(rootPath);
          const dirs = new Set((root.dirs || []).map(normalizeFolderName));
          const missing = [];
          for (const folder of EXPECTED_DEFAULT_ICON_FOLDERS) {
            if (dirs.has(normalizeFolderName(folder))) continue;
            if (!(await folderExists(rootPath, folder))) missing.push(folder);
          }
          if (missing.length) throw new Error(`Missing default icon folders: ${missing.join(', ')}`);
        });

        smokeIt(meta.batch, it, 'resolves key fallback icons used by the system manifest and sheets', async function () {
          const paths = [
            'systems/crichtonis/assets/icons/defaults/actor-character.svg',
            'systems/crichtonis/assets/icons/defaults/actor-npc.svg',
            'systems/crichtonis/assets/icons/defaults/item-generic.svg',
            'systems/crichtonis/assets/icons/defaults/chat.svg',
            'systems/crichtonis/assets/icons/defaults/combat.svg',
            'systems/crichtonis/assets/icons/defaults/scene.svg'
          ];
          const missing = [];
          for (const path of paths) if (!(await fetchOk(path))) missing.push(path);
          if (missing.length) throw new Error(`Missing fallback icon files: ${missing.join(', ')}`);
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
