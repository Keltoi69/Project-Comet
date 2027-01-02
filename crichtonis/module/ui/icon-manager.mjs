const MODULE_ID = "crichtonis";
const ICON_PACK_MODULE_ID = "additional-icon-fonts";

const ICONS = {
  creation: {
    material: 'mdi mdi-account-edit-outline',
    boxicons: 'bx bx-edit-alt',
    jam: 'jam jam-write-f',
    gameicons: 'ginf ginf-scroll-unfurled'
  },
  'character-sheet': {
    material: 'mdi mdi-account-box-outline',
    boxicons: 'bx bx-id-card',
    jam: 'jam jam-id-card-f',
    gameicons: 'ginf ginf-player-base'
  },
  'gear-body': {
    material: 'mdi mdi-shield-outline',
    boxicons: 'bx bx-shield-quarter',
    jam: 'jam jam-shield-f',
    gameicons: 'ginf ginf-vest'
  },
  inventory: {
    material: 'mdi mdi-bag-personal-outline',
    boxicons: 'bx bx-briefcase-alt-2',
    jam: 'jam jam-backpack-f',
    gameicons: 'ginf ginf-backpack'
  },
  combat: {
    material: 'mdi mdi-sword-cross',
    boxicons: 'bx bx-crosshair',
    jam: 'jam jam-crosshair-f',
    gameicons: 'ginf ginf-crossed-swords'
  },
  notes: {
    material: 'mdi mdi-notebook-outline',
    boxicons: 'bx bx-notepad',
    jam: 'jam jam-notepad-f',
    gameicons: 'ginf ginf-bookshelf'
  },
  help: {
    material: 'mdi mdi-help-circle-outline',
    boxicons: 'bx bx-help-circle',
    jam: 'jam jam-help-f',
    gameicons: 'ginf ginf-book-cover'
  },
  flip: {
    material: 'mdi mdi-coin',
    boxicons: 'bx bx-coin-stack',
    jam: 'jam jam-arrow-cycle',
    gameicons: 'ginf ginf-token'
  }
};

export function hasAdditionalIconFonts() {
  return !!game.modules.get(ICON_PACK_MODULE_ID)?.active;
}

export function registerIconSettings() {
  game.settings.register(MODULE_ID, 'enableUiIcons', {
    name: 'Enable UI Icon Fonts',
    hint: 'Use optional additional-icon-fonts classes for Crichtonis tab and action chrome when that module is active.',
    scope: 'client',
    config: true,
    type: Boolean,
    default: true,
    onChange: () => ui.windows && Object.values(ui.windows).forEach(w => w.render?.())
  });
  game.settings.register(MODULE_ID, 'uiIconPack', {
    name: 'UI Icon Pack',
    hint: 'Preferred icon family from additional-icon-fonts. Falls back to text-only when unavailable.',
    scope: 'client',
    config: true,
    type: String,
    default: 'material',
    choices: {
      material: 'Material Design Icons',
      boxicons: 'Boxicons',
      jam: 'Jam Icons',
      gameicons: 'Game Icons'
    },
    onChange: () => ui.windows && Object.values(ui.windows).forEach(w => w.render?.())
  });
}

export function currentUiIconPack() {
  if (!hasAdditionalIconFonts()) return 'none';
  if (!game.settings.get(MODULE_ID, 'enableUiIcons')) return 'none';
  return game.settings.get(MODULE_ID, 'uiIconPack') || 'material';
}

export function getUiIconClass(name) {
  const pack = currentUiIconPack();
  if (pack === 'none') return '';
  return ICONS[name]?.[pack] || '';
}

export function hasUiIcon(name) {
  return !!getUiIconClass(name);
}
