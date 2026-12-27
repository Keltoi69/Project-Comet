function speakerActorFromToken(token) {
  return token?.document?.actor ?? token?.actor ?? null;
}

export function registerCrichtonisUiExtenderCompatibility() {
  Hooks.once('uiExtender.init', (uiExtender) => {
    if (!game.modules.get('lib-ui-extender')?.active || !uiExtender) return;

    uiExtender.registerHudButton({
      moduleId: 'crichtonis',
      hudType: 'token',
      tooltip: 'Consume Ration',
      icon: '<i class="fas fa-drumstick-bite fa-fw"></i>',
      location: 'div.right',
      onClick: async (_event, _button, token) => {
        const actor = speakerActorFromToken(token);
        if (actor?.consumeRation) await actor.consumeRation();
      }
    });

    uiExtender.registerHudButton({
      moduleId: 'crichtonis',
      hudType: 'token',
      tooltip: 'Consume Water',
      icon: '<i class="fas fa-tint fa-fw"></i>',
      location: 'div.right',
      onClick: async (_event, _button, token) => {
        const actor = speakerActorFromToken(token);
        if (actor?.consumeWater) await actor.consumeWater();
      }
    });

    uiExtender.registerHudButton({
      moduleId: 'crichtonis',
      hudType: 'token',
      tooltip: 'Open Crichtonis Sheet',
      icon: '<i class="fas fa-id-card fa-fw"></i>',
      location: 'div.left',
      onClick: async (_event, _button, token) => {
        const actor = speakerActorFromToken(token);
        if (actor?.sheet) actor.sheet.render(true);
      }
    });
  });
}
