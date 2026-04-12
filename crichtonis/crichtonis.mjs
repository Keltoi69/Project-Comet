import { CrichtonisActor } from './module/documents/actor.mjs';
import { CrichtonisItem } from './module/documents/item.mjs';
import {
  CrichtonisCharacterData,
  CrichtonisNpcData,
  CrichtonisWeaponData,
  CrichtonisArmorData,
  CrichtonisGearData,
  CrichtonisAmmoData,
  CrichtonisFeatData,
  CrichtonisPsyPowerData,
  CrichtonisMutationData,
  CrichtonisAugmentationData,
  CrichtonisMountData,
  CrichtonisVehicleData,
  CrichtonisTrinketData,
  CrichtonisGemData,
  CrichtonisConditionData,
  CrichtonisOriginData
} from './module/data/models.mjs';
import { CrichtonisActorSheet } from './module/sheets/actor-sheet.mjs';
import { CrichtonisItemSheet } from './module/sheets/item-sheet.mjs';
import { loadCrichtonisData } from './module/utils/data-loader.mjs';
import { buildCrichtonisStatusEffects, registerCrichtonisTokenTooltipHooks } from './module/ui/token-tooltip.mjs';
import { CrichtonisTokenHUD } from './module/ui/token-hud.mjs';
import { registerCrichtonisDefaultArtHooks } from './module/ui/default-art.mjs';
import { registerCompendiumImportButton } from './module/utils/compendium-importer.mjs';
import { registerAppearanceHooks, getDocumentBackgroundImage, saveBackgroundImage } from './module/ui/appearance-manager.mjs';
import { registerCrichtonisChatCommands } from './module/integrations/chat-commands.mjs';
import { registerCrichtonisUiExtenderCompatibility } from './module/integrations/ui-extender-compat.mjs';

const LegacyActorSheet = foundry.appv1?.sheets?.ActorSheet;
const LegacyItemSheet = foundry.appv1?.sheets?.ItemSheet;
const { DocumentSheetConfig } = foundry.applications.apps;

function attachImagePicker(app, html, currentPathAccessor = () => app.document?.img ?? app.object?.img ?? '') {
  const doc = app?.document ?? app?.object;
  if (!doc?.update) return;
  const root = html?.querySelector ? html : (html?.[0] ?? null);
  if (!root?.querySelectorAll) return;
  for (const imgEl of root.querySelectorAll('img[data-edit="img"], .profile-img, [data-edit="img"]')) {
    if (imgEl.dataset.cricBound === '1') continue;
    imgEl.dataset.cricBound = '1';
    imgEl.addEventListener('click', ev => {
      ev.preventDefault();
      new foundry.applications.apps.FilePicker.implementation({
        type: 'imagevideo',
        current: currentPathAccessor(),
        callback: async path => {
          if (!path) return;
          await doc.update({ img: path });
          if (app.render) app.render(true);
        }
      }).render(true);
    });
    imgEl.style.cursor = 'pointer';
  }

  for (const trigger of root.querySelectorAll('[data-edit-background="true"]')) {
    if (trigger.dataset.cricBgBound === '1') continue;
    trigger.dataset.cricBgBound = '1';
    trigger.addEventListener('click', ev => {
      ev.preventDefault();
      new foundry.applications.apps.FilePicker.implementation({
        type: 'imagevideo',
        current: getDocumentBackgroundImage(doc),
        callback: async path => {
          await saveBackgroundImage(doc, path || '');
          if (app.render) app.render(true);
        }
      }).render(true);
    });
  }

  for (const trigger of root.querySelectorAll('[data-clear-background="true"]')) {
    if (trigger.dataset.cricBgClearBound === '1') continue;
    trigger.dataset.cricBgClearBound = '1';
    trigger.addEventListener('click', async ev => {
      ev.preventDefault();
      await saveBackgroundImage(doc, '');
      if (app.render) app.render(true);
    });
  }
}


