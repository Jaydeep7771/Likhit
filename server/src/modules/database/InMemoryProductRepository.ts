/**
 * In-process repository, used when DATABASE_URL is absent.
 *
 * It implements the same contract including vector search (brute-force cosine
 * over every row). For a catalog of a few hundred products that is genuinely
 * fast - well under a millisecond - which makes it a legitimate development
 * and test backend rather than a stub. It is not a production store: no
 * persistence, no concurrency control, and the brute-force scan is O(n).
 */
import { createLogger } from '../../core/logger.js';
import { cosineScore } from '../search/vector.js';
import type { Product, VectorSearchHit } from '../../types/domain.js';
import type { IProductRepository } from './types.js';

const log = createLogger('db:memory');

export class InMemoryProductRepository implements IProductRepository {
  readonly name = 'in-memory';
  readonly vectorIndex = 'brute-force cosine (in-process)';

  private products = new Map<string, Product>();

  constructor(initial: readonly Product[] = []) {
    this.replaceAllSync(initial);
  }

  async listAll(): Promise<Product[]> {
    return [...this.products.values()];
  }

  async findById(id: string): Promise<Product | null> {
    return this.products.get(id) ?? null;
  }

  async findByIds(ids: readonly string[]): Promise<Product[]> {
    const found: Product[] = [];
    for (const id of ids) {
      const product = this.products.get(id);
      if (product) found.push(product);
    }
    return found;
  }

  async searchByVector(embedding: readonly number[], limit: number): Promise<VectorSearchHit[]> {
    if (embedding.length === 0) return [];

    const hits: VectorSearchHit[] = [];
    for (const product of this.products.values()) {
      if (!product.embedding || product.embedding.length === 0) continue;
      hits.push({ product, similarity: cosineScore(embedding, product.embedding) });
    }

    hits.sort((a, b) => b.similarity - a.similarity);
    return hits.slice(0, limit);
  }

  async replaceAll(products: readonly Product[]): Promise<void> {
    this.replaceAllSync(products);
    log.info('catalog replaced', { count: products.length });
  }

  async updateEmbeddings(updates: readonly { id: string; embedding: number[] }[]): Promise<void> {
    for (const update of updates) {
      const existing = this.products.get(update.id);
      if (existing) this.products.set(update.id, { ...existing, embedding: update.embedding });
    }
  }

  async healthCheck(): Promise<{ ok: boolean; detail: string }> {
    const withEmbeddings = [...this.products.values()].filter((p) => p.embedding?.length).length;
    return {
      ok: this.products.size > 0,
      detail: `${this.products.size} products in memory, ${withEmbeddings} embedded`,
    };
  }

  async close(): Promise<void> {
    /* nothing to release */
  }

  private replaceAllSync(products: readonly Product[]): void {
    this.products = new Map(products.map((product) => [product.id, { ...product }]));
  }
}
