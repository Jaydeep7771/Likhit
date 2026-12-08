/** Liveness + capability reporting. The UI uses this to badge degraded modes. */
import { Router } from 'express';
import { appConfig } from '../config/index.js';
import type { Container } from '../services/container.js';

export function createHealthRouter(container: Container): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    const repository = await container.repository.healthCheck();

    res.json({
      status: repository.ok ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      env: appConfig.env,
      providers: {
        gemini: {
          live: appConfig.gemini.live,
          visionModel: appConfig.gemini.visionModel,
          reasoningModel: appConfig.gemini.reasoningModel,
          transport: container.gemini.name,
        },
        embeddings: container.embeddings.stats,
        repository: { name: container.repository.name, vectorIndex: container.repository.vectorIndex, ...repository },
      },
      catalog: container.catalog.stats,
      retrieval: {
        topK: appConfig.retrieval.topK,
        vectorCandidates: appConfig.retrieval.vectorCandidates,
        weights: appConfig.retrieval.weights,
      },
      decision: appConfig.decision,
    });
  });

  return router;
}
