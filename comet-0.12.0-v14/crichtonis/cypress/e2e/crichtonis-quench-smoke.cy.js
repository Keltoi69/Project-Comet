const CRICHTONIS_SMOKE_BATCHES = [
  'crichtonis.smoke',
  'crichtonis.build',
  'crichtonis.content',
  'crichtonis.contentQuality',
  'crichtonis.contentCanon',
  'crichtonis.sheets',
  'crichtonis.creation',
  'crichtonis.creationMatrix',
  'crichtonis.mechanics',
  'crichtonis.effects',
  'crichtonis.encounter',
  'crichtonis.scene',
  'crichtonis.dragdrop',
  'crichtonis.permissions',
  'crichtonis.settings',
  'crichtonis.assets',
  'crichtonis.chat',
  'crichtonis.uiLayout',
  'crichtonis.cleanup',
  'crichtonis.deprecations',
  'crichtonis.migrations',
  'crichtonis.regression'
];

const QUENCH_ALL_BATCHES_TIMEOUT_MS = 900000;

function isKnownQuenchResultsUiError(err) {
  const message = String(err?.message || '');
  const stack = String(err?.stack || '');
  return message.includes('Cannot read properties of undefined') && message.includes('querySelector') && stack.includes('QuenchResults');
}

async function guardQuenchResultsUi(win) {
  for (const value of Object.values(win.quench ?? {})) {
    if (!value || typeof value !== 'object') continue;
    const proto = Object.getPrototypeOf(value);
    if (!proto) continue;

    if (typeof proto._setElementDisabled === 'function' && !proto.__crichtonisGuardedSetElementDisabled) {
      const original = proto._setElementDisabled;
      proto.__crichtonisGuardedSetElementDisabled = true;
      proto._setElementDisabled = function (...args) {
        try {
          if (!this.element) return;
          return original.apply(this, args);
        } catch (err) {
          if (isKnownQuenchResultsUiError(err)) return;
          throw err;
        }
      };
    }

    if (typeof proto.handleRunBegin === 'function' && !proto.__crichtonisGuardedHandleRunBegin) {
      const original = proto.handleRunBegin;
      proto.__crichtonisGuardedHandleRunBegin = true;
      proto.handleRunBegin = function (...args) {
        try {
          return original.apply(this, args);
        } catch (err) {
          if (isKnownQuenchResultsUiError(err)) return;
          throw err;
        }
      };
    }
  }
}

function waitForFinishedRuns(win, batches, timeoutMs) {
  const startedAt = Date.now();
  return new Cypress.Promise((resolve, reject) => {
    const check = () => {
      const runs = win.crichtonisSmokeRuns || {};
      const missing = batches.filter((batch) => !runs[batch]);
      const unfinished = batches.filter((batch) => runs[batch] && !runs[batch].finishedAt);
      if (!missing.length && !unfinished.length) {
        resolve(runs);
        return;
      }
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error([
          'Timed out waiting for Crichtonis smoke batches to finish.',
          `Missing: ${missing.join(', ') || '(none)'}`,
          `Unfinished: ${unfinished.join(', ') || '(none)'}`,
          `Registered: ${(win.crichtonisRegisteredSmokeBatches || []).join(', ') || '(none)'}`,
          `Current runs: ${JSON.stringify(runs, null, 2)}`,
          `Last Quench report: ${JSON.stringify(win.crichtonisLastQuenchReport || null, null, 2)}`
        ].join('\n')));
        return;
      }
      setTimeout(check, 250);
    };
    check();
  });
}

function summarizeRunFailures(runs) {
  const failed = [];
  const missing = [];
  for (const batch of CRICHTONIS_SMOKE_BATCHES) {
    const run = runs?.[batch];
    if (!run) {
      missing.push(batch);
      continue;
    }
    if (run.tests <= 0 || run.failures !== 0) failed.push(run);
  }

  if (!missing.length && !failed.length) return '';

  const chunks = [];
  if (missing.length) chunks.push(`Missing run records: ${missing.join(', ')}`);
  for (const run of failed) {
    chunks.push([
      `${run.batch}: ${run.failures} failure(s), ${run.passes}/${run.tests} passing`,
      JSON.stringify(run.failureDetails || [], null, 2)
    ].join('\n'));
  }
  return chunks.join('\n\n');
}

describe('Crichtonis complete Quench smoke suite', () => {
  before(() => {
    cy.loginFoundry();
    cy.waitForCrichtonisSmokeBatches(CRICHTONIS_SMOKE_BATCHES);
  });

  after(() => {
    cy.deleteSmokeDocuments();
  });

  it('loads the Crichtonis system and registers all smoke batches', () => {
    cy.window().then((win) => {
      expect(win.game.system.id).to.equal('crichtonis');
      expect(win.game.crichtonis).to.exist;
      const registered = new Set(win.crichtonisRegisteredSmokeBatches || []);
      for (const batch of CRICHTONIS_SMOKE_BATCHES) expect(registered.has(batch), `${batch} registered`).to.equal(true);
    });
  });

  it('runs all Crichtonis Quench smoke batches with zero failures', { defaultCommandTimeout: QUENCH_ALL_BATCHES_TIMEOUT_MS + 60000 }, () => {
    cy.window({ timeout: 60000 }).then({ timeout: QUENCH_ALL_BATCHES_TIMEOUT_MS + 60000 }, async (win) => {
      expect(win.quench, 'Quench global').to.exist;
      win.crichtonisSmokeRuns = {};
      win.crichtonisLastQuenchReport = null;
      await guardQuenchResultsUi(win);
      await win.quench.runBatches(CRICHTONIS_SMOKE_BATCHES, { json: true });
      const runs = await waitForFinishedRuns(win, CRICHTONIS_SMOKE_BATCHES, 30000);
      const details = summarizeRunFailures(runs);
      if (details) throw new Error(`Crichtonis Quench smoke failures:\n\n${details}`);
    });
  });
});
