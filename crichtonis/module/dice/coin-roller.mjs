export function flipCoins(count) {
  const flips = Array.from({ length: Math.max(0, Number(count) || 0) }, () => Math.random() >= 0.5 ? 1 : 0);
  const successes = flips.reduce((sum, value) => sum + value, 0);
  return { flips, successes };
}

export function requiredSuccesses(difficulty) {
  return Math.max(1, Math.floor((Number(difficulty) || 0) / 2));
}
