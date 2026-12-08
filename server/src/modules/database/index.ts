/** Public surface of the database module, plus the repository factory. */
export type { IProductRepository } from './types.js';
export { PgProductRepository } from './PgProductRepository.js';
export { InMemoryProductRepository } from './InMemoryProductRepository.js';
export { getPool, closePool } from './pool.js';
export { SEED_CATALOG, SEED_CATALOG_SIZE } from './seed/catalog.js';
export type { SeedProduct } from './seed/catalog.js';

import { appConfig } from '../../config/index.js';
import { createLogger } from '../../core/logger.js';
import type { Product } from '../../types/domain.js';
import { InMemoryProductRepository } from './InMemoryProductRepository.js';
import { PgProductRepository } from './PgProductRepository.js';
import { SEED_CATALOG } from './seed/catalog.js';
import type { IProductRepository } from './types.js';

const log = createLogger('db:factory');

/** Seed rows as `Product`s with no embeddings yet; the catalog service fills them. */
export function seedAsProducts(): Product[] {
  return SEED_CATALOG.map((product) => ({ ...product, embedding: null }));
}

/**
 * Chooses the repository backend.
 *
 * Postgres when DATABASE_URL is set; otherwise an in-memory repository
 * pre-loaded with the seed catalog so the app is immediately usable. If
 * Postgres is configured but unreachable we fall back rather than refusing to
 * boot, and say so loudly - a demo that still runs beats a blank screen.
 */
export async function createProductRepository(): Promise<IProductRepository> {
  if (!appConfig.database.live) {
    log.warn('DATABASE_URL not set - using in-memory repository with the seed catalog');
    return new InMemoryProductRepository(seedAsProducts());
  }

  const repository = new PgProductRepository();
  const health = await repository.healthCheck();

  if (!health.ok) {
    log.error('postgres unreachable - falling back to in-memory repository', { detail: health.detail });
    await repository.close().catch(() => undefined);
    return new InMemoryProductRepository(seedAsProducts());
  }

  const products = await repository.listAll();
  if (products.length === 0) {
    log.warn('postgres is empty - run `npm run db:seed`. Serving the seed catalog from memory for now.');
    await repository.close().catch(() => undefined);
    return new InMemoryProductRepository(seedAsProducts());
  }

  log.info('using postgres repository', { detail: health.detail });
  return repository;
}
