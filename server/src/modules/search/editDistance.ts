/**
 * Levenshtein edit distance - signal #4 of the hybrid scorer.
 *
 * Two-row dynamic programming: O(n*m) time, O(min(n,m)) space. An early-exit
 * band is applied when `maxDistance` is supplied, which matters because we run
 * this against every alias of every product on each line.
 */

export function levenshtein(a: string, b: string, maxDistance = Number.POSITIVE_INFINITY): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  // Keep the shorter string as the inner loop to minimise memory.
  let source = a;
  let target = b;
  if (source.length > target.length) [source, target] = [target, source];

  if (target.length - source.length > maxDistance) return maxDistance + 1;

  const previous = new Uint32Array(source.length + 1);
  const current = new Uint32Array(source.length + 1);
  for (let i = 0; i <= source.length; i += 1) previous[i] = i;

  for (let j = 1; j <= target.length; j += 1) {
    current[0] = j;
    let rowMin = current[0] as number;
    const targetChar = target.charCodeAt(j - 1);

    for (let i = 1; i <= source.length; i += 1) {
      const substitutionCost = source.charCodeAt(i - 1) === targetChar ? 0 : 1;
      const value = Math.min(
        (current[i - 1] as number) + 1, // insertion
        (previous[i] as number) + 1, // deletion
        (previous[i - 1] as number) + substitutionCost, // substitution
      );
      current[i] = value;
      if (value < rowMin) rowMin = value;
    }

    // Whole row already exceeds the budget: no path can come back under it.
    if (rowMin > maxDistance) return maxDistance + 1;
    previous.set(current);
  }

  return previous[source.length] as number;
}

/**
 * Length-normalised similarity in [0,1]. "suger" vs "sugar" -> 0.8, which is
 * far more useful as a score than the raw distance of 1.
 */
export function editSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  const distance = levenshtein(a, b);
  return Math.max(0, 1 - distance / longest);
}

/**
 * Damerau-style adjacent transposition awareness via Jaro-Winkler, which is
 * notably better than Levenshtein on human typos and transliteration drift
 * ("shakkar" vs "shakar", "chini" vs "cheeni").
 */
export function jaroWinkler(a: string, b: string, prefixScale = 0.1): number {
  if (a === b) return 1;
  if (a.length === 0 || b.length === 0) return 0;

  const matchWindow = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatched = new Array<boolean>(a.length).fill(false);
  const bMatched = new Array<boolean>(b.length).fill(false);

  let matches = 0;
  for (let i = 0; i < a.length; i += 1) {
    const start = Math.max(0, i - matchWindow);
    const end = Math.min(i + matchWindow + 1, b.length);
    for (let j = start; j < end; j += 1) {
      if (bMatched[j] || a[i] !== b[j]) continue;
      aMatched[i] = true;
      bMatched[j] = true;
      matches += 1;
      break;
    }
  }
  if (matches === 0) return 0;

  // Count transpositions among the matched characters.
  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (!aMatched[i]) continue;
    while (!bMatched[k]) k += 1;
    if (a[i] !== b[k]) transpositions += 1;
    k += 1;
  }
  transpositions /= 2;

  const jaro = (matches / a.length + matches / b.length + (matches - transpositions) / matches) / 3;

  // Winkler bonus for a shared prefix (capped at 4 chars, as per the paper).
  let prefix = 0;
  for (let i = 0; i < Math.min(4, a.length, b.length); i += 1) {
    if (a[i] !== b[i]) break;
    prefix += 1;
  }

  return jaro + prefix * prefixScale * (1 - jaro);
}
