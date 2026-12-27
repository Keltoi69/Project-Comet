
const MODULE_ID = 'crichtonis';

const GOOGLE_FONTS = {
  cinzel: {
    family: 'Cinzel',
    css: '"Cinzel", serif',
    href: 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&display=swap'
  },
  cormorant: {
    family: 'Cormorant Garamond',
    css: '"Cormorant Garamond", serif',
    href: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&display=swap'
  },
  sourceSans3: {
    family: 'Source Sans 3',
    css: '"Source Sans 3", sans-serif',
    href: 'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&display=swap'
  },
  inter: {
    family: 'Inter',
    css: '"Inter", sans-serif',
    href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'
  }
};

const FONT_STACKS = {
  systemSans: 'Inter, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  systemSerif: 'Georgia, "Times New Roman", serif',
  cinzel: GOOGLE_FONTS.cinzel.css,
  cormorant: GOOGLE_FONTS.cormorant.css,
  sourceSans3: GOOGLE_FONTS.sourceSans3.css,
  inter: GOOGLE_FONTS.inter.css
};

const PRESETS = {
  wasteland: {
    '--crichtonis-sheet-bg': 'rgba(248, 241, 230, 0.98)',
    '--crichtonis-sheet-panel': 'rgba(244, 235, 219, 0.96)',
    '--crichtonis-sheet-panel-alt': 'rgba(231, 216, 192, 0.92)',
    '--crichtonis-sheet-border': 'rgba(80, 59, 34, 0.76)',
    '--crichtonis-sheet-accent': '#a7773d',
    '--crichtonis-sheet-accent-contrast': '#fff7eb',
    '--crichtonis-sheet-text': '#24180e',
    '--crichtonis-sheet-text-muted': '#5f4b34',
    '--crichtonis-scroll-thumb': 'rgba(167, 119, 61, 0.85)',
    '--crichtonis-scroll-track': 'rgba(80, 59, 34, 0.14)'
  },
  dusk: {
    '--crichtonis-sheet-bg': 'rgba(39, 30, 22, 0.96)',
    '--crichtonis-sheet-panel': 'rgba(51, 39, 28, 0.96)',
    '--crichtonis-sheet-panel-alt': 'rgba(73, 56, 39, 0.95)',
    '--crichtonis-sheet-border': 'rgba(217, 188, 145, 0.68)',
    '--crichtonis-sheet-accent': '#d2a86c',
    '--crichtonis-sheet-accent-contrast': '#1a120c',
    '--crichtonis-sheet-text': '#f8efdf',
    '--crichtonis-sheet-text-muted': '#d7c4aa',
    '--crichtonis-scroll-thumb': 'rgba(210, 168, 108, 0.9)',
    '--crichtonis-scroll-track': 'rgba(217, 188, 145, 0.16)'
  },
  salvageBlue: {
    '--crichtonis-sheet-bg': 'rgba(233, 243, 248, 0.98)',
    '--crichtonis-sheet-panel': 'rgba(222, 236, 245, 0.96)',
    '--crichtonis-sheet-panel-alt': 'rgba(205, 224, 236, 0.94)',
    '--crichtonis-sheet-border': 'rgba(53, 83, 112, 0.72)',
    '--crichtonis-sheet-accent': '#3f6d93',
    '--crichtonis-sheet-accent-contrast': '#f6fbff',
    '--crichtonis-sheet-text': '#162432',
    '--crichtonis-sheet-text-muted': '#4b6177',
    '--crichtonis-scroll-thumb': 'rgba(63, 109, 147, 0.88)',
    '--crichtonis-scroll-track': 'rgba(53, 83, 112, 0.12)'
  }
};

