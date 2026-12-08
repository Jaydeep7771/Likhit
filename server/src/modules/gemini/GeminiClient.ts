/**
 * HTTP transport for the Google AI Studio `generateContent` endpoint.
 *
 * Deliberately uses `fetch` rather than the SDK: one less dependency to pin,
 * and full control over timeouts, retry classification and the raw payload we
 * hand to the debug panel.
 */
import { appConfig } from '../../config/index.js';
import { AppError } from '../../core/errors.js';
import { createLogger } from '../../core/logger.js';
import { withRetry, withTimeout } from '../../utils/async.js';
import type { GenerateRequest, GenerateResponse, IGeminiClient } from './types.js';

const log = createLogger('gemini:client');

interface GeminiApiResponse {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

export class GeminiClient implements IGeminiClient {
  readonly name = 'google-ai-studio';
  readonly isFallback = false;

  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, baseUrl = appConfig.gemini.baseUrl) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl;
  }

  async generate(request: GenerateRequest): Promise<GenerateResponse> {
    const startedAt = Date.now();
    const model = request.model.startsWith('models/') ? request.model : `models/${request.model}`;
    // Key in a header rather than the query string - see GeminiEmbeddingProvider.
    const url = `${this.baseUrl}/${model}:generateContent`;

    const parts: Record<string, unknown>[] = [];
    if (request.image) {
      parts.push({
        inline_data: {
          mime_type: request.image.mimeType,
          data: request.image.buffer.toString('base64'),
        },
      });
    }
    parts.push({ text: request.userPrompt });

    const body = {
      system_instruction: { parts: [{ text: request.systemInstruction }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        // Temperature 0 by default: transcription and constrained selection are
        // not creative tasks, and determinism makes regressions reproducible.
        temperature: request.temperature ?? 0,
        maxOutputTokens: request.maxOutputTokens ?? 8192,
        responseMimeType: 'application/json',
        ...(request.responseSchema ? { responseSchema: request.responseSchema } : {}),
      },
    };

    const payload = await withRetry(
      async (attempt) => {
        if (attempt > 0) log.warn('retrying generateContent', { attempt, model: request.model });

        const response = await withTimeout(
          fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
            body: JSON.stringify(body),
          }),
          appConfig.gemini.timeoutMs,
          `Gemini ${request.purpose}`,
        );

        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          // 429/5xx are worth retrying; 400/403 mean our request is wrong.
          const retryable = response.status === 429 || response.status >= 500;
          throw new AppError(
            retryable ? 'UPSTREAM_ERROR' : request.purpose === 'vision' ? 'VISION_FAILED' : 'REASONING_FAILED',
            `Gemini ${request.purpose} request failed (${response.status})`,
            { body: detail.slice(0, 800) },
          );
        }

        return (await response.json()) as GeminiApiResponse;
      },
      {
        retries: appConfig.gemini.maxRetries,
        shouldRetry: (error) => {
          if (error instanceof AppError) return error.code === 'UPSTREAM_ERROR';
          // Network-level failures and timeouts are plain Errors.
          return true;
        },
        onRetry: (error, attempt) =>
          log.warn('gemini call failed, backing off', { attempt, error: (error as Error).message }),
      },
    );

    if (payload.promptFeedback?.blockReason) {
      throw new AppError(
        request.purpose === 'vision' ? 'VISION_FAILED' : 'REASONING_FAILED',
        `Gemini blocked the request: ${payload.promptFeedback.blockReason}`,
      );
    }

    const candidate = payload.candidates?.[0];
    const text = (candidate?.content?.parts ?? [])
      .map((part) => part.text ?? '')
      .join('')
      .trim();

    if (!text) {
      throw new AppError(
        request.purpose === 'vision' ? 'VISION_FAILED' : 'REASONING_FAILED',
        `Gemini returned no text (finishReason: ${candidate?.finishReason ?? 'unknown'})`,
        { raw: payload },
      );
    }

    return {
      text,
      model: request.model,
      latencyMs: Date.now() - startedAt,
      usedFallback: false,
      usage: {
        promptTokens: payload.usageMetadata?.promptTokenCount ?? null,
        outputTokens: payload.usageMetadata?.candidatesTokenCount ?? null,
      },
      raw: payload,
    };
  }
}
