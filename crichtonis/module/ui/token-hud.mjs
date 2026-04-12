export class CrichtonisTokenHUD extends foundry.applications.hud.TokenHUD {
  _getStatusEffectChoices() {
    const effects = Array.from(CONFIG.statusEffects ?? []).filter(effect => effect?.hud !== false);
    const choices = {};
    for (const effect of effects) {
      const id = String(effect?.id ?? effect?._id ?? '').trim();
      if (!id) continue;
      const isActive = !!this.actor?.statuses?.has?.(id) || !!this.actor?.effects?.some?.(ae => Array.from(ae.statuses ?? []).includes(id));
      choices[id] = {
        _id: id,
        id,
        title: effect.title ?? effect.name ?? effect.label ?? id,
        src: effect.src ?? effect.img ?? effect.icon ?? 'icons/svg/aura.svg',
        cssClass: isActive ? 'active' : '',
        isActive,
        isOverlay: false
      };
    }
    return choices;
  }
}
