/**
 * Okapi BM25 - signal #5 of the hybrid scorer.
 *
 * Why BM25 alongside vectors: embeddings are great at "wheat flour ~ atta" but
 * weak on rare brand tokens ("Aashirvaad", "Saffola"). BM25's IDF term makes a
 * rare token decisive, which is exactly what you want for brand disambiguation.
 *
 * The index is built once per catalog load and cached; rebuild on catalog
 * change via `BM25Index.build`.
 */

export interface BM25Options {
  /** Term-frequency saturation. 1.2-2.0 is the usual range. */
  k1: number;
  /** Length normalisation. 0 = off, 1 = full. */
  b: number;
}

export const DEFAULT_BM25_OPTIONS: BM25Options = { k1: 1.5, b: 0.75 };

export interface BM25Document {
  id: string;
  tokens: string[];
}

export class BM25Index {
  private readonly options: BM25Options;
  /** term -> document frequency */
  private readonly documentFrequency = new Map<string, number>();
  /** docId -> (term -> term frequency) */
  private readonly termFrequency = new Map<string, Map<string, number>>();
  private readonly docLength = new Map<string, number>();
  private averageDocLength = 0;
  private documentCount = 0;

  private constructor(options: BM25Options) {
    this.options = options;
  }

  static build(documents: readonly BM25Document[], options: BM25Options = DEFAULT_BM25_OPTIONS): BM25Index {
    const index = new BM25Index(options);
    let totalLength = 0;

    for (const doc of documents) {
      const frequencies = new Map<string, number>();
      for (const token of doc.tokens) {
        frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
      }
      index.termFrequency.set(doc.id, frequencies);
      index.docLength.set(doc.id, doc.tokens.length);
      totalLength += doc.tokens.length;

      for (const term of frequencies.keys()) {
        index.documentFrequency.set(term, (index.documentFrequency.get(term) ?? 0) + 1);
      }
    }

    index.documentCount = documents.length;
    index.averageDocLength = documents.length > 0 ? totalLength / documents.length : 0;
    return index;
  }

  get size(): number {
    return this.documentCount;
  }

  /** Raw (unbounded) BM25 score of one document against the query tokens. */
  score(docId: string, queryTokens: readonly string[]): number {
    const frequencies = this.termFrequency.get(docId);
    if (!frequencies) return 0;

    const length = this.docLength.get(docId) ?? 0;
    const { k1, b } = this.options;
    let total = 0;

    for (const term of new Set(queryTokens)) {
      const tf = frequencies.get(term);
      if (!tf) continue;

      const df = this.documentFrequency.get(term) ?? 0;
      // Robertson-Sparck Jones IDF with the +1 guard against negative weights.
      const idf = Math.log(1 + (this.documentCount - df + 0.5) / (df + 0.5));
      const denominator = tf + k1 * (1 - b + (b * length) / (this.averageDocLength || 1));
      total += idf * ((tf * (k1 + 1)) / denominator);
    }

    return total;
  }

  /**
   * Maps an unbounded BM25 score into [0,1] so it can be blended with the
   * other four signals. Saturating (x/(x+k)) rather than min-max dividing by
   * the batch maximum, because min-max would make a single weak match look
   * perfect whenever every candidate is bad.
   */
  static normalize(rawScore: number, saturation = 6): number {
    if (rawScore <= 0) return 0;
    return rawScore / (rawScore + saturation);
  }
}
