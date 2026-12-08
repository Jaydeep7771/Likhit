/**
 * Character n-gram fuzzy matching - signal #3 of the hybrid scorer.
 *
 * Mirrors what Postgres `pg_trgm` does, but in-process so that the in-memory
 * repository and the Postgres repository produce identical scores. If you move
 * this to the database for a large catalog, keep the same padding convention
 * ("  s", " su", "sug", ...) or scores will drift between backends.
 */
import { jaroWinkler } from './editDistance.js';

export function trigrams(input: string): Set<string> {
  const padded = `  ${input.trim().toLowerCase()} `;
  const grams = new Set<string>();
  if (padded.length < 3) return grams;
  for (let i = 0; i <= padded.length - 3; i += 1) grams.add(padded.slice(i, i + 3));
  return grams;
}

/** Sorensen-Dice coefficient over trigram sets, in [0,1]. */
export function trigramSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const left = trigrams(a);
  const right = trigrams(b);
  if (left.size === 0 || right.size === 0) return 0;

  let intersection = 0;
  for (const gram of left) if (right.has(gram)) intersection += 1;

  return (2 * intersection) / (left.size + right.size);
}

/**
 * Composite fuzzy score. Trigrams catch reordering and insertions; Jaro-Winkler
 * catches typos near the start of a word. We take a weighted max-ish blend so a
 * strong signal from either method is not diluted by the other.
 */
export function fuzzySimilarity(query: string, target: string): { score: number; trigram: number; jaro: number } {
  const trigram = trigramSimilarity(query, target);
  const jaro = jaroWinkler(query.toLowerCase(), target.toLowerCase());
  const score = Math.max(trigram, jaro) * 0.75 + Math.min(trigram, jaro) * 0.25;
  return { score: Math.min(1, score), trigram, jaro };
}

/** Best fuzzy score of a query against any one of a product's aliases. */
export function bestFuzzyMatch(
  query: string,
  targets: readonly string[],
): { score: number; trigram: number; jaro: number; target: string | null } {
  let best = { score: 0, trigram: 0, jaro: 0, target: null as string | null };
  for (const target of targets) {
    const result = fuzzySimilarity(query, target);
    if (result.score > best.score) best = { ...result, target };
  }
  return best;
}
