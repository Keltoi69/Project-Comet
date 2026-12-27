const VIEWPORTS = [
  [1280, 720],
  [1920, 1080]
];

function assertCoreUiVisible() {
  cy.get('#sidebar, #ui-right', { timeout: 15000 }).should('be.visible');
  cy.get('#hotbar, #ui-bottom').should('exist');
  cy.get('#chat, #chat-log').should('exist');
}

describe('Crichtonis responsive and accessibility Cypress smoke tests', () => {
  beforeEach(() => {
    cy.loginFoundry();
  });

  afterEach(() => {
    cy.deleteSmokeDocuments();
  });

  for (const [width, height] of VIEWPORTS) {
    it(`keeps Foundry shell and Crichtonis character sheet usable at ${width}x${height}`, () => {
      cy.viewport(width, height);
      assertCoreUiVisible();

      cy.openCrichtonisActorSheet({ name: `Responsive Smoke Character ${width}x${height}`, type: 'character', system: { creation: { finalized: true } } });
      cy.get('.app.window-app, .application, .window-content', { timeout: 15000 }).should('be.visible');
      cy.get('button, input, select, textarea').should('exist');
    });
  }

  it('exposes visible labels or aria labels on primary Crichtonis sheet controls', () => {
    cy.viewport(1280, 720);
    cy.openCrichtonisActorSheet({ name: 'Accessibility Smoke Character', type: 'character', system: { creation: { finalized: true } } });
    cy.get('.app.window-app, .application, .window-content', { timeout: 15000 }).should('be.visible');

    cy.get('.crichtonis button, .creation-wizard-app button, .cric-wizard button').then(($buttons) => {
      const unlabeled = Array.from($buttons).filter((button) => {
        const text = String(button.textContent || '').trim();
        const aria = String(button.getAttribute('aria-label') || '').trim();
        const title = String(button.getAttribute('title') || '').trim();
        const inHeader = !!button.closest('.window-header, header.window-header');
        return !inHeader && !text && !aria && !title;
      });
      if (unlabeled.length) {
        const sample = unlabeled.slice(0, 20).map((button) => button.outerHTML).join('\n');
        throw new Error(`Unlabeled Crichtonis buttons: ${unlabeled.length}\n${sample}`);
      }
    });
  });

  it('captures Crichtonis-owned deprecation warnings for review', () => {
    cy.window().then((win) => {
      const events = win.__crichtonisConsoleEvents || [];
      const crichtonisEvents = events.filter((event) => /crichtonis|systems\/crichtonis/i.test(`${event.text}\n${event.stack}`));
      const deprecations = crichtonisEvents.filter((event) => /deprecated|Deprecated since/i.test(event.text));
      if (deprecations.length) {
        throw new Error(`Crichtonis-owned deprecation warnings captured:\n${deprecations.map((event) => event.text).join('\n')}`);
      }
    });
  });
});
