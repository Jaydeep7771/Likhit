/**
 * Catalog seeder.  `npm run db:seed`
 *
 * Embeds every product's lexical blob and writes the catalog with vectors in
 * one transaction. Uses whichever embedding provider is configured, so a
 * keyless run still produces a fully populated, searchable catalog (with
 * offline vectors, which the debug panel labels as such).
 */
import { appConfig } from '../../../config/index.js';
import { createLogger } from '../../../core/logger.js';
import { createEmbeddingService } from '../../embeddings/index.js';
import { buildEmbeddingText } from '../../../services/CatalogService.js';
import { closePool } from '../pool.js';
import { PgProductRepository } from '../PgProductRepository.js';
import { SEED_CATALOG } from '../seed/catalog.js';
import type { Product } from '../../../types/domain.js';

const log = createLogger('db:seed');

async function main(): Promise<void> {
  if (!appConfig.database.url) {
    log.error('DATABASE_URL is not set. Nothing to seed - the app will use the in-memory catalog.');
    process.exitCode = 1;
    return;
  }

  const embeddings = createEmbeddingService();
  log.info('embedding catalog', { products: SEED_CATALOG.length, provider: embeddings.name });

  const texts = SEED_CATALOG.map((product) => buildEmbeddingText({ ...product, embedding: null }));
  const vectors = await embeddings.embed(texts, 'RETRIEVAL_DOCUMENT');

  const products: Product[] = SEED_CATALOG.map((product, index) => ({
    ...product,
    embedding: vectors[index] ?? null,
  }));

  const repository = new PgProductRepository();
  try {
    await repository.replaceAll(products);
    const health = await repository.healthCheck();
    log.info('seed complete', { detail: health.detail, provider: embeddings.name });

    if (embeddings.isFallback) {
      log.warn(
        'Embeddings came from the OFFLINE provider. Set GEMINI_API_KEY and re-run db:seed for real semantic vectors.',
      );
    }
  } catch (error) {
    log.error('seed failed', { error: (error as Error).message });
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

main().catch((error) => {
  log.error('unexpected seed error', { error: (error as Error).message });
  process.exitCode = 1;
});
