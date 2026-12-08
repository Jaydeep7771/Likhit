/**
 * Stage 3: hybrid candidate retrieval.
 *
 *   alias dictionary ─┐
 *   vector (pgvector) ─┼─► union ─► score all 5 signals ─► rank ─► Top-K
 *   lexical shortlist ─┘
 *
 * Recall is the job of this stage, precision is the job of the next one. So we
 * cast a wide net from three independent retrievers and let the fused score
 * plus the LLM sort it out. The three are chosen to fail in different ways:
 * aliases miss unseen spellings, vectors miss rare brand tokens, lexical
 * matching misses cross-lingual synonyms. Together the blind spots barely
 * overlap.
 */
import { appConfig } from '../../config/index.js';
import { createLogger } from '../../core/logger.js';
import type { Candidate, NormalizedLine, Product, RetrievalResult, RetrieverSource } from '../../types/domain.js';
import type { EmbeddingService } from '../embeddings/index.js';
import type { IProductRepository } from '../database/index.js';
import type { CatalogService } from '../../services/CatalogService.js';
import { scoreProduct, type ScoreWeights } from './scoring.js';

const log = createLogger('retrieval');

/**
 * Above this catalog size we stop brute-force scanning for the lexical signals
 * and rely on the token shortlist alone. At that point you should push fuzzy
 * matching into Postgres (`search_document % $1` with the GIN trigram index,
 * which the migration already creates).
 */
const BRUTE_FORCE_SCAN_LIMIT = 5_000;

export interface IHybridRetriever {
  retrieve(line: NormalizedLine): Promise<RetrievalResult>;
}

export class HybridRetriever implements IHybridRetriever {
  private readonly weights: ScoreWeights;

  constructor(
    private readonly catalog: CatalogService,
    private readonly repository: IProductRepository,
    private readonly embeddings: EmbeddingService,
    weights: ScoreWeights = appConfig.retrieval.weights,
    private readonly topK: number = appConfig.retrieval.topK,
    private readonly vectorCandidates: number = appConfig.retrieval.vectorCandidates,
  ) {
    this.weights = weights;
  }

  async retrieve(line: NormalizedLine): Promise<RetrievalResult> {
    const startedAt = Date.now();

    // Which retriever surfaced which product. A product found by two
    // independent retrievers is meaningfully more likely to be right, and the
    // debug panel shows this.
    const sources = new Map<string, Set<RetrieverSource>>();
    const addSource = (id: string, source: RetrieverSource) => {
      const existing = sources.get(id);
      if (existing) existing.add(source);
      else sources.set(id, new Set([source]));
    };

    // --- Retriever 1: alias dictionary -------------------------------------
    const aliasIds = this.catalog.aliasIndex.candidateIds(line);
    for (const id of aliasIds) addSource(id, 'alias');

    // --- Retriever 2: vector search ----------------------------------------
    const queryText = line.normalized || line.productText;
    let queryEmbedding: number[] = [];
    const vectorHits = new Map<string, number>();

    try {
      if (queryText) {
        queryEmbedding = await this.embeddings.embedOne(queryText, 'RETRIEVAL_QUERY');
        const hits = await this.repository.searchByVector(queryEmbedding, this.vectorCandidates);
        for (const hit of hits) {
          vectorHits.set(hit.product.id, hit.similarity);
          addSource(hit.product.id, 'vector');
        }
      }
    } catch (error) {
      // Vector search is one of five signals. Losing it degrades ranking; it
      // must not fail the request.
      log.error('vector retrieval failed; continuing with 4 signals', {
        lineIndex: line.index,
        error: (error as Error).message,
      });
    }

    // --- Retriever 3: lexical shortlist ------------------------------------
    const tokenShortlist = this.catalog.shortlistByTokens(line.tokens);
    for (const id of tokenShortlist) addSource(id, 'lexical');

    let lexicalScanned = tokenShortlist.length;
    if (this.catalog.size <= BRUTE_FORCE_SCAN_LIMIT) {
      // Small catalog: scan everything so a query with no exact token overlap
      // ("Suger" shares no token with "Sugar" after tokenisation) can still be
      // reached by fuzzy matching.
      for (const product of this.catalog.all) addSource(product.id, 'lexical');
      lexicalScanned = this.catalog.size;
    }

    // --- Union + score ------------------------------------------------------
    const products = this.resolveProducts([...sources.keys()]);

    const context = {
      line,
      aliasMatcher: this.catalog.aliasIndex,
      bm25: this.catalog.bm25,
      weights: this.weights,
      queryEmbedding,
      vectorHits,
    };

    const candidates: Candidate[] = products.map((product) =>
      scoreProduct(product, context, [...(sources.get(product.id) ?? new Set<RetrieverSource>())]),
    );

    // Rank by fused score; break ties with the alias signal, which is the most
    // trustworthy single piece of evidence we have.
    candidates.sort((a, b) => b.scores.hybrid - a.scores.hybrid || b.scores.alias - a.scores.alias);

    const top = candidates.slice(0, this.topK).map((candidate, index) => ({ ...candidate, rank: index + 1 }));

    return {
      candidates: top,
      stats: {
        aliasHits: aliasIds.length,
        vectorHits: vectorHits.size,
        lexicalScanned,
        unionSize: products.length,
        returned: top.length,
      },
      latencyMs: Date.now() - startedAt,
      usedEmbeddingFallback: this.embeddings.isFallback,
    };
  }

  /** Catalog lookup is in-memory; ids absent from it are silently skipped. */
  private resolveProducts(ids: readonly string[]): Product[] {
    const products: Product[] = [];
    for (const id of ids) {
      const product = this.catalog.find(id);
      if (product) products.push(product);
    }
    return products;
  }
}
