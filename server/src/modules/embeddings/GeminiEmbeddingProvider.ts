/**
 * Live embedding provider backed by the Google AI Studio embeddings endpoint.
 *
 * Uses `:batchEmbedContents` so seeding 100+ products is a handful of requests
 * rather than one per row, and threads `taskType` through so queries and
 * documents are embedded asymmetrically (measurably better recall).
 */
import { appConfig } from '../../config/index.js';
import { AppError } from '../../core/errors.js';
import { createLogger } from '../../core/logger.js';
import { withRetry, withTimeout } from '../../utils/async.js';
import { l2Normalize } from '../search/vector.js';
import type { EmbeddingTaskType, IEmbeddingProvider } from './types.js';

const log = createLogger('embeddings:gemini');

/** Gemini caps batch size; 100 is comfortably inside the documented limit. */
const BATCH_SIZE = 100;

interface BatchEmbedResponse {
  embeddings?: { values?: number[] }[];
}

export class GeminiEmbeddingProvider implements IEmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  readonly isFallback = false;

  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, model = appConfig.gemini.embeddingModel, dimensions = appConfig.database.embeddingDimensions) {
    this.apiKey = apiKey;
    this.model = model.startsWith('models/') ? model : `models/${model}`;
    this.baseUrl = appConfig.gemini.baseUrl;
    this.dimensions = dimensions;
    this.name = `gemini:${model}`;
  }

  async embed(texts: readonly string[], taskType: EmbeddingTaskType = 'RETRIEVAL_DOCUMENT'): Promise<number[][]> {
    if (texts.length === 0) return [];

    const results: number[][] = [];
    for (let offset = 0; offset < texts.length; offset += BATCH_SIZE) {
      const batch = texts.slice(offset, offset + BATCH_SIZE);
      results.push(...(await this.embedBatch(batch, taskType)));
    }
    return results;
  }

  private async embedBatch(batch: readonly string[], taskType: EmbeddingTaskType): Promise<number[][]> {
    // The key travels in a header, not the query string: URLs end up in proxy
    // logs, access logs and error reports, and a leaked API key there is a
    // live credential. `x-goog-api-key` is the documented header form.
    const url = `${this.baseUrl}/${this.model}:batchEmbedContents`;

    const body = {
      requests: batch.map((text) => ({
        model: this.model,
        content: { parts: [{ text: text || ' ' }] },
        taskType,
        // Only honoured by models that support Matryoshka truncation; harmless
        // elsewhere because the response is re-checked below.
        outputDimensionality: this.dimensions,
      })),
    };

    const payload = await withRetry(
      async (attempt) => {
        if (attempt > 0) log.warn('retrying embedding batch', { attempt, size: batch.length });

        const response = await withTimeout(
          fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
            body: JSON.stringify(body),
          }),
          appConfig.gemini.timeoutMs,
          'Gemini embedContent',
        );

        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          throw new AppError(
            response.status >= 500 ? 'UPSTREAM_ERROR' : 'EMBEDDING_FAILED',
            `Embedding request failed (${response.status})`,
            { body: detail.slice(0, 500) },
          );
        }

        return (await response.json()) as BatchEmbedResponse;
      },
      {
        retries: appConfig.gemini.maxRetries,
        shouldRetry: (error) =>
          error instanceof AppError ? error.code === 'UPSTREAM_ERROR' || error.code === 'UPSTREAM_TIMEOUT' : true,
      },
    );

    const embeddings = payload.embeddings ?? [];
    if (embeddings.length !== batch.length) {
      throw new AppError('EMBEDDING_FAILED', `Expected ${batch.length} embeddings, received ${embeddings.length}`);
    }

    return embeddings.map((item, index) => {
      const values = item.values;
      if (!values || values.length === 0) {
        throw new AppError('EMBEDDING_FAILED', `Empty embedding at index ${index}`);
      }
      // Guard the DB column width: pad or truncate rather than failing a seed.
      const sized = this.fit(values);
      return l2Normalize(sized);
    });
  }

  private fit(values: number[]): number[] {
    if (values.length === this.dimensions) return values;
    if (values.length > this.dimensions) return values.slice(0, this.dimensions);
    return [...values, ...new Array<number>(this.dimensions - values.length).fill(0)];
  }
}
