/** Public surface of the embeddings module. */
export type { IEmbeddingProvider, EmbeddingTaskType } from './types.js';
export { HashEmbeddingProvider } from './HashEmbeddingProvider.js';
export { GeminiEmbeddingProvider } from './GeminiEmbeddingProvider.js';
export { EmbeddingService } from './EmbeddingService.js';

import { appConfig } from '../../config/index.js';
import { GeminiEmbeddingProvider } from './GeminiEmbeddingProvider.js';
import { HashEmbeddingProvider } from './HashEmbeddingProvider.js';
import { EmbeddingService } from './EmbeddingService.js';

/**
 * Factory: picks the live provider when a key is configured, otherwise the
 * deterministic offline one. Wrapped in the caching service either way.
 */
export function createEmbeddingService(): EmbeddingService {
  const dimensions = appConfig.database.embeddingDimensions;
  const provider = appConfig.gemini.live
    ? new GeminiEmbeddingProvider(appConfig.gemini.apiKey as string, appConfig.gemini.embeddingModel, dimensions)
    : new HashEmbeddingProvider(dimensions);
  return new EmbeddingService(provider);
}