const TOKEN_SETTINGS = {
  preset: {scope: 'client', config: true, type: String, default: 'wasteland', choices: {
    wasteland: 'Wasteland Amber', dusk: 'Ash Dusk', salvageBlue: 'Salvage Blue'
  }},
  bodyFont: {scope: 'client', config: true, type: String, default: 'systemSans', choices: {
    systemSans: 'System Sans', sourceSans3: 'Source Sans 3 (Google Fonts)', inter: 'Inter (Google Fonts)', systemSerif: 'System Serif'
  }},
  headingFont: {scope: 'client', config: true, type: String, default: 'cinzel', choices: {
    cinzel: 'Cinzel (Google Fonts)', cormorant: 'Cormorant Garamond (Google Fonts)', systemSerif: 'System Serif', systemSans: 'System Sans'
  }},
  density: {scope: 'client', config: true, type: String, default: 'normal', choices: {
    compact: 'Compact', normal: 'Normal', roomy: 'Roomy'
  }},
  tabWidth: {scope: 'client', config: true, type: Number, range: {min: 144, max: 240, step: 4}, default: 176},
  allowExternalFonts: {scope: 'client', config: true, type: Boolean, default: false},
  sheetBg: {scope: 'client', config: true, type: String, default: PRESETS['wasteland']['--crichtonis-sheet-bg']},
  panelBg: {scope: 'client', config: true, type: String, default: PRESETS['wasteland']['--crichtonis-sheet-panel']},
  accent: {scope: 'client', config: true, type: String, default: PRESETS['wasteland']['--crichtonis-sheet-accent']},
  text: {scope: 'client', config: true, type: String, default: PRESETS['wasteland']['--crichtonis-sheet-text']},
  border: {scope: 'client', config: true, type: String, default: PRESETS['wasteland']['--crichtonis-sheet-border']}
};

function settingName(key) {
  const map = {
    preset: 'Theme Preset', bodyFont: 'Body Font', headingFont: 'Heading Font', density: 'Density', tabWidth: 'Right Tab Width',
    allowExternalFonts: 'Allow Google Font Links', sheetBg: 'Sheet Background', panelBg: 'Panel Background', accent: 'Accent Color',
    text: 'Primary Text', border: 'Border Color'
  };
  return map[key] ?? key;
}

function settingHint(key) {
  const map = {
    preset: 'Applies a safe preset to Crichtonis theme variables before individual overrides.',
    bodyFont: 'Body text font stack used across Crichtonis sheets.',
    headingFont: 'Heading font stack used for section titles and emphasis.',
    density: 'Controls compactness without changing sheet structure.',
    tabWidth: 'Width in pixels for the vertical right-side actor-sheet tabs.',
    allowExternalFonts: 'When enabled, selected Google Fonts are loaded from fonts.googleapis.com and Google may receive your IP address.',
    sheetBg: 'Main sheet background token.',
    panelBg: 'Panel background token.',
    accent: 'Primary accent color for buttons, active tabs, and highlights.',
    text: 'Primary text color for Crichtonis sheets.',
    border: 'Primary border color for panels and tab rails.'
  };
  return map[key] ?? '';
}

function getSetting(key) {
  return game.settings.get(MODULE_ID, key);
}

function maybeColorSetting(key) {
  const ColorSetting = globalThis?.Ardittristan?.ColorSetting;
  if (!(game.modules.get('colorsettings')?.active && typeof ColorSetting === 'function')) return false;
  const opts = TOKEN_SETTINGS[key];
  new ColorSetting(MODULE_ID, key, {
    name: settingName(key),
    hint: settingHint(key),
    label: 'Choose',
    restricted: false,
    defaultColor: opts.default,
    scope: opts.scope,
    onChange: () => applyThemeSettings(),
    insertAfter: `${MODULE_ID}.allowExternalFonts`
  });
  return true;
}

