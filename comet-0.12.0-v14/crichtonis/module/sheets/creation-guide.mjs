const { HandlebarsApplicationMixin } = foundry.applications.api;

const GUIDE_INSTANCES = new Map();
const guideSections = [
  {
    title: 'How to use creation',
    bullets: [
      'Initialize New Actor once to reset the Crichtonis survivor to a clean baseline.',
      'Choose Species, Society, Background, and Occupation from the dropdowns before applying kits.',
      'Apply Selected Kits layers the chosen Crichtonis packages onto the actor and populates pending choices.',
      'Spend Free Stat Points before finalizing, then resolve any pending kit choices.'
    ]
  },
  {
    title: 'What to watch for',
    bullets: [
      'If a dropdown looks wrong, select the intended option and then click Apply Selected Kits again.',
      'If kit items duplicate, use Clear Kit Items and re-apply the packages.',
      'Do not finalize while warnings or unresolved choices remain.'
    ]
  }
];

export function getCrichtonisCreationGuide(actor) {
  return actor ? GUIDE_INSTANCES.get(actor.uuid) ?? null : null;
}

export function closeCrichtonisCreationGuide(actor) {
  const app = getCrichtonisCreationGuide(actor);
  if (app) app.close();
}

export async function syncCrichtonisCreationGuide(sheetApp) {
  const actor = sheetApp?.actor ?? sheetApp?.document;
  // The creation wizard now carries its own instructions in the left sidebar.
  // Keep this compatibility hook as a no-op so older callers do not open a second guide window.
  if (actor) closeCrichtonisCreationGuide(actor);
  return null;
}

export class CrichtonisCreationGuideApp extends HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  constructor(options={}) {
    super(options);
    this.actor = options.actor;
    this.sheetApp = options.sheetApp;
  }

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS ?? {}, {
    id: 'crichtonis-creation-guide',
    classes: ['crichtonis', 'creation-guide-app'],
    tag: 'section',
    position: { width: 360, height: 560 },
    window: { title: 'Crichtonis Creation Guide', resizable: true }
  });

  static PARTS = {
    body: {
      template: 'systems/crichtonis/templates/actor/creation-guide.hbs',
      root: true,
      scrollable: ['.cric-guide__scroll']
    }
  };

  async _prepareContext(options) {
    const system = this.actor?.system ?? {};
    return {
      actor: this.actor,
      system,
      sections: guideSections,
      warnings: this.actor?.getBuildWarnings?.() ?? [],
      summary: [
        ['Species', system.species || '—'],
        ['Society', system.society || '—'],
        ['Background', system.background || '—'],
        ['Occupation', system.occupation || '—'],
        ['Free Stat Points', String(system.creation?.freeStatPoints ?? 0)],
        ['Pending Choices', String(system.creation?.pendingChoices?.length ?? 0)]
      ]
    };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this._syncPosition();
    this.#forceScrollableLayout();
    window.setTimeout(() => this.#forceScrollableLayout(), 0);
    window.setTimeout(() => this.#forceScrollableLayout(), 100);
    window.setTimeout(() => this.#forceScrollableLayout(), 300);
  }


  setPosition(position = {}) {
    try {
      const appElement = this.element?.closest?.('.application') ?? this.element;
      if (!appElement?.isConnected) {
        const deferredPosition = foundry.utils.mergeObject(this.position ?? {}, position ?? {}, { inplace: false });
        try { this.position = deferredPosition; } catch (assignErr) { /* ApplicationV2 may keep position read-only before mount. */ }
        return this.position ?? deferredPosition;
      }
      const result = super.setPosition(position);
      window.setTimeout(() => this.#forceScrollableLayout(), 0);
      return result;
    } catch (err) {
      if (/offsetWidth|offsetHeight|Cannot read properties of null/.test(String(err?.message ?? err))) {
        console.warn('Crichtonis | Creation guide position update deferred until the application shell is mounted.', err);
        const deferredPosition = foundry.utils.mergeObject(this.position ?? {}, position ?? {}, { inplace: false });
        try { this.position = deferredPosition; } catch (assignErr) { /* ApplicationV2 may keep position read-only before mount. */ }
        window.setTimeout(() => this.#forceScrollableLayout(), 0);
        return this.position ?? deferredPosition;
      }
      throw err;
    }
  }

  #forceScrollableLayout() {
    const element = this.element;
    if (!element) return;
    const app = element.closest?.('.application') ?? element;
    const content = app.querySelector?.('.window-content') ?? element.querySelector?.('.window-content') ?? element;
    const guide = app.querySelector?.('.cric-guide') ?? (element.classList?.contains('cric-guide') ? element : element.querySelector?.('.cric-guide'));
    const scroll = guide?.querySelector?.('.cric-guide__scroll') ?? app.querySelector?.('.cric-guide__scroll') ?? element.querySelector?.('.cric-guide__scroll');
    if (!guide || !scroll) return;

    const appRect = app.getBoundingClientRect?.() ?? {};
    const contentRect = content.getBoundingClientRect?.() ?? {};
    const positionHeight = Number(this.position?.height || 0);
    const appHeight = Math.max(360, positionHeight || appRect.height || 560);
    const chromeHeight = app.querySelector?.('.window-header')?.getBoundingClientRect?.().height || 0;
    const contentHeight = Math.max(300, contentRect.height || appHeight - chromeHeight - 12);

    Object.assign(content.style, {
      display: 'flex',
      flexDirection: 'column',
      height: `${contentHeight}px`,
      minHeight: '0',
      maxHeight: `${contentHeight}px`,
      overflow: 'hidden'
    });

    Object.assign(guide.style, {
      display: 'flex',
      flex: '1 1 auto',
      flexDirection: 'column',
      height: `${contentHeight}px`,
      minHeight: '0',
      maxHeight: `${contentHeight}px`,
      overflow: 'hidden'
    });

    const header = guide.querySelector('.cric-guide__header');
    const headerHeight = header?.getBoundingClientRect?.().height || 0;
    const scrollHeight = Math.max(220, contentHeight - headerHeight - 20);
    if (header) Object.assign(header.style, { flex: '0 0 auto' });
    Object.assign(scroll.style, {
      display: 'flex',
      flex: '1 1 auto',
      flexDirection: 'column',
      height: `${scrollHeight}px`,
      minHeight: '0',
      maxHeight: `${scrollHeight}px`,
      overflowY: 'scroll',
      overflowX: 'hidden',
      scrollbarGutter: 'stable'
    });
  }

  _syncPosition() {
    const pos = this.sheetApp?.position;
    if (!pos || !this.rendered || !this.element) return;
    const width = this.position?.width || 360;
    this.setPosition({
      left: Math.max(10, (pos.left || 0) - width - 16),
      top: pos.top || 80,
      width,
      height: Math.min(700, Math.max(480, pos.height || 560))
    });
  }

  async close(options) {
    if (this.actor?.uuid) GUIDE_INSTANCES.delete(this.actor.uuid);
    return super.close(options);
  }
}
