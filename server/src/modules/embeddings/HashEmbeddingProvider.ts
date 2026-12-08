/**
 * Deterministic offline embedding provider (the "feature hashing" trick).
 *
 * Why it exists: the whole system must be runnable and demoable without a
 * GEMINI_API_KEY, and the vector signal must still contribute something real
 * rather than returning zeros. This projects character trigrams and word
 * tokens into a fixed-width space with signed hashing, then L2-normalises.
 *
 * What it is: a genuine lexical-semantic vector space - cosine similarity here
 * correlates with shared sub-word structure, so "suger"~"sugar" lands high and
 * "sugar"~"kerosene" lands low. Cross-lingual synonymy ("atta" ~ "wheat flour")
 * is NOT captured; that is what the real model buys you. It is a dev fallback,
 * never a production substitute - the debug panel labels it as such.
 */
import { l2Normalize } from '../search/vector.js';
import { normalizeKey } from '../alias/normalizer.js';
import { transliterate } from '../alias/transliterate.js';
import type { EmbeddingTaskType, IEmbeddingProvider } from './types.js';

/** FNV-1a, 32-bit. Fast, dependency-free and stable across processes. */
function fnv1a(input: string, seed = 0x811c9dc5): number {
  let hash = seed;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export class HashEmbeddingProvider implements IEmbeddingProvider {
  readonly name = 'hash-trigram-v1 (offline fallback)';
  readonly dimensions: number;
  readonly isFallback = true;

  constructor(dimensions = 768) {
    this.dimensions = dimensions;
  }

  async embed(texts: readonly string[], _taskType?: EmbeddingTaskType): Promise<number[][]> {
    return texts.map((text) => this.embedOne(text));
  }

  private embedOne(text: string): number[] {
    const vector = new Array<number>(this.dimensions).fill(0);
    // Transliterate first so Devanagari and its romanisation share features.
    const key = normalizeKey(transliterate(text));
    if (!key) return vector;

    const padded = `  ${key} `;

    // Character trigrams: robust to typos and inflection.
    for (let i = 0; i <= padded.length - 3; i += 1) {
      this.accumulate(vector, `c:${padded.slice(i, i + 3)}`, 1);
    }

    // Whole tokens: heavier weight, so "flour" is more than the sum of grams.
    for (const token of key.split(' ')) {
      if (!token) continue;
      this.accumulate(vector, `w:${token}`, 2.5);
      // Prefixes capture stemming ("flour" / "flours").
      if (token.length > 4) this.accumulate(vector, `p:${token.slice(0, 4)}`, 1.2);
    }

    return l2Normalize(vector);
  }

  /** Signed feature hashing: the sign bit keeps collisions from compounding. */
  private accumulate(vector: number[], feature: string, weight: number): void {
    const hash = fnv1a(feature);
    const bucket = hash % this.dimensions;
    const sign = (fnv1a(feature, 0x9e3779b1) & 1) === 0 ? 1 : -1;
    vector[bucket] = (vector[bucket] as number) + sign * weight;
  }
}