function ensureGoogleFontLink(fontKey) {
  const entry = GOOGLE_FONTS[fontKey];
  if (!entry || !getSetting('allowExternalFonts')) return;
  const id = `crichtonis-font-${fontKey}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = entry.href;
  document.head.appendChild(link);
}

function fontStack(key) {
  const choice = getSetting(key);
  ensureGoogleFontLink(choice);
  return FONT_STACKS[choice] ?? FONT_STACKS.systemSans;
}

function densityScale() {
  const value = getSetting('density');
  if (value === 'compact') return 0.88;
  if (value === 'roomy') return 1.12;
  return 1;
}

function applyRootVar(name, value) {
  document.documentElement.style.setProperty(name, String(value));
}

function currentTokenBundle() {
  const preset = PRESETS[getSetting('preset')] ?? PRESETS.wasteland;
  return {
    ...preset,
    '--crichtonis-sheet-bg': getSetting('sheetBg') || preset['--crichtonis-sheet-bg'],
    '--crichtonis-sheet-panel': getSetting('panelBg') || preset['--crichtonis-sheet-panel'],
    '--crichtonis-sheet-accent': getSetting('accent') || preset['--crichtonis-sheet-accent'],
    '--crichtonis-sheet-text': getSetting('text') || preset['--crichtonis-sheet-text'],
    '--crichtonis-sheet-border': getSetting('border') || preset['--crichtonis-sheet-border'],
    '--crichtonis-sheet-heading-font': fontStack('headingFont'),
    '--crichtonis-sheet-body-font': fontStack('bodyFont'),
    '--crichtonis-density-scale': densityScale(),
    '--cric-tab-width': `${Number(getSetting('tabWidth') || 176)}px`
  };
}

function libThemerDefinition() {
  return {
    id: MODULE_ID,
    title: 'Crichtonis Theme Tokens',
    version: game.system.version,
    options: [
      { id: '--crichtonis-sheet-bg', type: 'Color', label: 'Sheet Background', default: getSetting('sheetBg') },
      { id: '--crichtonis-sheet-panel', type: 'Color', label: 'Panel Background', default: getSetting('panelBg') },
      { id: '--crichtonis-sheet-accent', type: 'Color', label: 'Accent Color', default: getSetting('accent') },
      { id: '--crichtonis-sheet-text', type: 'Color', label: 'Primary Text', default: getSetting('text') },
      { id: '--crichtonis-sheet-border', type: 'Color', label: 'Border Color', default: getSetting('border') },
      { id: '--crichtonis-sheet-heading-font', type: 'Font Family', label: 'Heading Font', default: fontStack('headingFont') },
      { id: '--crichtonis-sheet-body-font', type: 'Font Family', label: 'Body Font', default: fontStack('bodyFont') },
      { id: '--cric-tab-width', type: 'Number', label: 'Right Tab Width', default: Number(getSetting('tabWidth') || 176), min: 144, max: 240, step: 4, unit: 'px' }
    ]
  };
}

function registerWithLibThemer() {
  const mod = game.modules.get('lib-themer');
  if (!mod?.active) return;
  const api = mod.api ?? globalThis.libThemer ?? globalThis.LibThemer;
  if (!api) return;
  const definition = libThemerDefinition();
  const methods = ['registerTheme', 'addTheme', 'register'];
  for (const method of methods) {
    if (typeof api[method] === 'function') {
      try {
        api[method](MODULE_ID, definition);
        console.log('Crichtonis | Registered optional lib-themer adapter');
        return;
      } catch (err) {
        console.warn(`Crichtonis | lib-themer ${method} failed`, err);
      }
    }
  }
  console.warn('Crichtonis | lib-themer is active, but no known registration API was exposed. Using local settings only.');
}

export function registerThemeSettings() {
  for (const [key, spec] of Object.entries(TOKEN_SETTINGS)) {
    if (['sheetBg', 'panelBg', 'accent', 'text', 'border'].includes(key) && maybeColorSetting(key)) continue;
    game.settings.register(MODULE_ID, key, {
      name: settingName(key),
      hint: settingHint(key),
      scope: spec.scope,
      config: spec.config,
      type: spec.type,
      default: spec.default,
      choices: spec.choices,
      range: spec.range,
      onChange: () => applyThemeSettings()
    });
  }
}

export function applyThemeSettings() {
  if (!globalThis.document) return;
  const tokens = currentTokenBundle();
  for (const [k, v] of Object.entries(tokens)) applyRootVar(k, v);
  document.documentElement.dataset.crichtonisThemePreset = getSetting('preset');
}

export function registerThemeAdapters() {
  registerWithLibThemer();
  if (game.modules.get('colorsettings')?.active) {
    console.log('Crichtonis | Optional VTTColorSettings adapter active');
  }
}
