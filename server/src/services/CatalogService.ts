/**
 * Owns the loaded catalog and the derived indexes.
 *
 * Built once at boot, then read-only during request handling. Three things are
 * derived from the catalog and must stay in step with it, which is why they
 * live together behind one `refresh()`:
 *
 *   - the alias dictionary (signal 1)
 *   - the BM25 index        (signal 5)
 *   - the token postings    (lexical shortlist for signals 3/4/5)
 *
 * Embeddings missing from storage are backfilled here, so a cold in-memory
 * catalog still supports vector search on the first request.
 */
import { createLogger } from '../core/logger.js';
import { AliasIndex, normalizeKey, tokenize } from '../modules/alias/index.js';
import { transliterate } from '../modules/alias/transliterate.js';
import { BM25Index, type BM25Document } from '../modules/search/index.js';
import type { EmbeddingService } from '../modules/embeddings/index.js';
import type { IProductRepository } from '../modules/database/index.js';
import type { Product } from '../types/domain.js';

const log = createLogger('catalog');

/**
 * The text that gets embedded for a product.
 *
 * Includes the canonical name, brand, category and a bounded sample of aliases
 * plus their romanisations. Bounded on purpose: dumping 25 aliases into one
 * vector blurs it toward the centroid of the whole catalog, which hurts recall.
 */
export function buildEmbeddingText(product: Product): string {
  const aliasSample = product.aliases.slice(0, 10);
  const romanised = aliasSample
    .map((alias) => transliterate(alias))
    .filter((value, index) => value !== aliasSample[index]);

  return [
    product.canonicalName,
    product.brand ?? '',
    product.category,
    ...aliasSample,
    ...romanised,
  ]
    .filter(Boolean)
    .join(' | ');
}

/** Lexical document for BM25: the same fields, tokenised and romanised. */
function buildLexicalTokens(product: Product): string[] {
  const parts = [product.canonicalName, product.brand ?? '', product.category, ...product.aliases];
  const tokens = new Set<string>();

  for (const part of parts) {
    for (const token of tokenize(part)) tokens.add(token);
    // Index the romanisation too, so a Devanagari alias is reachable from Latin.
    for (const token of tokenize(transliterate(part))) tokens.add(token);
  }

  // BM25 wants term frequencies, so return an array (duplicates across fields
  // are intentional signal: a token appearing in both name and alias is a
  // stronger match than one appearing only in a rare alias).
  const ordered: string[] = [];
  for (const part of parts) {
    ordered.push(...tokenize(part), ...tokenize(transliterate(part)));
  }
  return ordered.length > 0 ? ordered : [...tokens];
}

export class CatalogService {
  private products: Product[] = [];
  private aliasIndexValue: AliasIndex = AliasIndex.build([]);
  private bm25IndexValue: BM25Index = BM25Index.build([]);
  private postings = new Map<string, string[]>();
  private byId = new Map<string, Product>();

  constructor(
    private readonly repository: IProductRepository,
    private readonly embeddings: EmbeddingService,
  ) {}

  /** Loads the catalog, backfills embeddings, rebuilds every derived index. */
  async refresh(): Promise<void> {
    const started = Date.now();
    this.products = await this.repository.listAll();

    await this.backfillEmbeddings();

    this.byId = new Map(this.products.map((product) => [product.id, product]));
    this.aliasIndexValue = AliasIndex.build(this.products);

    const documents: BM25Document[] = this.products.map((product) => ({
      id: product.id,
      tokens: buildLexicalTokens(product),
    }));
    this.bm25IndexValue = BM25Index.build(documents);

    // Inverted index: token -> product ids. This is the lexical shortlist that
    // keeps fuzzy/edit-distance scoring off the full catalog as it grows.
    this.postings = new Map();
    for (const document of documents) {
      for (const token of new Set(document.tokens)) {
        const existing = this.postings.get(token);
        if (existing) existing.push(document.id);
        else this.postings.set(token, [document.id]);
      }
    }

    log.info('catalog indexes rebuilt', {
      products: this.products.length,
      aliases: this.aliasIndexValue.size,
      bm25Documents: this.bm25IndexValue.size,
      postings: this.postings.size,
      ms: Date.now() - started,
    });
  }

  /**
   * Computes and persists vectors for any product lacking one. Failure is
   * non-fatal: the vector signal simply contributes 0 for those rows and the
   * other four signals carry the query.
   */
  private async backfillEmbeddings(): Promise<void> {
    const missing = this.products.filter((product) => !product.embedding || product.embedding.length === 0);
    if (missing.length === 0) return;

    log.info('backfilling embeddings', { count: missing.length, provider: this.embeddings.name });

    try {
      const vectors = await this.embeddings.embed(
        missing.map((product) => buildEmbeddingText(product)),
        'RETRIEVAL_DOCUMENT',
      );

      const updates: { id: string; embedding: number[] }[] = [];
      missing.forEach((product, index) => {
        const vector = vectors[index];
        if (!vector) return;
        product.embedding = vector;
        updates.push({ id: product.id, embedding: vector });
      });

      await this.repository.updateEmbeddings(updates);
    } catch (error) {
      log.error('embedding backfill failed; vector signal will be weakened', {
        error: (error as Error).message,
      });
    }
  }

  get all(): readonly Product[] {
    return this.products;
  }

  get size(): number {
    return this.products.length;
  }

  get aliasIndex(): AliasIndex {
    return this.aliasIndexValue;
  }

  get bm25(): BM25Index {
    return this.bm25IndexValue;
  }

  find(id: string): Product | undefined {
    return this.byId.get(id);
  }

  /** Product ids sharing at least one token with the query. */
  shortlistByTokens(tokens: readonly string[]): string[] {
    const ids = new Set<string>();
    for (const token of tokens) {
      for (const id of this.postings.get(token) ?? []) ids.add(id);
    }
    return [...ids];
  }

  get stats() {
    const embedded = this.products.filter((p) => p.embedding?.length).length;
    return {
      products: this.products.length,
      embedded,
      aliases: this.aliasIndexValue.size,
      categories: new Set(this.products.map((p) => p.category)).size,
      repository: this.repository.name,
      vectorIndex: this.repository.vectorIndex,
      embeddingProvider: this.embeddings.name,
      embeddingFallback: this.embeddings.isFallback,
    };
  }
}

export { normalizeKey };
