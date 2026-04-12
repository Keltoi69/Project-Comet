const { HandlebarsApplicationMixin } = foundry.applications.api;
import { getDocumentBackgroundImage, saveBackgroundImage } from '../ui/appearance-manager.mjs';

export class CrichtonisItemSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ["crichtonis", "sheet", "item"],
    position: { width: 650, height: 520 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false }
  });

  static PARTS = {
    form: {
      template: "systems/crichtonis/templates/item/item-sheet.hbs",
      root: true,
      scrollable: [".cric-panel"]
    }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const bg = getDocumentBackgroundImage(this.item);
    return {
      ...context,
      item: this.item,
      system: this.item.system,
      document: this.item,
      cssClass: ["cric-sheet", ...(this.options.classes ?? [])].join(" "),
      backgroundStyle: bg ? `--cric-sheet-bg-image: url('${bg.replace(/'/g, "%27")}')` : '',
      customFields: this.item.flags?.['custom-fields'] ?? this.item.flags?.customFields ?? this.item.flags?.['sir.sly.custom-fields'] ?? null,
      owner: this.isEditable,
      editable: this.isEditable,
      ammoOptions: this.item.actor ? this.item.actor.items.filter(i => i.type === 'ammo').map(i => ({ id: i.id, name: i.name, kind: i.system?.ammoKind || '' })) : []
    };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const root = this.element;
    if (!root) return;
    for (const el of root.querySelectorAll('.cric-set-background')) {
      el.addEventListener('click', ev => {
        ev.preventDefault();
        new foundry.applications.apps.FilePicker.implementation({
          type: 'imagevideo',
          current: getDocumentBackgroundImage(this.item),
          callback: async path => {
            await saveBackgroundImage(this.item, path || '');
            this.render();
          }
        }).render(true);
      });
    }
    for (const el of root.querySelectorAll('.cric-clear-background')) {
      el.addEventListener('click', async ev => {
        ev.preventDefault();
        await saveBackgroundImage(this.item, '');
        this.render();
      });
    }
  }
}
