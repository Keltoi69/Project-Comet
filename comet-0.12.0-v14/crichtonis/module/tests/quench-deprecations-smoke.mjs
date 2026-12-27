import {
  registerSmokeBatchWhenReady,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-deprecations-smoke.mjs loaded');

async function fetchText(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.text();
}

registerSmokeBatchWhenReady('crichtonis.deprecations', 'CRICHTONIS: V14 Deprecation Budget Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after }) => {
      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));

      describe('Crichtonis V14 deprecation budget smoke tests', function () {
        smokeIt(meta.batch, it, 'does not use global loadTemplates in crichtonis.mjs', async function () {
          const text = await fetchText('systems/crichtonis/crichtonis.mjs');
          expect(text, 'global loadTemplates should be migrated to foundry.applications.handlebars.loadTemplates').to.not.match(/[^A-Za-z0-9_.]loadTemplates\s*\(/);
        });

        smokeIt(meta.batch, it, 'does not register deprecated renderChatMessage hook from Crichtonis-owned code', async function () {
          const paths = [
            'systems/crichtonis/crichtonis.mjs',
            'systems/crichtonis/module/services/language-chat-service.mjs',
            'systems/crichtonis/module/services/chat-workflow-service.mjs',
            'systems/crichtonis/module/services/combat-service.mjs'
          ];
          const offenders = [];
          for (const path of paths) {
            const response = await fetch(path);
            if (!response.ok) continue;
            const text = await response.text();
            if (/Hooks\.on\s*\(\s*['"]renderChatMessage['"]/.test(text)) offenders.push(path);
          }
          if (offenders.length) throw new Error(`Deprecated renderChatMessage hooks found in: ${offenders.join(', ')}`);
        });

        smokeIt(meta.batch, it, 'uses V14 namespaced application APIs where available', function () {
          expect(foundry.applications?.handlebars?.loadTemplates, 'namespaced loadTemplates').to.be.a('function');
          expect(foundry.applications?.ux?.SearchFilter, 'namespaced SearchFilter').to.exist;
          expect(foundry.applications?.apps?.FilePicker?.implementation, 'namespaced FilePicker implementation').to.exist;
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
