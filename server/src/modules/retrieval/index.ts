/** Public surface of the retrieval module. */
export { HybridRetriever } from './HybridRetriever.js';
export type { IHybridRetriever } from './HybridRetriever.js';
export { DecisionArbiter } from './arbiter.js';
export type { IDecisionArbiter, ArbitrationInput, ArbitrationOutcome } from './arbiter.js';
export { scoreProduct, fuseScores } from './scoring.js';
export type { ScoreWeights, ScoreContext } from './scoring.js';
