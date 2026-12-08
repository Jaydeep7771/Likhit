/** Express application assembly: middleware, routes, error handling. */
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { appConfig } from './config/index.js';
import { AppError } from './core/errors.js';
import { createLogger } from './core/logger.js';
import { createHealthRouter } from './routes/health.js';
import { createProductsRouter } from './routes/products.js';
import { createRecognizeRouter } from './routes/recognize.js';
import type { Container } from './services/container.js';

const log = createLogger('http');

export function createApp(container: Container) {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    cors({
      // A comma-separated list is accepted so a deployed UI and localhost can
      // both be allowed without code changes.
      origin: appConfig.corsOrigin.split(',').map((value) => value.trim()),
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // Lightweight request log. One line in, one line out, with the duration.
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on('finish', () => {
      log.debug(`${req.method} ${req.originalUrl} -> ${res.statusCode}`, { ms: Date.now() - startedAt });
    });
    next();
  });

  const api = express.Router();
  api.use(createHealthRouter(container));
  api.use(createProductsRouter(container));
  api.use(createRecognizeRouter(container));
  app.use('/api', api);

  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.originalUrl}` } });
  });

  // Central error translator: every module throws domain errors, and exactly
  // one place turns them into HTTP.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof multer.MulterError) {
      const code = error.code === 'LIMIT_FILE_SIZE' ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST';
      const appError = new AppError(
        code,
        error.code === 'LIMIT_FILE_SIZE'
          ? `Image exceeds the ${Math.round(appConfig.maxUploadBytes / (1024 * 1024))}MB limit`
          : error.message,
      );
      res.status(appError.status).json(appError.toJSON());
      return;
    }

    const appError = AppError.from(error);
    if (appError.status >= 500) {
      log.error('unhandled error', { code: appError.code, message: appError.message, details: appError.details });
    } else {
      log.warn('request rejected', { code: appError.code, message: appError.message });
    }

    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(appError.status).json(appError.toJSON());
  });

  return app;
}
