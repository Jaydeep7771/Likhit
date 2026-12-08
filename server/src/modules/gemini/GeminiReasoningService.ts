/**
 * Stage 4 implementation: constrained product selection.
 *
 * Two validation layers live here, and they are the whole point:
 *
 *  1. Shape validation - decisions are coerced to the declared types.
 *  2. MEMBERSHIP validation - every returned product_id is checked against the
 *     candidate list for that specific line. An id the model invented, or
 *     borrowed from a different line, is stripped out here and reported. The
 *     arbiter downstream then falls back to the retrieval winner.
 *
 * This is the mechanical implementation of "never trust Gemini alone".
 */
import { appConfig } from '../../config/index.js';
import { AppError } from '../../core/errors.js';
import { createLogger } from '../../core/logger.js';
import { clampNumber, extractJson } from '../../utils/json.js';
import {
  REASONING_RESPONSE_SCHEMA,
  REASONING_SYSTEM_INSTRUCTION,
  buildReasoningUserPrompt,
} from '../prompts/index.js';
import { canonicalUnit } from '../alias/quantity.js';
import type { Candidate, NormalizedLine, ReasoningDecision, ReasoningOutput } from '../../types/domain.js';
import type { MockReasoningContext } from './MockGeminiClient.js';
import type { IGeminiClient, IProductSelector } from './types.js';

const log = createLogger('gemini:reasoning');

export interface ReasoningInput {
  line: NormalizedLine;
  candidates: Candidate[];
}

export class GeminiReasoningService implements IProductSelector {
  readonly name: string;
  private readonly client: IGeminiClient;
  private readonly model: string;

  constructor(client: IGeminiClient, model = appConfig.gemini.reasoningModel) {
    this.client = client;
    this.model = model;
    this.name = `${client.name}:${model}`;
  }

  async select(inputs: readonly ReasoningInput[]): Promise<ReasoningOutput> {
    if (inputs.length === 0) {
      return { decisions: [], rawResponse: '', model: this.model, latencyMs: 0, usedFallback: false };
    }

    const response = await this.client.generate({
      purpose: 'reasoning',
      model: this.model,
      systemInstruction: REASONING_SYSTEM_INSTRUCTION,
      userPrompt: buildReasoningUserPrompt(inputs),
      responseSchema: REASONING_RESPONSE_SCHEMA,
      temperature: 0,
      mockContext: this.buildMockContext(inputs),
    });

    const payload = extractJson(response.text) as { decisions?: unknown };
    if (!Array.isArray(payload.decisions)) {
      throw new AppError('REASONING_FAILED', 'Reasoning response did not contain a "decisions" array');
    }

    // Index candidates per line so membership checks are O(1).
    const allowedByLine = new Map<number, Map<string, Candidate>>();
    for (const input of inputs) {
      allowedByLine.set(input.line.index, new Map(input.candidates.map((c) => [c.product.id, c])));
    }

    const decisions: ReasoningDecision[] = [];

    for (const entry of payload.decisions) {
      if (typeof entry !== 'object' || entry === null) continue;
      const record = entry as Record<string, unknown>;

      const lineIndex = Number(record.line_index);
      if (!Number.isInteger(lineIndex)) {
        log.warn('discarding decision with non-integer line_index', { value: record.line_index });
        continue;
      }

      const allowed = allowedByLine.get(lineIndex);
      if (!allowed) {
        log.warn('discarding decision for a line we never sent', { lineIndex });
        continue;
      }

      const claimedId = typeof record.product_id === 'string' ? record.product_id.trim() : '';
      const matched = claimedId ? allowed.get(claimedId) : undefined;

      if (claimedId && !matched) {
        // Hallucinated or cross-contaminated id. Record it; do not use it.
        log.warn('model selected a product outside the candidate set - rejecting', {
          lineIndex,
          claimedId,
          candidateCount: allowed.size,
        });
      }

      const unit = typeof record.unit === 'string' ? canonicalUnit(record.unit) : null;
      const quantityRaw = Number(record.quantity);
      const quantity = Number.isFinite(quantityRaw) && quantityRaw > 0 ? quantityRaw : null;

      decisions.push({
        lineIndex,
        productId: matched ? matched.product.id : null,
        product: matched ? matched.product.canonicalName : null,
        quantity,
        unit,
        confidence: matched ? clampNumber(record.confidence, 0, 1, 0.5) : 0,
        reason:
          typeof record.reason === 'string' && record.reason.trim()
            ? record.reason.trim()
            : 'No reason supplied by the model.',
        alternatives: this.parseAlternatives(record.alternatives, allowed),
        rejectedProductId: claimedId && !matched ? claimedId : null,
      });
    }

    // A line the model silently skipped still needs an answer; the arbiter
    // handles the gap, but it must know the gap exists.
    const answered = new Set(decisions.map((d) => d.lineIndex));
    for (const input of inputs) {
      if (!answered.has(input.line.index)) {
        log.warn('model omitted a line; arbiter will fall back to retrieval', { lineIndex: input.line.index });
      }
    }

    return {
      decisions,
      rawResponse: response.text,
      model: response.model,
      latencyMs: response.latencyMs,
      usedFallback: response.usedFallback,
    };
  }

  /** Alternatives are membership-checked exactly like the primary choice. */
  private parseAlternatives(raw: unknown, allowed: Map<string, Candidate>) {
    if (!Array.isArray(raw)) return [];
    const alternatives = [];

    for (const entry of raw) {
      if (typeof entry !== 'object' || entry === null) continue;
      const record = entry as Record<string, unknown>;
      const id = typeof record.product_id === 'string' ? record.product_id.trim() : '';
      const candidate = allowed.get(id);
      if (!candidate) continue;

      alternatives.push({
        productId: candidate.product.id,
        product: candidate.product.canonicalName,
        confidence: clampNumber(record.confidence, 0, 1, 0.3),
      });
      if (alternatives.length >= 3) break;
    }

    return alternatives;
  }

  /** Gives the offline transport enough to return the retrieval winner. */
  private buildMockContext(inputs: readonly ReasoningInput[]): MockReasoningContext {
    return {
      lines: inputs.map(({ line, candidates }) => ({
        lineIndex: line.index,
        language: line.language,
        quantity: line.quantity.quantity,
        unit: line.quantity.unit,
        candidates: candidates.slice(0, 3).map((candidate) => ({
          productId: candidate.product.id,
          product: candidate.product.canonicalName,
          hybrid: candidate.scores.hybrid,
          alias: candidate.scores.alias,
          matchedAlias: candidate.matchedAlias,
        })),
      })),
    };
  }
}
