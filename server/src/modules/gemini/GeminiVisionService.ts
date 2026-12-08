/**
 * Stage 1 implementation: handwriting -> structured lines.
 *
 * Owns prompt selection, schema enforcement and, crucially, *validation of the
 * model's own output*. Anything malformed is coerced or dropped here, so the
 * rest of the pipeline can rely on `VisionExtraction` being well-formed.
 */
import { appConfig } from '../../config/index.js';
import { AppError } from '../../core/errors.js';
import { createLogger } from '../../core/logger.js';
import { clampNumber, extractJson } from '../../utils/json.js';
import {
  VISION_RESPONSE_SCHEMA,
  VISION_SYSTEM_INSTRUCTION,
  buildVisionUserPrompt,
} from '../prompts/index.js';
import type { ExtractedLine, VisionExtraction } from '../../types/domain.js';
import type { IGeminiClient, IVisionExtractor, ImagePayload } from './types.js';

const log = createLogger('gemini:vision');

/** Loose shape of what the model returns, before validation. */
interface RawVisionPayload {
  lines?: unknown;
  detected_languages?: unknown;
  overall_confidence?: unknown;
  notes?: unknown;
}

export class GeminiVisionService implements IVisionExtractor {
  readonly name: string;
  private readonly client: IGeminiClient;
  private readonly model: string;

  constructor(client: IGeminiClient, model = appConfig.gemini.visionModel) {
    this.client = client;
    this.model = model;
    this.name = `${client.name}:${model}`;
  }

  async extract(image: ImagePayload): Promise<VisionExtraction> {
    const response = await this.client.generate({
      purpose: 'vision',
      model: this.model,
      systemInstruction: VISION_SYSTEM_INSTRUCTION,
      userPrompt: buildVisionUserPrompt(),
      image,
      responseSchema: VISION_RESPONSE_SCHEMA,
      temperature: 0,
    });

    const payload = extractJson(response.text) as RawVisionPayload;
    const lines = this.parseLines(payload.lines);

    if (lines.length === 0) {
      // Not an exception: a blank or illegible page is a legitimate outcome.
      log.warn('vision returned zero usable lines', { model: this.model });
    }

    const declaredLanguages = Array.isArray(payload.detected_languages)
      ? payload.detected_languages.filter((l): l is string => typeof l === 'string')
      : [];

    // Trust the per-line languages over the page-level summary, then union.
    const languages = [...new Set([...declaredLanguages, ...lines.map((l) => l.language)])].filter(Boolean);

    return {
      lines,
      detectedLanguages: languages,
      overallConfidence: clampNumber(
        payload.overall_confidence,
        0,
        1,
        lines.length > 0 ? average(lines.map((l) => l.confidence)) : 0,
      ),
      notes: Array.isArray(payload.notes) ? payload.notes.filter((n): n is string => typeof n === 'string') : [],
      rawResponse: response.text,
      model: response.model,
      latencyMs: response.latencyMs,
      usedFallback: response.usedFallback,
    };
  }

  /**
   * Defensive parsing. The model is schema-constrained but we still validate:
   * a schema guarantees shape, not sanity, and empty transcriptions do happen.
   */
  private parseLines(raw: unknown): ExtractedLine[] {
    if (!Array.isArray(raw)) {
      throw new AppError('VISION_FAILED', 'Vision response did not contain a "lines" array');
    }

    const lines: ExtractedLine[] = [];

    for (const entry of raw) {
      if (typeof entry !== 'object' || entry === null) continue;
      const record = entry as Record<string, unknown>;
      const text = typeof record.text === 'string' ? record.text.trim() : '';
      if (!text) continue;

      lines.push({
        index: lines.length,
        text,
        language: typeof record.language === 'string' && record.language.trim() ? record.language.trim() : 'Unknown',
        confidence: clampNumber(record.confidence, 0, 1, 0.5),
        ambiguities: Array.isArray(record.ambiguities)
          ? record.ambiguities.filter((a): a is string => typeof a === 'string')
          : [],
      });
    }

    return lines;
  }
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
