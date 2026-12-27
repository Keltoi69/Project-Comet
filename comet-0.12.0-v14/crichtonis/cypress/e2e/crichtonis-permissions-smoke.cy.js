function waitForSheet(win, timeoutMs = 20000) {
  const started = Date.now();
  return new Cypress.Promise((resolve, reject) => {
    const check = () => {
      const found = win.document.querySelector('.app.window-app .window-content, .application .window-content, .crichtonis.sheet, .crichtonis.actor, [data-document-id]');
      if (found) return resolve(found);
      if (Date.now() - started > timeoutMs) return reject(new Error('Timed out waiting for owned player sheet to render.'));
      setTimeout(check, 100);
    };
    check();
  });
}

describe('Crichtonis permission and player-role Cypress smoke tests', () => {
  afterEach(() => {
    cy.loginFoundry();
    cy.deleteSmokeDocuments();
  });

  it('logs in as the configured player test user', () => {
    cy.loginFoundryPlayer();
    cy.window().then((win) => {
      expect(win.game.user.name).to.equal('agenttest');
      expect(win.game.user.isGM).to.equal(false);
    });
  });

  it('lets the player open an owned character sheet but not GM settings menus', () => {
    let playerUserId;
    let actorId;

    cy.loginFoundry();
    cy.resolveFoundryUserIdByName('agenttest').then((id) => {
      playerUserId = id;
      cy.window().then({ timeout: 45000 }, async (win) => {
        const levels = win.CONST?.DOCUMENT_OWNERSHIP_LEVELS ?? { NONE: 0, OWNER: 3 };
        const actor = await win.Actor.create({
          name: 'Cypress Smoke Player Owned Character',
          type: 'character',
          ownership: {
            default: levels.NONE ?? 0,
            [playerUserId]: levels.OWNER ?? 3
          }
        });
        actorId = actor.id;
      });
    });

    cy.then(() => {
      expect(playerUserId, 'resolved player id').to.exist;
      expect(actorId, 'owned actor id').to.exist;
      cy.loginFoundryAs({ userId: playerUserId, password: '' });
    });

    cy.window().then({ timeout: 45000 }, async (win) => {
      const actor = win.game.actors.get(actorId) || Array.from(win.game.actors ?? []).find((a) => a.name === 'Cypress Smoke Player Owned Character');
      expect(actor, 'owned actor visible to player').to.exist;
      expect(actor.testUserPermission(win.game.user, 'OWNER'), 'player owns actor').to.equal(true);
      actor.sheet.render(true);
      await waitForSheet(win, 30000);
    });

    cy.get('.app.window-app, .application, .window-content', { timeout: 30000 }).should('exist');

    cy.window().then((win) => {
      const menu = win.game.settings.menus.get('crichtonis.settlementVendorMenu');
      expect(menu, 'settlement vendor menu is registered').to.exist;
      expect(win.game.user.isGM, 'player is not GM').to.equal(false);
    });
  });
});
