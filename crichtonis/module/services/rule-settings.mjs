const MODULE_ID = 'crichtonis';

export function safeSetting(key, fallback = null) {
  try {
    const value = game?.settings?.get?.(MODULE_ID, key);
    return value == null ? fallback : value;
  } catch (err) {
    return fallback;
  }
}

export function registerCrichtonisRuleSettings() {
  game.settings.register(MODULE_ID, 'difficultySuccessMode', {
    name: 'Coin Flip Difficulty Model',
    hint: 'Core-book mode requires successful flips equal to half the difficulty value rounded down, with a minimum of one success for nonzero checks. Exact mode is available if the table later elects to treat the visible difficulty as the exact success target.',
    scope: 'world',
    config: true,
    type: String,
    choices: {
      coreHalf: 'Core book: half difficulty, rounded down',
      exact: 'Variant: difficulty equals required successes',
      legacyHalf: 'Legacy alias: half difficulty, rounded down'
    },
    default: 'coreHalf'
  });

  game.settings.register(MODULE_ID, 'contestedTieRule', {
    name: 'Contested Action Tie Rule',
    hint: 'Default keeps ties in the defender/status quo position unless the WasteMaster overrides in play. Initiative separately gives enemy combatants the higher place on ties per the combat reference.',
    scope: 'world',
    config: true,
    type: String,
    choices: {
      defender: 'Defender / status quo wins ties',
      initiator: 'Initiator wins ties',
      higherAttribute: 'Higher selected attribute wins ties',
      wm: 'WasteMaster decides ties'
    },
    default: 'defender'
  });

  game.settings.register(MODULE_ID, 'defenderControlledDefense', {
    name: 'Defender-Controlled Defense Prompts',
    hint: 'When enabled, attacks against player-owned characters pause for Dodge / Block / Mitigate / No Defense selection by the defender or WasteMaster.',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });



  game.settings.register(MODULE_ID, 'skipTurnEnforcement', {
    name: 'Condition Skip-Turn Enforcement',
    hint: 'Controls how stunned, paralyzed, electrocuted, and similar skip-turn conditions behave. Action lock blocks sheet/action use for the skipped turn; Advance Tracker also advances the Combat Tracker after posting the skip card. Manual keeps reminder cards only.',
    scope: 'world',
    config: true,
    type: String,
    choices: {
      actionLock: 'Action lock: block rolls/actions until the skipped turn is cleared',
      advanceTracker: 'Advance tracker: post skip card, clear state, and advance to the next combatant',
      manual: 'Manual reminder only: WM enforces the skipped turn'
    },
    default: 'actionLock'
  });

  game.settings.register(MODULE_ID, 'survivalAutoConsume', {
    name: 'Daily Survival Auto-Consumes Rations and Water',
    hint: 'When enabled, the daily survival workflow consumes one ration and one water unit when available before starvation/dehydration flips are made.',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });



  game.settings.register(MODULE_ID, 'dyingAutomationMode', {
    name: 'Dying Condition Automation',
    hint: 'Controls when the Dying condition is automatically applied as limb or body HP reaches 0. Vital-or-total treats head/torso or total collapse as dying; vital-only is stricter; manual posts no automatic Dying condition.',
    scope: 'world',
    config: true,
    type: String,
    choices: {
      'vital-or-total': 'Apply Dying when a vital limb or total-body state reaches 0',
      'vital-only': 'Apply Dying only when head or torso reaches 0',
      manual: 'Manual: WM applies Dying'
    },
    default: 'vital-or-total'
  });

  game.settings.register(MODULE_ID, 'corruptionPowerOutputMode', {
    name: 'Corruption Power Output Modifier',
    hint: 'The supplied core reference lists corruption manifestations and gem corruption levels but does not define an automatic Power attribute increase. This setting lets the WasteMaster expose a separate output bonus without changing the actor\'s Power attribute.',
    scope: 'world',
    config: true,
    type: String,
    choices: {
      none: 'None: no automatic output bonus',
      everyTwo: '+1 output per 2 corruption dots',
      tier: '+1 output per corruption tier'
    },
    default: 'none'
  });
}
