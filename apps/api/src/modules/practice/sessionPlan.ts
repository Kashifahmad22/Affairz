/** How many questions to draw from each source. Mixed sets aim for half each (past questions take the odd one) and fill from the other source when one runs short. */
export function mixedSplit(count: number, pyqAvailable: number, caAvailable: number): { pyq: number; ca: number } {
  const total = Math.min(count, pyqAvailable + caAvailable);
  let pyq = Math.min(Math.ceil(total / 2), pyqAvailable);
  const ca = Math.min(total - pyq, caAvailable);
  pyq = Math.min(total - ca, pyqAvailable);
  return { pyq, ca };
}

/** Fisher-Yates shuffle of a copy. `random` is injectable so tests are deterministic. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [copy[i], copy[j]] = [copy[j]!, copy[i]!]; }
  return copy;
}