Hooks.once('init', () => {
  registerCrichtonisTokenTooltipHooks();
  registerCrichtonisDefaultArtHooks();
  registerCompendiumImportButton();
  registerAppearanceHooks();
  registerCrichtonisChatCommands();
  registerCrichtonisUiExtenderCompatibility();
  console.log('Crichtonis | Initializing system');
  CONFIG.statusEffects = buildCrichtonisStatusEffects();
  CONFIG.Token.hudClass = CrichtonisTokenHUD;

  CONFIG.Actor.documentClass = CrichtonisActor;
  CONFIG.Item.documentClass = CrichtonisItem;

  CONFIG.Actor.dataModels = { character: CrichtonisCharacterData, npc: CrichtonisNpcData };
  CONFIG.Item.dataModels = {
    weapon: CrichtonisWeaponData,
    armor: CrichtonisArmorData,
    gear: CrichtonisGearData,
    ammo: CrichtonisAmmoData,
    feat: CrichtonisFeatData,
    psypower: CrichtonisPsyPowerData,
    mutation: CrichtonisMutationData,
    augmentation: CrichtonisAugmentationData,
    mount: CrichtonisMountData,
    vehicle: CrichtonisVehicleData,
    trinket: CrichtonisTrinketData,
    gem: CrichtonisGemData,
    condition: CrichtonisConditionData,
    society: CrichtonisOriginData,
    background: CrichtonisOriginData,
    species: CrichtonisOriginData,
    occupation: CrichtonisOriginData
  };

  Handlebars.registerHelper('eq', (a, b) => a === b);
  Handlebars.registerHelper('or', (...args) => args.slice(0, -1).some(Boolean));
  Handlebars.registerHelper('join', (arr, sep=', ') => Array.isArray(arr) ? arr.join(sep) : '');
  Handlebars.registerHelper('json', value => JSON.stringify(value, null, 2));

  CONFIG.Actor.trackableAttributes = {
    character: { bar: ['resources.corruption', 'limbs.head.hp', 'limbs.torso.hp'], value: ['movement.speed'] },
    npc: { bar: ['resources.corruption', 'limbs.torso.hp'], value: ['movement.speed'] }
  };

  const ActorDocumentClass = CONFIG.Actor.documentClass;
  const ItemDocumentClass = CONFIG.Item.documentClass;

  if (LegacyActorSheet) DocumentSheetConfig.unregisterSheet(ActorDocumentClass, 'core', LegacyActorSheet, { types: ['character', 'npc'] });
  DocumentSheetConfig.registerSheet(ActorDocumentClass, 'crichtonis', CrichtonisActorSheet, { makeDefault: true, types: ['character', 'npc'] });

  const itemTypes = Object.keys(CONFIG.Item.dataModels);
  if (LegacyItemSheet) DocumentSheetConfig.unregisterSheet(ItemDocumentClass, 'core', LegacyItemSheet, { types: itemTypes });
  DocumentSheetConfig.registerSheet(ItemDocumentClass, 'crichtonis', CrichtonisItemSheet, { makeDefault: true, types: itemTypes });

  game.crichtonis = { data: null };
});

Hooks.once('ready', async () => {
  game.crichtonis.data = await loadCrichtonisData();
  CONFIG.statusEffects = buildCrichtonisStatusEffects(game.crichtonis.data.reference);
  if (game.user.isGM) console.log('Crichtonis | Core data loaded', game.crichtonis.data);
});


Hooks.on('renderJournalSheet', (app, html) => attachImagePicker(app, html));
Hooks.on('renderJournalPageSheet', (app, html) => attachImagePicker(app, html));
Hooks.on('renderSceneConfig', (app, html) => attachImagePicker(app, html));
Hooks.on('renderActorSheet', (app, html) => attachImagePicker(app, html));
Hooks.on('renderItemSheet', (app, html) => attachImagePicker(app, html));
