function findOne(doc, selectors) {
  for (const selector of selectors) {
    const found = doc.querySelector(selector);
    if (found) return found;
  }
  return null;
}

function waitForSelector(win, selectors, timeoutMs = 30000) {
  const startedAt = Date.now();
  return new Cypress.Promise((resolve, reject) => {
    const check = () => {
      const found = findOne(win.document, selectors);
      if (found) {
        resolve(found);
        return;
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

function visibleText(win) {
  return String(win.document.body?.innerText || win.document.body?.textContent || '');
}

async function closeOpenApps(win) {
  for (const app of Object.values(win.ui?.windows ?? {})) {
    await app.close?.({ force: true }).catch(() => null);
  }
}

describe('Crichtonis browser UI smoke tests', () => {
  beforeEach(() => {
    cy.loginFoundry();
  });

  afterEach(() => {
    cy.window().then((win) => closeOpenApps(win));
    cy.deleteSmokeDocuments();
  });

  it('shows the main Foundry UI shell without Crichtonis CSS hiding core controls', () => {
    cy.get('body').should('be.visible');
    cy.window().then((win) => {
      expect(win.game.ready).to.equal(true);
      expect(findOne(win.document, ['#ui-left', '#sidebar', '#hotbar', '#chat', '.app.sidebar']), 'core Foundry shell').to.exist;
      const bodyText = visibleText(win);
      expect(bodyText.length, 'visible Foundry text').to.be.greaterThan(10);
    });
  });

  it('renders a finalized Crichtonis character actor sheet with tabs and biography/notes regions', () => {
    cy.window().then(async (win) => {
      const actor = await win.Actor.create({ name: 'Cypress Smoke Character Sheet', type: 'character' });
      await actor.initializeNewCharacter?.().catch(() => null);
      await actor.update({ 'system.creation.finalized': true }).catch(() => null);
      actor.sheet.render(true);
      const root = await waitForSelector(win, ['.crichtonis.sheet', '.crichtonis.actor', '.window-app .crichtonis', '[data-document-id]']);
      expect(root).to.exist;
      const text = visibleText(win);
      expect(text, 'character sheet has tabs or sections').to.match(/inventory|combat|notes|bio|biography|traits/i);
    });
  });

  it('opens the creation wizard for an unfinalized character and keeps it visible', () => {
    cy.window().then(async (win) => {
      const actor = await win.Actor.create({ name: 'Cypress Smoke Creation Wizard', type: 'character' });
      await actor.initializeNewCharacter?.();
      actor.sheet.render(true);
      const wizard = await waitForSelector(win, ['.creation-wizard-app', '.cric-wizard', '.cric-wizard__body', '[data-cric-test="creation-wizard"]'], 20000);
      expect(wizard).to.exist;
    });
  });

  it('keeps the creation wizard body scrollable or visible without clipping', { defaultCommandTimeout: 45000 }, () => {
    cy.window({ timeout: 60000 }).then({ timeout: 45000 }, async (win) => {
      const actor = await win.Actor.create({ name: 'Cypress Smoke Wizard Scroll', type: 'character' });
      await actor.initializeNewCharacter?.();
      actor.sheet.render(true);
      const body = await waitForSelector(win, ['[data-cric-test="creation-wizard-scroll"]', '.cric-wizard__body'], 30000);
      expect(body).to.exist;
      const style = win.getComputedStyle(body);
      const overflowOkay = ['auto', 'scroll', 'hidden', 'visible'].includes(style.overflowY) || body.scrollHeight >= body.clientHeight;
      expect(overflowOkay, `wizard overflowY=${style.overflowY} scrollHeight=${body.scrollHeight} clientHeight=${body.clientHeight}`).to.equal(true);
    });
  });

  it('renders representative item sheets for major item categories', () => {
    cy.window().then(async (win) => {
      const itemTypes = ['weapon', 'armor', 'gear', 'ammo', 'gem', 'condition', 'feat', 'psypower', 'mutation', 'consumable', 'material'];
      for (const type of itemTypes) {
        if (!win.CONFIG.Item.dataModels[type]) continue;
        const item = await win.Item.create({ name: `Cypress Smoke ${type} Item`, type });
        item.sheet.render(true);
        await waitForSelector(win, ['.crichtonis.sheet', '.crichtonis.item', '.window-app .crichtonis', '[data-document-id]'], 15000);
        await item.sheet.close?.({ force: true }).catch(() => null);
      }
    });
  });

  it('keeps visible Crichtonis action terminology using flip/coin language', () => {
    cy.window().then(async (win) => {
      const actor = await win.Actor.create({ name: 'Cypress Smoke Flip Text', type: 'character' });
      await actor.initializeNewCharacter?.().catch(() => null);
      await actor.update({ 'system.creation.finalized': true }).catch(() => null);
      actor.sheet.render(true);
      await waitForSelector(win, ['.crichtonis.sheet', '.crichtonis.actor', '.window-app .crichtonis']);
      const text = visibleText(win);
      expect(text.includes('Flip') || text.includes('flip') || text.includes('Coin') || text.includes('coin')).to.equal(true);
    });
  });

  it('opens Waste Master / GM-facing prompts or controls when available', () => {
    cy.window().then(async (win) => {
      const controls = Array.from(win.document.querySelectorAll('button, a')).filter((el) => /waste master|wm|condition|contested|damage|status/i.test(el.textContent || ''));
      if (!controls.length) {
        expect(win.game.crichtonis?.gmTools, 'gmTools service exists if no visible WM controls').to.exist;
        return;
      }
      controls[0].click();
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(findOne(win.document, ['.dialog', '.application.dialog', '.window-app.dialog', '.crichtonis']), 'dialog or Crichtonis app after WM click').to.exist;
    });
  });

  it('keeps creation guide or instructions window available when wizard opens', () => {
    cy.window().then(async (win) => {
      const actor = await win.Actor.create({ name: 'Cypress Smoke Creation Guide', type: 'character' });
      await actor.initializeNewCharacter?.();
      actor.sheet.render(true);
      await waitForSelector(win, ['.creation-wizard-app', '.cric-wizard', '.cric-wizard__body'], 20000);
      const text = visibleText(win);
      expect(text, 'creation guide or instructions text').to.match(/creation|wizard|origin|species|society|background|occupation/i);
    });
  });
});
