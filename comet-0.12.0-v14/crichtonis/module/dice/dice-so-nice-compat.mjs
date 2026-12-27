const MODULE_ID = "crichtonis";
const COIN_DIE_TYPE = 'dc';

function canShowDice() {
  return !!(game.modules.get('dice-so-nice')?.active && game.dice3d && typeof game.dice3d.show === 'function');
}

function coinOptions() {
  return {
    colorset: null,
    flavor: 'crichtonis-coin',
    crichtonisCoin: true
  };
}

function flipToDie(result) {
  const normalized = Number(result) ? 1 : 0;
  return {
    result: normalized,
    resultLabel: normalized ? 'H' : 'T',
    type: COIN_DIE_TYPE,
    vectors: [],
    options: coinOptions()
  };
}

export function registerDiceSoNiceSettings() {
  game.settings.register(MODULE_ID, 'dsnCoinsOnly', {
    name: 'Dice So Nice Coins Only',
    hint: 'When Dice So Nice is active, Crichtonis only sends coin-flip visuals using the standard dc coin term so players can keep using their own Dice So Nice themes and appearance settings.',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });
}

export function registerDiceSoNiceAdapters() {
  Hooks.once('diceSoNiceReady', api => {
    try {
      if (typeof api?.addSystem === 'function') {
        api.addSystem({ id: 'crichtonis', name: 'Crichtonis Coins' }, 'default');
      }
      console.log('Crichtonis | Dice So Nice adapter ready');
    } catch (err) {
      console.warn('Crichtonis | Dice So Nice adapter registration failed', err);
    }
  });
}

export async function showCoinFlips3D(flips, { synchronize = true, whisper = [], blind = false } = {}) {
  if (!canShowDice()) return false;
  if (!game.settings.get(MODULE_ID, 'dsnCoinsOnly')) return false;
  const dice = (Array.isArray(flips) ? flips : []).map(flipToDie);
  if (!dice.length) return false;
  const data = { throws: [{ dice }] };
  try {
    return await game.dice3d.show(data, game.user, synchronize, whisper, blind);
  } catch (err) {
    console.warn('Crichtonis | Dice So Nice coin visualization failed', err);
    return false;
  }
}
