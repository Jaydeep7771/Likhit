/**
 * Likhit - core domain contracts (client copy).
 *
 * This file is a verbatim copy of `server/src/types/domain.ts`. It has no
 * imports by design, so the API contract can be shared between the two
 * workspaces without a build step or a published package. If you change the
 * server copy, copy it across - the shapes must not drift.
 *
 *
 * Every module in `src/modules/*` is typed against the shapes declared here and
 * nothing else. That is what makes components independently replaceable: swap
 * `GeminiVisionService` for an AWS Textract adapter, or `PgProductRepository`
 * for Elasticsearch, and the pipeline is unaffected as long as the new
 * implementation satisfies the same interface.
 *
 * Extensibility note: nothing below mentions groceries. `Product` is a generic
 * "catalog entity with multilingual aliases + an embedding", which is exactly
 * the shape of a pharmacy SKU, a warehouse part number, a prescription drug or
 * an invoice line item. New verticals are a new seed + a new alias dictionary.
 */

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

/** A single entity in the product knowledge base. */
export interface Product {
  id: string;
  /** The one true display name used in output. */
  canonicalName: string;
  brand: string | null;
  category: string;
  /** Every spelling, misspelling, script and vernacular form we know of. */
  aliases: string[];
  /** ISO-ish language tags covered by `aliases` (e.g. ['en','hi','pa']). */
  languages: string[];
  /** Typical unit, used to sanity-check parsed quantities (e.g. 'kg', 'L'). */
  unitHint: string | null;
  /** Dense semantic vector; null until the embedding backfill has run. */
  embedding: number[] | null;
}

/** A product plus its freshly computed vector distance from the query. */
export interface VectorSearchHit {
  product: Product;
  /** Cosine similarity in [0,1]; 1 == identical direction. */
  similarity: number;
}

// ---------------------------------------------------------------------------
// Stage 1 - Vision (OCR only, deliberately no product identification)
// ---------------------------------------------------------------------------

export interface ExtractedLine {
  /** Reading order, 0-based. Preserved end-to-end so the UI can show the list. */
  index: number;
  /** Verbatim handwritten text, original script. */
  text: string;
  /** Language/script Gemini believes the line is written in. */
  language: string;
  /** Model's own legibility confidence in [0,1]. */
  confidence: number;
  /** Characters or words the model could not read with certainty. */
  ambiguities: string[];
}

export interface VisionExtraction {
  lines: ExtractedLine[];
  detectedLanguages: string[];
  overallConfidence: number;
  /** Free-form observations (smudges, torn paper, overlapping ink...). */
  notes: string[];
  /** Unparsed model response, surfaced verbatim in the debug panel. */
  rawResponse: string;
  model: string;
  latencyMs: number;
  /** True when the mock provider answered because no API key was configured. */
  usedFallback: boolean;
}

// ---------------------------------------------------------------------------
// Stage 2 - Normalization
// ---------------------------------------------------------------------------

export interface QuantitySpec {
  quantity: number | null;
  /** Canonical unit symbol: kg, g, L, ml, pc, pkt, dozen. */
  unit: string | null;
  /** The substring that produced the quantity, for auditability. */
  rawToken: string | null;
}

/** A direct hit in the alias dictionary built from the catalog. */
export interface AliasHit {
  alias: string;
  productId: string;
  canonicalName: string;
  /** Script the matching alias was written in. */
  script: string;
  matchType: 'exact' | 'normalized' | 'transliterated' | 'token';
  /** Strength of this particular alias match in [0,1]. */
  weight: number;
}

export interface NormalizedLine {
  index: number;
  /** Untouched input from the vision stage. */
  original: string;
  language: string;
  /** Input with quantity/unit tokens removed - the part naming the product. */
  productText: string;
  /** Indic scripts mapped to Latin (शक्कर -> shakkar). */
  transliterated: string;
  /** Lowercased, de-accented, punctuation-stripped search key. */
  normalized: string;
  tokens: string[];
  quantity: QuantitySpec;
  aliasHits: AliasHit[];
  /** Human-readable trace of every rule that fired, for the debug panel. */
  appliedRules: string[];
}

// ---------------------------------------------------------------------------
// Stage 3 - Hybrid retrieval
// ---------------------------------------------------------------------------

/** The five retrieval signals, each normalised to [0,1] before weighting. */
export interface ScoreBreakdown {
  alias: number;
  vector: number;
  fuzzy: number;
  editDistance: number;
  bm25: number;
  /** Weighted sum of the five signals above, in [0,1]. */
  hybrid: number;
}

/** Pre-normalisation values, kept purely so the debug panel can show them. */
export interface RawSignals {
  /** Unsaturated Okapi BM25 score. */
  bm25Raw: number;
  /** Raw Levenshtein distance in characters against the best alias. */
  editDistanceRaw: number;
  /** Cosine similarity straight out of the vector index. */
  cosineSimilarity: number;
  /** Dice coefficient over character trigrams. */
  trigramSimilarity: number;
  /** Jaro-Winkler similarity. */
  jaroWinkler: number;
}

