/**
 * Schema migration runner.  `npm run db:migrate`
 *
 * Deliberately simple: one idempotent SQL file, applied in full. The embedding
 * dimension is substituted from the environment so the `vector(n)` column can
 * never drift out of step with the configured embedding model.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appConfig } from '../../../config/index.js';
import { createLogger } from '../../../core/logger.js';
import { closePool, getPool } from '../pool.js';

const log = createLogger('db:migrate');

async function resolveSqlPath(): Promise<string> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, '../../../../sql/001_init.sql'), // src/modules/database/cli -> server/sql
    path.resolve(here, '../../../../../sql/001_init.sql'), // dist layout
    path.resolve(process.cwd(), 'sql/001_init.sql'),
    path.resolve(process.cwd(), 'server/sql/001_init.sql'),
  ];

  for (const candidate of candidates) {
    try {
      await readFile(candidate, 'utf8');
      return candidate;
    } catch {
      /* try the next one */
    }
  }
  throw new Error(`Could not locate 001_init.sql. Looked in:\n${candidates.join('\n')}`);
}

async function main(): Promise<void> {
  if (!appConfig.database.url) {
    log.error('DATABASE_URL is not set. Start Postgres (docker compose up -d) and set DATABASE_URL.');
    process.exitCode = 1;
    return;
  }

  const sqlPath = await resolveSqlPath();
  const template = await readFile(sqlPath, 'utf8');
  const sql = template.replaceAll('{{EMBEDDING_DIMENSIONS}}', String(appConfig.database.embeddingDimensions));

  log.info('applying migration', { file: sqlPath, dimensions: appConfig.database.embeddingDimensions });

  const pool = getPool();
  const client = await pool.connect();
  try {
    // Single transaction: either the whole schema lands or none of it does.
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    log.info('migration applied successfully');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    log.error('migration failed', { error: (error as Error).message });
    process.exitCode = 1;
  } finally {
    client.release();
    await closePool();
  }
}

main().catch((error) => {
  log.error('unexpected migration error', { error: (error as Error).message });
  process.exitCode = 1;
});
