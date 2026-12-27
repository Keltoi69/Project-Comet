const MODULE_ID = 'crichtonis';

export function flipCoins(count) {
  const flips = Array.from({ length: Math.max(0, Number(count) || 0) }, () => Math.random() >= 0.5 ? 1 : 0);
  const successes = flips.reduce((sum, value) => sum + value, 0);
  return { flips, successes };
}

export function difficultySuccessMode() {
  try {
    return game?.settings?.get?.(MODULE_ID, 'difficultySuccessMode') || 'coreHalf';
  } catch (err) {
    return 'coreHalf';
  }
}

export function requiredSuccesses(difficulty, { minimum = 1 } = {}) {
  const raw = Number(difficulty) || 0;
  if (raw <= 0) return 0;
  const mode = difficultySuccessMode();
  if (mode === 'exact') return Math.max(minimum, Math.ceil(raw));
  return Math.max(minimum, Math.floor(raw / 2));
}
