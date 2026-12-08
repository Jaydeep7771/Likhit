/**
 * Typed API client.
 *
 * Thin on purpose: React Query owns caching and retries, this layer owns
 * request shape and error normalisation so no component ever touches `fetch`.
 */
import type { PipelineEvent, RecognitionResult } from './types';

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function unwrap<T>(response: Response): Promise<T> {
  if (response.ok) return (await response.json()) as T;

  // The server always answers errors as { error: { code, message } }.
  let code = 'HTTP_ERROR';
  let message = `Request failed with ${response.status}`;
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } };
    code = body.error?.code ?? code;
    message = body.error?.message ?? message;
  } catch {
    /* non-JSON error body; keep the defaults */
  }
  throw new ApiError(message, code, response.status);
}

// ---------------------------------------------------------------------------
// Health / capabilities
// ---------------------------------------------------------------------------

export interface HealthResponse {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  env: string;
  providers: {
    gemini: { live: boolean; visionModel: string; reasoningModel: string; transport: string };
    embeddings: { cached: number; degraded: boolean; provider: string };
    repository: { name: string; vectorIndex: string; ok: boolean; detail: string };
  };
  catalog: {
    products: number;
    embedded: number;
    aliases: number;
    categories: number;
    repository: string;
    vectorIndex: string;
    embeddingProvider: string;
    embeddingFallback: boolean;
  };
  retrieval: { topK: number; vectorCandidates: number; weights: Record<string, number> };
  decision: { minAcceptConfidence: number; ambiguityMargin: number };
}

export function fetchHealth(): Promise<HealthResponse> {
  return fetch(`${API_BASE}/health`).then(unwrap<HealthResponse>);
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export interface CatalogProduct {
  id: string;
  canonicalName: string;
  brand: string | null;
  category: string;
  languages: string[];
  unitHint: string | null;
  aliasCount: number;
  aliases: string[];
  hasEmbedding: boolean;
}

export interface ProductsResponse {
  total: number;
  returned: number;
  products: CatalogProduct[];
}

export function fetchProducts(): Promise<ProductsResponse> {
  return fetch(`${API_BASE}/products?limit=500`).then(unwrap<ProductsResponse>);
}

export interface SearchCandidate {
  rank: number;
  id: string;
  canonicalName: string;
  brand: string | null;
  category: string;
  matchedAlias: string | null;
  sources: string[];
  scores: { alias: number; vector: number; fuzzy: number; editDistance: number; bm25: number; hybrid: number };
  raw: Record<string, number>;
  explain: string[];
}

export interface SearchResponse {
  query: string;
  latencyMs: number;
  stats: Record<string, number>;
  candidates: SearchCandidate[];
}

export function searchCatalog(query: string): Promise<SearchResponse> {
  return fetch(`${API_BASE}/products/search?q=${encodeURIComponent(query)}`).then(unwrap<SearchResponse>);
}

// ---------------------------------------------------------------------------
// Recognition
// ---------------------------------------------------------------------------

export function recognize(file: File): Promise<RecognitionResult> {
  const form = new FormData();
  form.append('image', file);
  return fetch(`${API_BASE}/recognize`, { method: 'POST', body: form }).then(unwrap<RecognitionResult>);
}

/**
 * Streams the pipeline over SSE.
 *
 * `fetch` + a manual SSE parser rather than `EventSource`, because EventSource
 * cannot issue a POST and we have to send the image in the request body.
 * Frames are delimited by a blank line; we buffer until one is complete so a
 * chunk boundary mid-JSON cannot corrupt an event.
 */
export async function recognizeStream(
  file: File,
  onEvent: (event: PipelineEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const form = new FormData();
  form.append('image', file);

  const response = await fetch(`${API_BASE}/recognize/stream`, { method: 'POST', body: form, signal });

  if (!response.ok) {
    await unwrap<never>(response);
    return;
  }
  if (!response.body) throw new ApiError('Streaming is not supported by this browser', 'NO_STREAM', 0);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    let separator = buffer.indexOf('\n\n');
    while (separator !== -1) {
      const frame = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      separator = buffer.indexOf('\n\n');

      const dataLines = frame
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim());

      if (dataLines.length === 0) continue; // comment/heartbeat frame

      try {
        onEvent(JSON.parse(dataLines.join('\n')) as PipelineEvent);
      } catch {
        // A malformed frame must not kill the stream; skip it.
      }
    }
  }
}
