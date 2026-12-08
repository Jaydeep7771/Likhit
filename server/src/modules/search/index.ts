/** Public surface of the search module: pure, side-effect-free algorithms. */
export { levenshtein, editSimilarity, jaroWinkler } from './editDistance.js';
export { trigrams, trigramSimilarity, fuzzySimilarity, bestFuzzyMatch } from './fuzzy.js';
export { BM25Index, DEFAULT_BM25_OPTIONS } from './bm25.js';
export type { BM25Document, BM25Options } from './bm25.js';
export {
  cosineSimilarity,
  cosineScore,
  dotProduct,
  magnitude,
  l2Normalize,
  toPgVectorLiteral,
  fromPgVectorLiteral,
} from './vector.js';
