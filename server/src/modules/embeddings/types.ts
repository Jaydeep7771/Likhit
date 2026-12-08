/**
 * Embedding provider contract.
 *
 * Any implementation that satisfies this can back the vector signal: Gemini,
 * OpenAI, a self-hosted BGE/E5 model, or the deterministic offline provider.
 * The pipeline only ever sees this interface.
 */
export interface IEmbeddingProvider {
  /** Stable identifier shown in the debug panel. */
  readonly name: string;
  /** Vector width. Must match the `vector(n)` column in Postgres. */
  readonly dimensions: number;
  /** True when this provider is not calling a real model. */
  readonly isFallback: boolean;
  /** Batch embed. Implementations must preserve input order. */
  embed(texts: readonly string[], taskType?: EmbeddingTaskType): Promise<number[][]>;
}

/**
 * Gemini supports asymmetric embeddings: a query and a document are embedded
 * differently for better retrieval. We thread it through the interface so
 * providers that support it can use it and others can ignore it.
 */
export type EmbeddingTaskType = 'RETRIEVAL_QUERY' | 'RETRIEVAL_DOCUMENT' | 'SEMANTIC_SIMILARITY';
