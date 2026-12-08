/**
 * Offline transport used when GEMINI_API_KEY is absent.
 *
 * It is honest about what it is:
 *  - For VISION it returns a fixed, representative multilingual list so the
 *    whole pipeline, UI and debug panel can be exercised end to end. It does
 *    not look at the uploaded pixels, and every response is flagged
 *    `usedFallback: true` and badged in the UI.
 *  - For REASONING it does NOT fake an LLM opinion. It returns the top hybrid
 *    candidate for each line with the retrieval evidence as its reason. In
 *    other words, with no API key the system degrades to pure retrieval, which
 *    is precisely the behaviour the architecture is designed to guarantee.
 */
import { createLogger } from '../../core/logger.js';
import { sleep } from '../../utils/async.js';
import type { GenerateRequest, GenerateResponse, IGeminiClient } from './types.js';

const log = createLogger('gemini:mock');

/** Shape the reasoning pipeline passes in via `mockContext`. */
export interface MockReasoningContext {
  lines: {
    lineIndex: number;
    language: string;
    quantity: number | null;
    unit: string | null;
    candidates: {
      productId: string;
      product: string;
      hybrid: number;
      alias: number;
      matchedAlias: string | null;
    }[];
  }[];
}

/**
 * A representative handwritten kirana list: mixed scripts, a misspelling, a
 * vernacular fraction, and a bare quantity with no unit.
 */
const DEMO_LINES = [
  { text: 'शक्कर 2kg', language: 'Hindi', confidence: 0.93, ambiguities: [] as string[] },
  { text: 'Atta 5 kg', language: 'English', confidence: 0.96, ambiguities: [] as string[] },
  { text: 'Oil 1', language: 'English', confidence: 0.78, ambiguities: ['unit not written'] },
  { text: 'ਚੀਨੀ 1 kg', language: 'Punjabi', confidence: 0.88, ambiguities: [] as string[] },
  { text: 'Suger 500g', language: 'English', confidence: 0.81, ambiguities: ['Suger / Sugar'] },
  { text: 'आधा किलो दाल', language: 'Hindi', confidence: 0.85, ambiguities: [] as string[] },
  { text: 'Maggi 4 pkt', language: 'English', confidence: 0.94, ambiguities: [] as string[] },
  { text: 'दूध 2 लीटर', language: 'Hindi', confidence: 0.9, ambiguities: [] as string[] },
];

export class MockGeminiClient implements IGeminiClient {
  readonly name = 'mock-offline';
  readonly isFallback = true;

  async generate(request: GenerateRequest): Promise<GenerateResponse> {
    const startedAt = Date.now();
    // A small delay keeps the animated pipeline legible instead of snapping
    // through every stage in one frame.
    await sleep(request.purpose === 'vision' ? 520 : 340);

    log.warn('serving mock response (no GEMINI_API_KEY configured)', { purpose: request.purpose });

    const text =
      request.purpose === 'vision' ? this.mockVision() : this.mockReasoning(request.mockContext as MockReasoningContext);

    return {
      text,
      model: `${request.model} [mock]`,
      latencyMs: Date.now() - startedAt,
      usedFallback: true,
      usage: { promptTokens: null, outputTokens: null },
      raw: { mock: true, purpose: request.purpose, note: 'Synthesised offline; no model was called.' },
    };
  }

  private mockVision(): string {
    return JSON.stringify(
      {
        lines: DEMO_LINES,
        detected_languages: ['Hindi', 'English', 'Punjabi'],
        overall_confidence: 0.88,
        notes: [
          'MOCK RESPONSE: no GEMINI_API_KEY configured, so the uploaded image was not read.',
          'Set GEMINI_API_KEY to transcribe the real image.',
        ],
      },
      null,
      2,
    );
  }

  private mockReasoning(context: MockReasoningContext | undefined): string {
    const lines = context?.lines ?? [];

    return JSON.stringify(
      {
        decisions: lines.map((line) => {
          const [best, ...rest] = line.candidates;
          if (!best) {
            return {
              line_index: line.lineIndex,
              product_id: '',
              product: '',
              quantity: line.quantity ?? 0,
              unit: line.unit ?? '',
              confidence: 0,
              reason: 'No candidate was retrieved for this line.',
              alternatives: [],
            };
          }

          const aliasNote = best.matchedAlias
            ? `alias "${best.matchedAlias}" matched (alias score ${best.alias.toFixed(2)})`
            : `no direct alias match; ranked on combined signals`;

          return {
            line_index: line.lineIndex,
            product_id: best.productId,
            product: best.product,
            quantity: line.quantity ?? 0,
            unit: line.unit ?? '',
            // Confidence IS the retrieval score here - we are not inventing one.
            confidence: Number(best.hybrid.toFixed(3)),
            reason: `Retrieval-only decision (offline mode): ${aliasNote}; hybrid score ${best.hybrid.toFixed(3)}.`,
            alternatives: rest.slice(0, 2).map((alt) => ({
              product_id: alt.productId,
              product: alt.product,
              confidence: Number(alt.hybrid.toFixed(3)),
            })),
          };
        }),
      },
      null,
      2,
    );
  }
}
