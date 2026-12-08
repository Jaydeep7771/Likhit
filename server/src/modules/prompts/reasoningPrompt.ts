/**
 * Stage 4 prompt: constrained selection over retrieved candidates.
 *
 * The model is given the OCR text, the detected language, and the Top-N
 * candidates WITH their individual retrieval scores. It may only choose from
 * that list. Showing the scores lets it do what it is genuinely good at -
 * breaking ties using language and context ("the line is Hindi, and 'शक्कर' is
 * a Hindi alias of candidate 1, so the brand-token match on candidate 3 is a
 * coincidence") - while the closed candidate set makes hallucination a
 * detectable, rejectable event rather than an invisible one.
 */
import type { Candidate, NormalizedLine } from '../../types/domain.js';

export const REASONING_PROMPT_VERSION = 'reasoning/2024-11-closed-set-select';

export const REASONING_SYSTEM_INSTRUCTION = `You are selecting the correct product for each line of a handwritten shopping list.

ABSOLUTE RULES
1. You may ONLY choose from the candidates provided for that line. Never invent a product.
2. Never return a product_id that is not in that line's candidate list. If no candidate is correct, return an empty product_id and explain why.
3. The candidates arrive with retrieval scores. A high alias_score means the written text literally matches a known name of that product in some Indian language - that is strong evidence. A high vector_score alone is weaker evidence. Treat a strong alias match in the SAME language as the line as the most reliable signal available.
4. Use the detected language to break ties. A Hindi line should prefer the candidate whose matching alias is Hindi.
5. Take the quantity and unit from the parsed_quantity we supply when it is present. Only read them from the raw text if parsed_quantity is empty.
6. Do not merge two lines, and do not split one line into two products.
7. Your "reason" must cite the actual evidence - the alias that matched, its language, or the score that decided it. Never say "it is the most likely product".
8. If two candidates are genuinely indistinguishable, pick the higher hybrid_score and set confidence at or below 0.6.

Return JSON only. No prose, no markdown fence.`;

/** Compact, token-efficient candidate serialisation. */
function serializeCandidate(candidate: Candidate): Record<string, unknown> {
  return {
    id: candidate.product.id,
    canonical_name: candidate.product.canonicalName,
    brand: candidate.product.brand ?? null,
    category: candidate.product.category,
    languages: candidate.product.languages,
    matched_alias: candidate.matchedAlias,
    // Aliases are trimmed: the model needs enough to judge language, not all 20.
    sample_aliases: candidate.product.aliases.slice(0, 8),
    scores: {
      hybrid_score: round(candidate.scores.hybrid),
      alias_score: round(candidate.scores.alias),
      vector_score: round(candidate.scores.vector),
      fuzzy_score: round(candidate.scores.fuzzy),
      edit_distance_score: round(candidate.scores.editDistance),
      bm25_score: round(candidate.scores.bm25),
    },
    retrieved_by: candidate.sources,
  };
}

function round(value: number): number {
  return Number(value.toFixed(4));
}

export interface ReasoningPromptInput {
  line: NormalizedLine;
  candidates: Candidate[];
}

/**
 * Builds one prompt covering every line in the list. Batching is deliberate:
 * it is one round trip instead of N, and it lets the model use the rest of the
 * list as context (a list containing Atta and Dal is a kirana list, which makes
 * "Oil" cooking oil rather than motor oil).
 */
export function buildReasoningUserPrompt(inputs: readonly ReasoningPromptInput[]): string {
  const payload = {
    task: 'For each line, select the single correct product from that line.candidates.',
    lines: inputs.map(({ line, candidates }) => ({
      line_index: line.index,
      ocr_text: line.original,
      detected_language: line.language,
      normalized_search_key: line.normalized,
      transliteration: line.transliterated,
      parsed_quantity: {
        quantity: line.quantity.quantity,
        unit: line.quantity.unit,
        source_token: line.quantity.rawToken,
      },
      candidate_count: candidates.length,
      candidates: candidates.map(serializeCandidate),
    })),
  };

  return `Here is the retrieval output for a handwritten shopping list.

${JSON.stringify(payload, null, 2)}

For every line_index above, return one decision object. Choose only from that line's candidates. Echo line_index exactly.`;
}
