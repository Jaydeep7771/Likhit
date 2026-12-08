/**
 * PostgreSQL + pgvector repository.
 *
 * Design notes:
 *  - Vector search runs in the database using the `<=>` cosine-distance
 *    operator, so the HNSW index does the work and we never ship the catalog
 *    over the wire to rank it.
 *  - `1 - (embedding <=> $1)` converts distance to similarity in SQL, keeping
 *    the number the application sees identical in meaning to the in-memory
 *    backend's cosine score.
 *  - Writes go through a transaction + `unnest` bulk insert; seeding 100
 *    products is one statement, not 100.
 */
import type pg from 'pg';
import { appConfig } from '../../config/index.js';
import { AppError } from '../../core/errors.js';
import { createLogger } from '../../core/logger.js';
import { fromPgVectorLiteral, toPgVectorLiteral } from '../search/vector.js';
import { getPool, closePool } from './pool.js';
import type { Product, VectorSearchHit } from '../../types/domain.js';
import type { IProductRepository } from './types.js';

const log = createLogger('db:postgres');

/** Row shape returned by every SELECT below. */
interface ProductRow {
  id: string;
  canonical_name: string;
  brand: string | null;
  category: string;
  aliases: string[] | null;
  language: string[] | null;
  unit_hint: string | null;
  embedding: string | null;
  similarity?: string | number | null;
}

function mapRow(row: ProductRow): Product {
  return {
    id: row.id,
    canonicalName: row.canonical_name,
    brand: row.brand,
    category: row.category,
    aliases: row.aliases ?? [],
    languages: row.language ?? [],
    unitHint: row.unit_hint,
    embedding: fromPgVectorLiteral(row.embedding),
  };
}

const SELECT_COLUMNS = 'id, canonical_name, brand, category, aliases, language, unit_hint, embedding::text AS embedding';

export class PgProductRepository implements IProductRepository {
  readonly name = 'postgres';
  readonly vectorIndex: string;

  private readonly pool: pg.Pool;

  constructor() {
    this.pool = getPool();
    this.vectorIndex = appConfig.database.pgvectorEnabled
      ? `pgvector HNSW (cosine, dim=${appConfig.database.embeddingDimensions})`
      : 'disabled';
  }

  async listAll(): Promise<Product[]> {
    const result = await this.query<ProductRow>(`SELECT ${SELECT_COLUMNS} FROM products ORDER BY canonical_name`);
    return result.rows.map(mapRow);
  }

  async findById(id: string): Promise<Product | null> {
    const result = await this.query<ProductRow>(`SELECT ${SELECT_COLUMNS} FROM products WHERE id = $1`, [id]);
    const row = result.rows[0];
    return row ? mapRow(row) : null;
  }

  async findByIds(ids: readonly string[]): Promise<Product[]> {
    if (ids.length === 0) return [];
    const result = await this.query<ProductRow>(`SELECT ${SELECT_COLUMNS} FROM products WHERE id = ANY($1::text[])`, [
      [...ids],
    ]);
    return result.rows.map(mapRow);
  }

  async searchByVector(embedding: readonly number[], limit: number): Promise<VectorSearchHit[]> {
    if (!appConfig.database.pgvectorEnabled || embedding.length === 0) return [];

    // `<=>` is cosine distance in [0,2]; 1 - d gives similarity in [-1,1].
    const result = await this.query<ProductRow>(
      `SELECT ${SELECT_COLUMNS}, 1 - (embedding <=> $1::vector) AS similarity
         FROM products
        WHERE embedding IS NOT NULL
        ORDER BY embedding <=> $1::vector
        LIMIT $2`,
      [toPgVectorLiteral(embedding), limit],
    );

    return result.rows.map((row) => ({
      product: mapRow(row),
      similarity: Math.max(0, Math.min(1, Number(row.similarity ?? 0))),
    }));
  }

  async replaceAll(products: readonly Product[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('TRUNCATE products');

      if (products.length > 0) {
        // Bulk insert in a single statement. JSONB rather than unnest() because
        // unnest cannot carry array-typed columns (aliases, language) - it
        // flattens them. jsonb_to_recordset keeps each row's arrays intact.
        await client.query(
          `INSERT INTO products (id, canonical_name, brand, category, aliases, language, unit_hint, embedding)
           SELECT x.id,
                  x.canonical_name,
                  x.brand,
                  x.category,
                  (SELECT COALESCE(array_agg(a), '{}') FROM jsonb_array_elements_text(x.aliases)  AS a),
                  (SELECT COALESCE(array_agg(l), '{}') FROM jsonb_array_elements_text(x.language) AS l),
                  x.unit_hint,
                  CASE WHEN x.embedding IS NULL THEN NULL ELSE x.embedding::vector END
             FROM jsonb_to_recordset($1::jsonb) AS x(
                    id text, canonical_name text, brand text, category text,
                    aliases jsonb, language jsonb, unit_hint text, embedding text
                  )`,
          [
            JSON.stringify(
              products.map((product) => ({
                id: product.id,
                canonical_name: product.canonicalName,
                brand: product.brand,
                category: product.category,
                aliases: product.aliases,
                language: product.languages,
                unit_hint: product.unitHint,
                embedding: product.embedding ? toPgVectorLiteral(product.embedding) : null,
              })),
            ),
          ],
        );
      }

      await client.query('COMMIT');
      log.info('catalog replaced', { count: products.length });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw new AppError('REPOSITORY_FAILED', `Failed to replace catalog: ${(error as Error).message}`);
    } finally {
      client.release();
    }
  }

  async updateEmbeddings(updates: readonly { id: string; embedding: number[] }[]): Promise<void> {
    if (updates.length === 0) return;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE products AS p
            SET embedding = v.embedding::vector
           FROM (SELECT * FROM unnest($1::text[], $2::text[]) AS t(id, embedding)) AS v
          WHERE p.id = v.id`,
        [updates.map((u) => u.id), updates.map((u) => toPgVectorLiteral(u.embedding))],
      );
      await client.query('COMMIT');
      log.info('embeddings updated', { count: updates.length });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw new AppError('REPOSITORY_FAILED', `Failed to update embeddings: ${(error as Error).message}`);
    } finally {
      client.release();
    }
  }

  async healthCheck(): Promise<{ ok: boolean; detail: string }> {
    try {
      const result = await this.query<{ total: string; embedded: string }>(
        `SELECT count(*)::text AS total,
                count(embedding)::text AS embedded
           FROM products`,
      );
      const row = result.rows[0];
      return {
        ok: true,
        detail: `postgres reachable, ${row?.total ?? 0} products, ${row?.embedded ?? 0} embedded`,
      };
    } catch (error) {
      return { ok: false, detail: `postgres unreachable: ${(error as Error).message}` };
    }
  }

  async close(): Promise<void> {
    await closePool();
  }

  private async query<T extends pg.QueryResultRow>(sql: string, params: unknown[] = []) {
    try {
      return await this.pool.query<T>(sql, params);
    } catch (error) {
      log.error('query failed', { error: (error as Error).message, sql: sql.slice(0, 160) });
      throw new AppError('REPOSITORY_FAILED', (error as Error).message);
    }
  }
}