export interface Candidate {
  product: Product;
  scores: ScoreBreakdown;
  raw: RawSignals;
  /** The alias that scored best for this product, if any. */
  matchedAlias: string | null;
  /** Which retrievers surfaced this product at all. */
  sources: RetrieverSource[];
  /** 1-based position after hybrid ranking. */
  rank: number;
  /** Short explanations shown in the candidate table. */
  explain: string[];
}

export type RetrieverSource = 'alias' | 'vector' | 'lexical';

export interface RetrievalResult {
  candidates: Candidate[];
  /** How many products each retriever contributed before the union. */
  stats: {
    aliasHits: number;
    vectorHits: number;
    lexicalScanned: number;
    unionSize: number;
    returned: number;
  };
  latencyMs: number;
  /** True when embeddings came from the deterministic offline provider. */
  usedEmbeddingFallback: boolean;
}

// ---------------------------------------------------------------------------
// Stage 4 - LLM reasoning (constrained to the candidate set)
// ---------------------------------------------------------------------------

export interface ReasoningAlternative {
  productId: string;
  product: string;
  confidence: number;
}

export interface ReasoningDecision {
  lineIndex: number;
  /** null means "none of the candidates is right". */
  productId: string | null;
  product: string | null;
  quantity: number | null;
  unit: string | null;
  confidence: number;
  reason: string;
  alternatives: ReasoningAlternative[];
  /**
   * Set when the model named a product that was NOT in this line's candidate
   * set. The id is rejected (never used as an answer) but recorded here so the
   * debug panel can show that a hallucination was caught.
   */
  rejectedProductId: string | null;
}

export interface ReasoningOutput {
  decisions: ReasoningDecision[];
  rawResponse: string;
  model: string;
  latencyMs: number;
  usedFallback: boolean;
}

// ---------------------------------------------------------------------------
// Stage 5 - Arbitration & final output
// ---------------------------------------------------------------------------

export type ItemStatus = 'resolved' | 'ambiguous' | 'unmatched';

/**
 * Why the final answer is what it is. This is the record of "never trust
 * Gemini alone": whenever the LLM wandered outside the candidate set or
 * disagreed with a dominant retrieval match, we say so explicitly.
 */
export type ArbitrationVerdict =
  | 'llm_agreed_with_retrieval'
  | 'llm_reranked_within_candidates'
  | 'llm_overridden_hallucination'
  | 'llm_overridden_low_support'
  | 'retrieval_only'
  | 'no_match';

export interface RecognizedItem {
  lineIndex: number;
  /** Verbatim handwriting. */
  input: string;
  language: string;
  /** Final canonical product name, or null when unmatched. */
  product: string | null;
  productId: string | null;
  brand: string | null;
  category: string | null;
  quantity: number | null;
  unit: string | null;
  /** Blend of retrieval support and LLM confidence, in [0,1]. */
  confidence: number;
  reason: string;
  status: ItemStatus;
  verdict: ArbitrationVerdict;
  alternatives: ReasoningAlternative[];
}

// ---------------------------------------------------------------------------
// Pipeline instrumentation
// ---------------------------------------------------------------------------

export type PipelineStageId =
  | 'upload'
  | 'vision'
  | 'normalization'
  | 'retrieval'
  | 'reasoning'
  | 'finalize';

export type StageStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';

export interface StageReport {
  id: PipelineStageId;
  label: string;
  status: StageStatus;
  startedAt: number;
  finishedAt: number | null;
  latencyMs: number | null;
  /** One-line summary shown under the stage in the UI. */
  detail: string;
  error: string | null;
}

/** Everything the developer debug panel renders, per request. */
export interface DebugTrace {
  vision: VisionExtraction;
  normalizedLines: NormalizedLine[];
  /** Keyed by line index -> that line's full retrieval result. */
  retrieval: Record<number, RetrievalResult>;
  reasoning: ReasoningOutput;
  arbitration: {
    lineIndex: number;
    verdict: ArbitrationVerdict;
    topHybridProductId: string | null;
    llmProductId: string | null;
    note: string;
  }[];
  providers: {
    vision: string;
    reasoning: string;
    embeddings: string;
    repository: string;
    vectorIndex: string;
  };
  weights: Record<string, number>;
}

export interface RecognitionResult {
  requestId: string;
  createdAt: string;
  imageMeta: {
    filename: string;
    mimeType: string;
    bytes: number;
  };
  items: RecognizedItem[];
  stages: StageReport[];
  totalLatencyMs: number;
  debug: DebugTrace;
}

// ---------------------------------------------------------------------------
// Streaming protocol (SSE) - keeps the animated UI honest about real progress
// ---------------------------------------------------------------------------

export type PipelineEvent =
  | { type: 'stage'; stage: StageReport }
  | { type: 'vision'; extraction: VisionExtraction }
  | { type: 'normalized'; lines: NormalizedLine[] }
  | { type: 'retrieval'; lineIndex: number; result: RetrievalResult }
  | { type: 'item'; item: RecognizedItem }
  | { type: 'done'; result: RecognitionResult }
  | { type: 'error'; message: string; code: string };
