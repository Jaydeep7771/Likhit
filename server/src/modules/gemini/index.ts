/** Public surface of the gemini module, plus the transport factory. */
export type {
  IGeminiClient,
  IVisionExtractor,
  IProductSelector,
  GenerateRequest,
  GenerateResponse,
  ImagePayload,
  GenerationPurpose,
} from './types.js';
export { GeminiClient } from './GeminiClient.js';
export { MockGeminiClient } from './MockGeminiClient.js';
export { GeminiVisionService } from './GeminiVisionService.js';
export { GeminiReasoningService } from './GeminiReasoningService.js';
export type { ReasoningInput } from './GeminiReasoningService.js';

import { appConfig } from '../../config/index.js';
import { GeminiClient } from './GeminiClient.js';
import { MockGeminiClient } from './MockGeminiClient.js';
import { GeminiVisionService } from './GeminiVisionService.js';
import { GeminiReasoningService } from './GeminiReasoningService.js';
import type { IGeminiClient } from './types.js';

/** One transport instance is shared by the vision and reasoning services. */
export function createGeminiClient(): IGeminiClient {
  return appConfig.gemini.live ? new GeminiClient(appConfig.gemini.apiKey as string) : new MockGeminiClient();
}

export function createVisionExtractor(client: IGeminiClient = createGeminiClient()): GeminiVisionService {
  return new GeminiVisionService(client);
}

export function createProductSelector(client: IGeminiClient = createGeminiClient()): GeminiReasoningService {
  return new GeminiReasoningService(client);
}
