/**
 * Stage 5: arbitration between retrieval and the LLM.
 *
 * This is where "never trust Gemini alone" stops being a slogan. The LLM's
 * answer is treated as a *proposal* that must survive three checks:
 *
 *   1. Membership  - is it one of the candidates we retrieved?
 *                    (enforced upstream in GeminiReasoningService; a rejected
 *                    id arrives here as `rejectedProductId` and we report it)
 *   2. Support     - does the retrieval evidence for its pick come close to
 *                    the evidence for the retrieval winner? A rerank from #1
 *                    to #3 is plausible; a rerank from #1 to #17 is not.
 *   3. Calibration - the final confidence is dominated by retrieval score, not
 *                    by the model's self-reported certainty, because an LLM's
 *                    stated confidence is not a probability.
 *
 * Fail any check and the retrieval winner is used instead, with the reason
 * recorded. The final prediction therefore always comes from the hybrid
 * pipeline; the LLM can only reorder within the evidence, never escape it.
 */
import { appConfig } from '../../config/index.js';
import { createLogger } from '../../core/logger.js';
import type {
  ArbitrationVerdict,
  Candidate,
  ItemStatus,
  NormalizedLine,
  ReasoningDecision,
  RecognizedItem,
} from '../../types/domain.js';

const log = createLogger('arbiter');

/**
 * How far below the retrieval winner an LLM pick may sit and still be accepted.
 * 0.18 on a [0,1] scale allows a genuine tie-break (e.g. 0.74 vs 0.61 when the
 * line's language favours the lower-ranked candidate) while rejecting a jump to
 * something the retrievers barely matched.
 */
const MAX_SUPPORT_DROP = 0.18;

/** Below this absolute hybrid score, an LLM pick is never accepted. */
const MIN_SUPPORT_FLOOR = 0.3;

/** Retrieval score carries this much of the final confidence; LLM the rest. */
const RETRIEVAL_CONFIDENCE_SHARE = 0.65;

export interface ArbitrationInput {
  line: NormalizedLine;
  candidates: Candidate[];
  decision: ReasoningDecision | undefined;
  /** The vision model's legibility confidence for this line, in [0,1]. */
  lineConfidence: number;
  /** True when vision was served by the offline mock - caps confidence. */
  visionUsedFallback: boolean;
  /** True when reasoning was served offline - the decision is retrieval-only. */
  reasoningUsedFallback: boolean;
}

export interface ArbitrationOutcome {
  item: RecognizedItem;
  trace: {
    lineIndex: number;
    verdict: ArbitrationVerdict;
    topHybridProductId: string | null;
    llmProductId: string | null;
    note: string;
  };
}

export interface IDecisionArbiter {
  arbitrate(input: ArbitrationInput): ArbitrationOutcome;
}

export class DecisionArbiter implements IDecisionArbiter {
  constructor(
    private readonly minAcceptConfidence = appConfig.decision.minAcceptConfidence,
    private readonly ambiguityMargin = appConfig.decision.ambiguityMargin,
  ) {}

