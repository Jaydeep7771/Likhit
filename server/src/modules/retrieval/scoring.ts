/**
 * Score fusion.
 *
 * Each of the five retrievers is normalised to [0,1] *before* weighting, so
 * the weights in config mean what they say. The alternative - blending raw
 * scores - makes BM25 (unbounded) silently dominate everything else.
 *
 * Why a weighted linear combination rather than learning-to-rank: with no
 * labelled click data it is the honest choice, it is inspectable (the debug
 * panel can show exactly which term carried a decision), and the weights are
 * config, not code. When labelled data exists, replace `fuseScores` with a
 * gradient-boosted reranker - the interface does not change.
 */
import type { Candidate, NormalizedLine, Product, RawSignals, RetrieverSource, ScoreBreakdown } from '../../types/domain.js';
import type { IAliasMatcher } from '../alias/index.js';
import { BM25Index, bestFuzzyMatch, cosineScore, editSimilarity, levenshtein } from '../search/index.js';

export interface ScoreWeights {
  alias: number;
  vector: number;
  fuzzy: number;
  editDistance: number;
  bm25: number;
}

export interface ScoreContext {
  line: NormalizedLine;
  aliasMatcher: IAliasMatcher;
  bm25: BM25Index;
  weights: ScoreWeights;
  /** Pre-computed query embedding; empty disables the vector signal. */
  queryEmbedding: readonly number[];
  /** Similarities already returned by the vector index, keyed by product id. */
  vectorHits: Map<string, number>;
}

/**
 * Everything a product is compared against: its canonical name, its brand-
 * qualified name, and all of its aliases. Romanisation is NOT added here
 * because the query is already romanised by the normalizer - comparing
 * romanised-to-romanised twice would double-count the same evidence.
 */
function comparisonTargets(product: Product): string[] {
  const targets = [product.canonicalName, ...product.aliases];
  if (product.brand) targets.push(`${product.brand} ${product.canonicalName}`);
  return targets;
}

export function scoreProduct(product: Product, context: ScoreContext, sources: RetrieverSource[]): Candidate {
  const { line, aliasMatcher, bm25, weights, queryEmbedding, vectorHits } = context;
  const query = line.normalized || line.productText;
  const targets = comparisonTargets(product);
  const explain: string[] = [];

  // --- Signal 1: alias dictionary -----------------------------------------
  const alias = aliasMatcher.scoreProduct(line, product);
  if (alias.score > 0) {
    explain.push(`alias ${alias.matchType} match on "${alias.alias}" (${alias.score.toFixed(2)})`);
  }

  // --- Signal 2: vector similarity ----------------------------------------
  // Prefer the value the index returned; fall back to computing it locally so
  // products surfaced only by alias/lexical retrieval still get a real score
  // instead of a zero that would unfairly penalise them.
  let cosine = vectorHits.get(product.id);
  if (cosine === undefined) {
    cosine =
      queryEmbedding.length > 0 && product.embedding?.length
        ? cosineScore(queryEmbedding, product.embedding)
        : 0;
  }
  if (cosine > 0.5) explain.push(`vector cosine ${cosine.toFixed(3)}`);

  // --- Signal 3: fuzzy (trigram + Jaro-Winkler) ---------------------------
  const fuzzy = bestFuzzyMatch(query, targets);
  if (fuzzy.score > 0.6 && fuzzy.target) {
    explain.push(`fuzzy ${fuzzy.score.toFixed(2)} vs "${fuzzy.target}"`);
  }

  // --- Signal 4: edit distance --------------------------------------------
  let bestEditSimilarity = 0;
  let bestEditDistance = Number.POSITIVE_INFINITY;
  let bestEditTarget: string | null = null;

  for (const target of targets) {
    const normalizedTarget = target.toLowerCase();
    const similarity = editSimilarity(query, normalizedTarget);
    if (similarity > bestEditSimilarity) {
      bestEditSimilarity = similarity;
      bestEditDistance = levenshtein(query, normalizedTarget);
      bestEditTarget = target;
    }
  }
  if (bestEditDistance <= 2 && bestEditTarget) {
    explain.push(`edit distance ${bestEditDistance} from "${bestEditTarget}"`);
  }

  // --- Signal 5: BM25 ------------------------------------------------------
  const bm25Raw = bm25.score(product.id, line.tokens);
  const bm25Score = BM25Index.normalize(bm25Raw);
  if (bm25Raw > 1) explain.push(`bm25 ${bm25Raw.toFixed(2)}`);

  const scores: ScoreBreakdown = {
    alias: alias.score,
    vector: cosine,
    fuzzy: fuzzy.score,
    editDistance: bestEditSimilarity,
    bm25: bm25Score,
    hybrid: 0,
  };
  scores.hybrid = fuseScores(scores, weights);

  const raw: RawSignals = {
    bm25Raw,
    editDistanceRaw: Number.isFinite(bestEditDistance) ? bestEditDistance : -1,
    cosineSimilarity: cosine,
    trigramSimilarity: fuzzy.trigram,
    jaroWinkler: fuzzy.jaro,
  };

  return {
    // The embedding has done its job by this point. Dropping it here keeps it
    // out of the API response, the SSE stream and the reasoning prompt: with a
    // 768-dim vector per candidate, 20 candidates x 20 lines would otherwise
    // add megabytes of noise to every response.
    product: { ...product, embedding: null },
    scores,
    raw,
    matchedAlias: alias.alias ?? fuzzy.target,
    sources,
    rank: 0,
    explain,
  };
}

/**
 * Weighted sum, with one deliberate non-linearity: an exact alias match is
 * promoted toward 1.
 *
 * Without it, "शक्कर" scores ~0.55 (perfect alias, mediocre everything else
 * because the Devanagari string has little lexical overlap with "Sugar") and
 * can lose to a product that is vaguely similar on all five signals. A verbatim
 * match against a curated vernacular alias is the highest-quality evidence
 * this system has; the floor encodes that.
 */
export function fuseScores(scores: ScoreBreakdown, weights: ScoreWeights): number {
  const weighted =
    scores.alias * weights.alias +
    scores.vector * weights.vector +
    scores.fuzzy * weights.fuzzy +
    scores.editDistance * weights.editDistance +
    scores.bm25 * weights.bm25;

  // Exact/normalized alias hits (>=0.95) get a floor of 0.88.
  const aliasFloor = scores.alias >= 0.95 ? 0.88 : scores.alias >= 0.86 ? 0.72 : 0;

  return Number(Math.min(1, Math.max(weighted, aliasFloor)).toFixed(6));
}
