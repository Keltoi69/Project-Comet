const FOUNDRY_GM_USER_ID = 'BTwoc2DBN9Pkk2hA';
const FOUNDRY_GM_PASSWORD = '';
const FOUNDRY_PLAYER_USER_NAME = 'agenttest';
const FOUNDRY_PLAYER_PASSWORD = '';

function isKnownIgnorableFoundryHarnessException(err) {
  const message = String(err?.message || '');
  const stack = String(err?.stack || '');

  const isKnownQuenchResultsUiError =
    message.includes('Cannot read properties of undefined') &&
    message.includes('querySelector') &&
    stack.includes('QuenchResults');

  const isCanvasRaceDuringSmoke =
    message.includes("Cannot read properties of undefined (reading 'addChild')") &&
    (stack.includes('GridLayer.addHighlightLayer') || stack.includes('TokenRuler.draw'));

  const isNotificationRaceDuringSmoke =
    message.includes("Cannot set properties of null (setting 'hidden')") &&
    stack.includes('postNotification');

  const isSceneSwitchRace =
    message.includes('You cannot switch Scenes until resources finish loading');

  return isKnownQuenchResultsUiError || isCanvasRaceDuringSmoke || isNotificationRaceDuringSmoke || isSceneSwitchRace;
}

Cypress.on('uncaught:exception', (err) => {
  if (isKnownIgnorableFoundryHarnessException(err)) {
    console.warn('Cypress ignored known Foundry/Quench harness exception:', err);
    return false;
  }

  return true;
});

Cypress.on('window:before:load', (win) => {
  win.__crichtonisConsoleEvents = [];
  for (const level of ['warn', 'error']) {
    const original = win.console[level];
    win.console[level] = function (...args) {
      try {
        win.__crichtonisConsoleEvents.push({
          level,
          text: args.map((arg) => {
            if (typeof arg === 'string') return arg;
            try { return JSON.stringify(arg); } catch { return String(arg); }
          }).join(' '),
          stack: new Error().stack
        });
      } catch {
        // Do not let console capture break Foundry.
      }
      return original.apply(this, args);
    };
  }
});

function toFoundryRealmObject(win, value) {
  if (value === undefined || value === null) return value;
  return win.JSON.parse(win.JSON.stringify(value));
}

function patchCreateMethod(win, cls, label) {
  if (!cls || cls.__crichtonisNativeCreatePatched) return;
  cls.__crichtonisNativeCreatePatched = true;

  if (typeof cls.create === 'function') {
    const originalCreate = cls.create.bind(cls);
    cls.create = function (data, operation) {
      return originalCreate(toFoundryRealmObject(win, data), toFoundryRealmObject(win, operation));
    };
  }

  if (typeof cls.createDocuments === 'function') {
    const originalCreateDocuments = cls.createDocuments.bind(cls);
    cls.createDocuments = function (data, operation) {
      return originalCreateDocuments(toFoundryRealmObject(win, data), toFoundryRealmObject(win, operation));
    };
  }

  console.log(`Crichtonis Cypress | Patched ${label}.create/createDocuments for Foundry window realm data.`);
}

Cypress.Commands.add('patchFoundryDocumentFactories', () => {
  cy.window({ timeout: 60000 }).then((win) => {
    if (win.__crichtonisDocumentFactoriesPatched) return;
    win.__crichtonisDocumentFactoriesPatched = true;

    patchCreateMethod(win, win.Actor, 'Actor');
    patchCreateMethod(win, win.Item, 'Item');
    patchCreateMethod(win, win.Scene, 'Scene');
    patchCreateMethod(win, win.Combat, 'Combat');
    patchCreateMethod(win, win.ChatMessage, 'ChatMessage');
  });
});

Cypress.Commands.add('waitForFoundry', () => {
  cy.location('pathname', { timeout: 60000 }).should('include', '/game');

  cy.window({ timeout: 60000 }).should((win) => {
    expect(win.game, 'Foundry game object').to.exist;
    expect(win.game.ready, 'Foundry ready').to.equal(true);
  });
});

