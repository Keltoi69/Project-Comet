import {
  registerSmokeBatchWhenReady,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-settings-smoke.mjs loaded');

function crichtonisSettings() {
  return Array.from(game.settings.settings ?? new Map()).filter(([key]) => key.startsWith('crichtonis.'));
}

function crichtonisMenus() {
  return Array.from(game.settings.menus ?? new Map()).filter(([key]) => key.startsWith('crichtonis.'));
}

registerSmokeBatchWhenReady('crichtonis.settings', 'CRICHTONIS: World Settings Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after }) => {
      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));

      describe('Crichtonis world settings smoke tests', function () {
        smokeIt(meta.batch, it, 'registers Crichtonis world/client settings', function () {
          const settings = crichtonisSettings();
          expect(settings.length, 'registered Crichtonis settings').to.be.greaterThan(0);
          const keys = settings.map(([key]) => key);
          expect(keys, 'settlement vendor enable setting').to.include('crichtonis.settlementVendorsEnabled');
        });

        smokeIt(meta.batch, it, 'keeps all registered setting defaults readable', function () {
          const failures = [];
          for (const [key, config] of crichtonisSettings()) {
            try {
              const [namespace, settingKey] = key.split('.');
              const value = game.settings.get(namespace, settingKey);
              if (value === undefined && config.default === undefined) failures.push(`${key}: undefined value and default`);
            } catch (err) {
              failures.push(`${key}: ${String(err?.message || err)}`);
            }
          }
          if (failures.length) throw new Error(`Unreadable Crichtonis settings:\n${failures.join('\n')}`);
        });

        smokeIt(meta.batch, it, 'registers valid Crichtonis settings menus', function () {
          const menus = crichtonisMenus();
          expect(menus.length, 'registered Crichtonis setting menus').to.be.greaterThan(0);
          const failures = [];
          for (const [key, menu] of menus) {
            if (typeof menu.type !== 'function') failures.push(`${key}: menu type is not a function`);
            if (!menu.name) failures.push(`${key}: menu name missing`);
            if (!menu.label) failures.push(`${key}: menu label missing`);
          }
          if (failures.length) throw new Error(`Invalid Crichtonis settings menus:\n${failures.join('\n')}`);
        });

        smokeIt(meta.batch, it, 'documents optional settings with user-facing hints where configured', function () {
          const missingHints = [];
          for (const [key, config] of crichtonisSettings()) {
            if (config.config === true && !String(config.hint || '').trim()) missingHints.push(key);
          }
          if (missingHints.length) {
            throw new Error(`Config-visible Crichtonis settings missing hints: ${missingHints.join(', ')}`);
          }
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
