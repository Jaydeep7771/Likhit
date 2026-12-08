/**
 * Catalog browsing endpoints.
 *
 * `/products/search` deliberately exposes the retrieval pipeline against a
 * typed string rather than an image: it is the fastest way to tune weights or
 * add an alias and see the effect without re-uploading a photo.
 */
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../core/errors.js';
import { LineNormalizer } from '../modules/alias/index.js';
import type { Container } from '../services/container.js';

const SearchQuery = z.object({
  q: z.string().min(1, 'q is required').max(200),
  language: z.string().max(40).optional(),
});

export function createProductsRouter(container: Container): Router {
  const router = Router();
  const normalizer = new LineNormalizer();

  router.get('/products', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : null;
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));

    const products = container.catalog.all
      .filter((product) => !category || product.category === category)
      .slice(0, limit)
      .map((product) => ({
        id: product.id,
        canonicalName: product.canonicalName,
        brand: product.brand,
        category: product.category,
        languages: product.languages,
        unitHint: product.unitHint,
        aliasCount: product.aliases.length,
        aliases: product.aliases,
        hasEmbedding: Boolean(product.embedding?.length),
      }));

    res.json({ total: container.catalog.size, returned: products.length, products });
  });

  router.get('/products/categories', (_req, res) => {
    const counts = new Map<string, number>();
    for (const product of container.catalog.all) {
      counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
    }
    res.json({
      categories: [...counts.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
    });
  });

  /** Runs the real retrieval stage against a typed query. */
  router.get('/products/search', async (req, res, next) => {
    try {
      const parsed = SearchQuery.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError('BAD_REQUEST', parsed.error.issues[0]?.message ?? 'Invalid query');
      }

      const normalized = normalizer.normalize(
        {
          index: 0,
          text: parsed.data.q,
          language: parsed.data.language ?? 'Unknown',
          confidence: 1,
          ambiguities: [],
        },
        (partial) => container.catalog.aliasIndex.match(partial),
      );

      const result = await container.retriever.retrieve(normalized);

      res.json({
        query: parsed.data.q,
        normalized,
        stats: result.stats,
        latencyMs: result.latencyMs,
        candidates: result.candidates.map((candidate) => ({
          rank: candidate.rank,
          id: candidate.product.id,
          canonicalName: candidate.product.canonicalName,
          brand: candidate.product.brand,
          category: candidate.product.category,
          matchedAlias: candidate.matchedAlias,
          sources: candidate.sources,
          scores: candidate.scores,
          raw: candidate.raw,
          explain: candidate.explain,
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/products/:id', async (req, res, next) => {
    try {
      const product = container.catalog.find(req.params.id);
      if (!product) throw new AppError('BAD_REQUEST', `Unknown product id: ${req.params.id}`);
      res.json({ ...product, embedding: undefined, hasEmbedding: Boolean(product.embedding?.length) });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
