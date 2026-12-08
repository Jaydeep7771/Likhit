/**
 * Composition root.
 *
 * The ONLY file that decides which concrete implementation satisfies each
 * interface. Every other module depends on abstractions, so swapping a
 * component - Gemini for Claude, pgvector for Qdrant, the alias dictionary for
 * a learned normaliser - is an edit here and nowhere else.
 */
import { appConfig } from '../config/index.js';
import { createLogger } from '../core/logger.js';
import { createProductRepository, type IProductRepository } from '../modules/database/index.js';
import { createEmbeddingService, type EmbeddingService } from '../modules/embeddings/index.js';
import {
  createGeminiClient,
  createProductSelector,
  createVisionExtractor,
  type IGeminiClient,
  type IProductSelector,
  type IVisionExtractor,
} from '../modules/gemini/index.js';
import { HybridRetriever } from '../modules/retrieval/index.js';
import { CatalogService } from './CatalogService.js';
import { PipelineService } from './PipelineService.js';

const log = createLogger('container');

export interface Container {
  repository: IProductRepository;
  embeddings: EmbeddingService;
  catalog: CatalogService;
  retriever: HybridRetriever;
  gemini: IGeminiClient;
  vision: IVisionExtractor;
  selector: IProductSelector;
  pipeline: PipelineService;
  shutdown(): Promise<void>;
}

export async function createContainer(): Promise<Container> {
  log.info('wiring application', {
    geminiLive: appConfig.gemini.live,
    databaseLive: appConfig.database.live,
    pgvector: appConfig.database.pgvectorEnabled,
  });

  if (!appConfig.gemini.live) {
    log.warn('GEMINI_API_KEY is not set - vision uses a fixed demo transcription and reasoning degrades to retrieval-only');
  }

  const repository = await createProductRepository();
  const embeddings = createEmbeddingService();

  const catalog = new CatalogService(repository, embeddings);
  await catalog.refresh();

  const gemini = createGeminiClient();
  const vision = createVisionExtractor(gemini);
  const selector = createProductSelector(gemini);

  const retriever = new HybridRetriever(catalog, repository, embeddings);
  const pipeline = new PipelineService(vision, catalog, retriever, selector, embeddings, repository);

  return {
    repository,
    embeddings,
    catalog,
    retriever,
    gemini,
    vision,
    selector,
    pipeline,
    async shutdown() {
      await repository.close().catch((error) => log.error('repository close failed', { error: error.message }));
    },
  };
}
