/**
 * Lazily-created Postgres connection pool.
 *
 * Lazy because the app is designed to boot with no database at all; we must
 * not open sockets for a backend nobody asked for.
 */
import pg from 'pg';
import { appConfig } from '../../config/index.js';
import { createLogger } from '../../core/logger.js';

const log = createLogger('db:pool');
let pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (!appConfig.database.url) {
    throw new Error('DATABASE_URL is not configured');
  }

  if (!pool) {
    pool = new pg.Pool({
      connectionString: appConfig.database.url,
      // Verify the certificate by default. Neon, Supabase and RDS all present
      // publicly trusted certs, so disabling verification buys nothing and
      // costs you MITM protection; set DATABASE_SSL_REJECT_UNAUTHORIZED=false
      // only for a self-signed certificate in local development.
      ssl: appConfig.database.ssl
        ? { rejectUnauthorized: appConfig.database.sslRejectUnauthorized }
        : undefined,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
    });

    // An idle-client error must never take the process down.
    pool.on('error', (error) => log.error('idle client error', { error: error.message }));
    log.info('postgres pool created');
  }

  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    log.info('postgres pool closed');
  }
}