  arbitrate(input: ArbitrationInput): ArbitrationOutcome {
    const { line, candidates, decision, lineConfidence, visionUsedFallback, reasoningUsedFallback } = input;
    const top = candidates[0];

    // --- No candidates at all: nothing to decide between. -------------------
    if (!top) {
      return this.unmatched(line, 'no_match', 'Retrieval returned no candidates for this line.');
    }

    const llmPick = decision?.productId ? candidates.find((c) => c.product.id === decision.productId) : undefined;

    let chosen: Candidate = top;
    let verdict: ArbitrationVerdict;
    let note: string;

    if (decision?.rejectedProductId) {
      // Check 1 failed upstream: the model named something not in the set.
      chosen = top;
      verdict = 'llm_overridden_hallucination';
      note = `Model proposed "${decision.rejectedProductId}", which was not among the ${candidates.length} retrieved candidates. Rejected; using the retrieval winner.`;
      log.warn('hallucination overridden', { lineIndex: line.index, claimed: decision.rejectedProductId });
    } else if (!decision || !llmPick) {
      // The model abstained or skipped the line: fall back to retrieval.
      chosen = top;
      verdict = 'retrieval_only';
      note = decision
        ? 'Model declined to select a product; using the retrieval winner.'
        : 'Model returned no decision for this line; using the retrieval winner.';
    } else if (llmPick.product.id === top.product.id) {
      chosen = top;
      verdict = 'llm_agreed_with_retrieval';
      note = `Model agreed with the top retrieval candidate (rank 1, hybrid ${top.scores.hybrid.toFixed(3)}).`;
    } else {
      // Check 2: does the evidence support the rerank?
      const drop = top.scores.hybrid - llmPick.scores.hybrid;
      const supported = drop <= MAX_SUPPORT_DROP && llmPick.scores.hybrid >= MIN_SUPPORT_FLOOR;

      if (supported) {
        chosen = llmPick;
        verdict = 'llm_reranked_within_candidates';
        note = `Model reranked from "${top.product.canonicalName}" (${top.scores.hybrid.toFixed(3)}) to "${llmPick.product.canonicalName}" (${llmPick.scores.hybrid.toFixed(3)}), rank ${llmPick.rank}. Within the ${MAX_SUPPORT_DROP} support window, so accepted.`;
      } else {
        chosen = top;
        verdict = 'llm_overridden_low_support';
        note = `Model picked "${llmPick.product.canonicalName}" (rank ${llmPick.rank}, hybrid ${llmPick.scores.hybrid.toFixed(3)}), ${drop.toFixed(3)} below the retrieval winner. Insufficient retrieval support, so overridden.`;
        log.warn('low-support LLM pick overridden', {
          lineIndex: line.index,
          llm: llmPick.product.id,
          top: top.product.id,
          drop: Number(drop.toFixed(3)),
        });
      }
    }

    // --- Check 3: calibrate confidence --------------------------------------
    const llmConfidence = llmPick && llmPick.product.id === chosen.product.id ? (decision?.confidence ?? 0) : 0;
    const runnerUp = candidates.find((c) => c.product.id !== chosen.product.id);
    const margin = runnerUp ? chosen.scores.hybrid - runnerUp.scores.hybrid : 1;

    let confidence = reasoningUsedFallback
      ? chosen.scores.hybrid // offline: confidence IS the retrieval score
      : chosen.scores.hybrid * RETRIEVAL_CONFIDENCE_SHARE + llmConfidence * (1 - RETRIEVAL_CONFIDENCE_SHARE);

    // A barely-separated top-2 is genuinely uncertain regardless of what
    // either component claimed.
    const ambiguous = margin < this.ambiguityMargin;
    if (ambiguous) confidence *= 0.85;

    // Illegible handwriting caps how confident the whole chain may be: no
    // amount of retrieval certainty can outrun an unreadable source line.
    const legibility = line.normalized.length >= 2 ? clamp01(lineConfidence) : clamp01(lineConfidence) * 0.4;
    confidence *= 0.7 + 0.3 * legibility;
    if (visionUsedFallback) confidence *= 0.9;

    confidence = Number(clamp01(confidence).toFixed(4));

    const status: ItemStatus =
      confidence < this.minAcceptConfidence ? 'unmatched' : ambiguous ? 'ambiguous' : 'resolved';

    // Quantity: the deterministic parser wins. It is auditable and it cannot
    // drift; the model's reading is only used where the parser found nothing.
    const quantity = line.quantity.quantity ?? decision?.quantity ?? null;
    const unit = line.quantity.unit ?? decision?.unit ?? null;

    const reasonParts = [
      decision?.reason && !reasoningUsedFallback ? decision.reason : null,
      chosen.explain.length > 0 ? `Evidence: ${chosen.explain.join('; ')}.` : null,
      verdict === 'llm_overridden_hallucination' || verdict === 'llm_overridden_low_support' ? note : null,
      ambiguous && runnerUp
        ? `Close call: "${runnerUp.product.canonicalName}" scored ${runnerUp.scores.hybrid.toFixed(3)} (margin ${margin.toFixed(3)}).`
        : null,
    ].filter((part): part is string => Boolean(part));

    return {
      item: {
        lineIndex: line.index,
        input: line.original,
        language: line.language,
        product: status === 'unmatched' ? null : chosen.product.canonicalName,
        productId: status === 'unmatched' ? null : chosen.product.id,
        brand: status === 'unmatched' ? null : chosen.product.brand,
        category: status === 'unmatched' ? null : chosen.product.category,
        quantity,
        unit,
        confidence,
        reason:
          status === 'unmatched'
            ? `Best candidate "${chosen.product.canonicalName}" scored ${confidence.toFixed(2)}, below the ${this.minAcceptConfidence} acceptance threshold. Flagged for human review.`
            : reasonParts.join(' '),
        status,
        verdict,
        alternatives: (decision?.alternatives ?? []).filter((alt) => alt.productId !== chosen.product.id).slice(0, 2),
      },
      trace: {
        lineIndex: line.index,
        verdict,
        topHybridProductId: top.product.id,
        llmProductId: decision?.productId ?? decision?.rejectedProductId ?? null,
        note,
      },
    };
  }

  private unmatched(line: NormalizedLine, verdict: ArbitrationVerdict, note: string): ArbitrationOutcome {
    return {
      item: {
        lineIndex: line.index,
        input: line.original,
        language: line.language,
        product: null,
        productId: null,
        brand: null,
        category: null,
        quantity: line.quantity.quantity,
        unit: line.quantity.unit,
        confidence: 0,
        reason: note,
        status: 'unmatched',
        verdict,
        alternatives: [],
      },
      trace: { lineIndex: line.index, verdict, topHybridProductId: null, llmProductId: null, note },
    };
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
