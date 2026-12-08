/** Process entry point: build the container, start HTTP, shut down cleanly. */
import { appConfig } from './config/index.js';
import { createLogger } from './core/logger.js';
import { createApp } from './app.js';
import { createContainer } from './services/container.js';

const log = createLogger('bootstrap');

async function main(): Promise<void> {
  const container = await createContainer();
  const app = createApp(container);

  const server = app.listen(appConfig.port, () => {
    log.info(`Likhit API listening on http://localhost:${appConfig.port}`, {
      env: appConfig.env,
      gemini: appConfig.gemini.live ? 'live' : 'offline-mock',
      repository: container.repository.name,
      products: container.catalog.size,
    });
  });

  // Drain in-flight requests before releasing the pool, so a deploy does not
  // return 500s to anyone mid-upload.
  const shutdown = async (signal: string) => {
    log.info(`received ${signal}, shutting down`);
    server.close(async () => {
      await container.shutdown();
      process.exit(0);
    });
    // Hard stop if a connection refuses to close.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => log.error('unhandled rejection', { reason: String(reason) }));
}

main().catch((error) => {
  log.error('fatal startup error', { error: (error as Error).message, stack: (error as Error).stack });
  process.exit(1);
});
