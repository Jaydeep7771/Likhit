/**
 * Gemini module contracts.
 *
 * `IGeminiClient` is a thin transport abstraction (one call = one
 * generateContent round trip). The two services above it - vision and
 * reasoning - own prompt construction, schema enforcement and response
 * validation. That split is what lets us swap the transport for a mock, a
 * Vertex AI endpoint, or an entirely different model vendor.
 */
import type {
  Candidate,
  NormalizedLine,
  ReasoningOutput,
  VisionExtraction,
} from '../../types/domain.js';

export interface ImagePayload {
  /** Raw image bytes. */
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

/** Tells the mock transport which shape of answer to synthesise. */
export type GenerationPurpose = 'vision' | 'reasoning';

export interface GenerateRequest {
  purpose: GenerationPurpose;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  image?: ImagePayload;
  responseSchema?: unknown;
  temperature?: number;
  maxOutputTokens?: number;
  /** Extra context the mock transport uses to produce a plausible answer. */
  mockContext?: unknown;
}

export interface GenerateResponse {
  /** Concatenated text parts of the first candidate. */
  text: string;
  model: string;
  latencyMs: number;
  /** True when a mock/offline transport answered. */
  usedFallback: boolean;
  /** Token accounting, when the API reports it. */
  usage: { promptTokens: number | null; outputTokens: number | null };
  /** Unparsed transport payload, surfaced in the debug panel. */
  raw: unknown;
}

export interface IGeminiClient {
  readonly name: string;
  readonly isFallback: boolean;
  generate(request: GenerateRequest): Promise<GenerateResponse>;
}

/** Stage 1 contract. Replace with Textract/Vision/Surya without touching the pipeline. */
export interface IVisionExtractor {
  readonly name: string;
  extract(image: ImagePayload): Promise<VisionExtraction>;
}

/** Stage 4 contract. Replace with any constrained-selection reasoner. */
export interface IProductSelector {
  readonly name: string;
  select(input: readonly { line: NormalizedLine; candidates: Candidate[] }[]): Promise<ReasoningOutput>;
}
