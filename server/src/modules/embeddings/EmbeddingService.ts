/**
 * Caching + fail-open wrapper around whichever `IEmbeddingProvider` is active.
 *
 * Two jobs:
 *  1. Memoise. A grocery list repeats itself and so does a catalog re-seed;
 *     an LRU keeps us from paying twice for "sugar".
 *  2. Degrade, never die. If the live provider errors mid-request we fall back
 *     to the offline provider and flag it, so one flaky embedding call costs
 *     accuracy on the vector signal instead of failing the whole recognition.
 */
import { createLogger } from '../../core/logger.js';
import { HashEmbeddingProvider } from './HashEmbeddingProvider.js';
import type { EmbeddingTaskType, IEmbeddingProvider } from './types.js';

const log = createLogger('embeddings');

export class EmbeddingService implements IEmbeddingProvider {
  readonly dimensions: number;
  private readonly primary: IEmbeddingProvider;
  private readonly fallback: IEmbeddingProvider;
  private readonly cache = new Map<string, number[]>();
  private readonly maxCacheEntries: number;
  private degraded = false;

  constructor(primary: IEmbeddingProvider, maxCacheEntries = 4096) {
    this.primary = primary;
    this.dimensions = primary.dimensions;
    this.fallback = primary.isFallback ? primary : new HashEmbeddingProvider(primary.dimensions);
    this.maxCacheEntries = maxCacheEntries;
  }

  get name(): string {
    return this.degraded ? `${this.fallback.name} [degraded from ${this.primary.name}]` : this.primary.name;
  }

  get isFallback(): boolean {
    return this.degraded || this.primary.isFallback;
  }

  async embed(texts: readonly string[], taskType: EmbeddingTaskType = 'RETRIEVAL_DOCUMENT'): Promise<number[][]> {
    const results = new Array<number[]>(texts.length);
    const missingIndices: number[] = [];
    const missingTexts: string[] = [];

    texts.forEach((text, index) => {
      const cached = this.cache.get(this.cacheKey(text, taskType));
      if (cached) {
        results[index] = cached;
      } else {
        missingIndices.push(index);
        missingTexts.push(text);
      }
    });

    if (missingTexts.length > 0) {
      const computed = await this.computeWithFallback(missingTexts, taskType);
      computed.forEach((vector, i) => {
        const originalIndex = missingIndices[i] as number;
        results[originalIndex] = vector;
        this.remember(this.cacheKey(texts[originalIndex] as string, taskType), vector);
      });
    }

    return results;
  }

  /** Convenience for the single-query path. */
  async embedOne(text: string, taskType: EmbeddingTaskType = 'RETRIEVAL_QUERY'): Promise<number[]> {
    const [vector] = await this.embed([text], taskType);
    return vector ?? new Array<number>(this.dimensions).fill(0);
  }

  private async computeWithFallback(texts: string[], taskType: EmbeddingTaskType): Promise<number[][]> {
    if (this.degraded) return this.fallback.embed(texts, taskType);

    try {
      return await this.primary.embed(texts, taskType);
    } catch (error) {
      log.error('primary embedding provider failed; degrading to offline provider', {
        provider: this.primary.name,
        error: (error as Error).message,
      });
      this.degraded = true;
      return this.fallback.embed(texts, taskType);
    }
  }

  private cacheKey(text: string, taskType: EmbeddingTaskType): string {
    return `${taskType}::${text}`;
  }

  /** Naive LRU: Map preserves insertion order, so the oldest key is first. */
  private remember(key: string, vector: number[]): void {
    if (this.cache.size >= this.maxCacheEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, vector);
  }

  get stats(): { cached: number; degraded: boolean; provider: string } {
    return { cached: this.cache.size, degraded: this.degraded, provider: this.name };
  }
}