Cypress.Commands.add('loginFoundryAs', ({ userId, password = '' }) => {
  if (!userId) throw new Error('loginFoundryAs requires a userId.');

  cy.clearCookies();

  cy.request({ method: 'GET', url: '/join', failOnStatusCode: false }).then((getResponse) => {
    cy.log(`GET /join status: ${getResponse.status}`);
  });

  cy.request({
    method: 'POST',
    url: '/join',
    form: true,
    followRedirect: false,
    failOnStatusCode: false,
    body: {
      action: 'join',
      userid: userId,
      user: userId,
      password
    }
  }).then((postResponse) => {
    cy.log(`POST /join status: ${postResponse.status}`);
    if (![200, 302, 303].includes(postResponse.status)) {
      cy.writeFile('cypress/join-post-response.html', String(postResponse.body ?? ''));
      throw new Error(`POST /join returned unexpected status ${postResponse.status}.`);
    }
  });

  cy.visit('/game', { failOnStatusCode: false });

  cy.location('pathname', { timeout: 15000 }).then((pathname) => {
    if (!pathname.includes('/game')) {
      cy.writeFile('cypress/join-failed-location.txt', pathname);
      throw new Error(`Foundry did not enter /game after POST /join. Current path is ${pathname}.`);
    }
  });

  cy.waitForFoundry();
  cy.patchFoundryDocumentFactories();
});

Cypress.Commands.add('loginFoundry', () => {
  cy.loginFoundryAs({ userId: FOUNDRY_GM_USER_ID, password: FOUNDRY_GM_PASSWORD });
});

Cypress.Commands.add('resolveFoundryUserIdByName', (name = FOUNDRY_PLAYER_USER_NAME) => {
  cy.window().then((win) => {
    const user = Array.from(win.game.users ?? []).find((candidate) => String(candidate.name || '').toLowerCase() === String(name).toLowerCase());
    expect(user, `Foundry user named ${name}`).to.exist;
    return user.id;
  });
});

Cypress.Commands.add('loginFoundryPlayer', () => {
  cy.loginFoundry();
  cy.resolveFoundryUserIdByName(FOUNDRY_PLAYER_USER_NAME).then((playerUserId) => {
    cy.loginFoundryAs({ userId: playerUserId, password: FOUNDRY_PLAYER_PASSWORD });
    cy.window().then((win) => {
      expect(win.game.user.name, 'logged-in player user name').to.equal(FOUNDRY_PLAYER_USER_NAME);
      expect(win.game.user.isGM, 'player is not GM').to.equal(false);
    });
  });
});

Cypress.Commands.add('deleteSmokeDocuments', () => {
  cy.window().then({ timeout: 60000 }, async (win) => {
    const actorPrefix = /^(Quench|Sheet|Creation|Mechanics|Regression|Cypress|Permission|Scene|Encounter|Effect|Drag Drop|Matrix|Cleanup|Responsive|Accessibility|UI Layout) Smoke/;
    const itemPrefix = /^(Quench|Sheet|Creation|Mechanics|Regression|Cypress|Permission|Scene|Encounter|Effect|Drag Drop|Matrix|Cleanup|Responsive|Accessibility|UI Layout) Smoke/;
    const scenePrefix = /^(Scene|Encounter|Cleanup|Cypress|UI Layout) Smoke/;

    for (const actor of Array.from(win.game.actors ?? [])) {
      if (actorPrefix.test(actor.name || '')) await actor.delete().catch(() => null);
    }

    for (const item of Array.from(win.game.items ?? [])) {
      if (itemPrefix.test(item.name || '')) await item.delete().catch(() => null);
    }

    for (const scene of Array.from(win.game.scenes ?? [])) {
      if (scenePrefix.test(scene.name || '')) await scene.delete().catch(() => null);
    }
  });
});

function waitForSelectorInWindow(win, selectors, timeoutMs = 15000) {
  const startedAt = Date.now();
  return new Cypress.Promise((resolve, reject) => {
    const check = () => {
      for (const selector of selectors) {
        const found = win.document.querySelector(selector);
        if (found) {
          resolve(found);
          return;
        }
      }
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error(`Timed out waiting for selectors: ${selectors.join(', ')}`));
        return;
      }
      setTimeout(check, 100);
    };
    check();
  });
}

Cypress.Commands.add('openCrichtonisActorSheet', (actorData = { name: 'Cypress Smoke Character', type: 'character' }) => {
  cy.window({ timeout: 60000 }).then({ timeout: 45000 }, async (win) => {
    const actor = await win.Actor.create(actorData);
    win.__crichtonisLastActorId = actor.id;
    actor.sheet.render(true);
    await waitForSelectorInWindow(win, ['.app.window-app .window-content', '.application .window-content', '.crichtonis.sheet', '.crichtonis.actor', '[data-document-id]'], 30000);
  });
});

Cypress.Commands.add('waitForCrichtonisSmokeBatches', (batches) => {
  cy.window({ timeout: 60000 }).should((win) => {
    const registered = new Set(win.crichtonisRegisteredSmokeBatches || []);
    const missing = batches.filter((batch) => !registered.has(batch));
    expect(missing, `registered smoke batches; current=${Array.from(registered).join(', ')}`).to.deep.equal([]);
  });
});
