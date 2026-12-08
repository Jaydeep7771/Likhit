/**
 * Repository contract for the product knowledge base.
 *
 * Intentionally storage-agnostic. `PgProductRepository` pushes vector search
 * into pgvector; `InMemoryProductRepository` does it in JavaScript. A third
 * implementation over Elasticsearch, Qdrant or Mongo Atlas would satisfy the
 * same five methods and need no changes anywhere else.
 */
import type { Product, VectorSearchHit } from '../../types/domain.js';

export interface IProductRepository {
  /** Human-readable backend name, shown in the debug panel. */
  readonly name: string;
  /** Whether vector search is served by a real index or computed in-process. */
  readonly vectorIndex: string;

  /** Full catalog. Used to build the alias index and the BM25 index at boot. */
  listAll(): Promise<Product[]>;
  findById(id: string): Promise<Product | null>;
  findByIds(ids: readonly string[]): Promise<Product[]>;

  /** Approximate nearest neighbours by cosine similarity. */
  searchByVector(embedding: readonly number[], limit: number): Promise<VectorSearchHit[]>;

  /** Replaces the catalog wholesale. Used by the seeder. */
  replaceAll(products: readonly Product[]): Promise<void>;
  /** Writes embeddings back after a backfill. */
  updateEmbeddings(updates: readonly { id: string; embedding: number[] }[]): Promise<void>;

  /** Liveness probe for /api/health. */
  healthCheck(): Promise<{ ok: boolean; detail: string }>;
  close(): Promise<void>;
}
