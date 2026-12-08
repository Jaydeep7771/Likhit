/**
 * Single source of truth for runtime configuration.
 *
 * Config is validated once at boot with zod and then frozen, so a typo in an
 * env var fails fast and loudly instead of surfacing as a mysterious NaN
 * weight three stages into the pipeline.
 */
import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

// Load server/.env first, then fall back to the repo root .env.
loadDotenv({ path: path.resolve(process.cwd(), '.env') });
loadDotenv({ path: path.resolve(process.cwd(), '..', '.env') });

const booleanish = (defaultValue: boolean) =>
  z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined || value.trim() === '') return defaultValue;
      return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
    });

const numeric = (defaultValue: number) =>
  z
    .string()
    .optional()
    .transform((value) => (value === undefined || value.trim() === '' ? defaultValue : Number(value)))
    .pipe(z.number().finite());

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: numeric(5174),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MAX_UPLOAD_MB: numeric(12),

  // Gemini. An absent/placeholder key is legal - we fall back to mocks.
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_API_BASE_URL: z.string().url().default('https://generativelanguage.googleapis.com/v1beta'),
  GEMINI_VISION_MODEL: z.string().default('gemini-3.5-flash'),
  GEMINI_REASONING_MODEL: z.string().default('gemini-3.5-flash'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
  GEMINI_TIMEOUT_MS: numeric(45_000),
  GEMINI_MAX_RETRIES: numeric(2),

  // Storage
  DATABASE_URL: z.string().optional(),
  DATABASE_SSL: booleanish(false),
  /** Verify the server certificate. Only turn this off for a self-signed dev cert. */
  DATABASE_SSL_REJECT_UNAUTHORIZED: booleanish(true),
  PGVECTOR_ENABLED: booleanish(true),
  EMBEDDING_DIMENSIONS: numeric(768),

  // Retrieval
  RETRIEVAL_TOP_K: numeric(20),
  RETRIEVAL_VECTOR_CANDIDATES: numeric(60),
  WEIGHT_ALIAS: numeric(0.34),
  WEIGHT_VECTOR: numeric(0.26),
  WEIGHT_FUZZY: numeric(0.16),
  WEIGHT_EDIT_DISTANCE: numeric(0.12),
  WEIGHT_BM25: numeric(0.12),

  // Decision policy
  MIN_ACCEPT_CONFIDENCE: numeric(0.55),
  AMBIGUITY_MARGIN: numeric(0.06),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

const env = parsed.data;

/** A key is "usable" only if present and not the documented placeholder. */
const geminiApiKey =
  env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 8 && !/^x+$/i.test(env.GEMINI_API_KEY.trim())
    ? env.GEMINI_API_KEY.trim()
    : null;

/** Weights are normalised so they always sum to 1 regardless of what was set. */
const rawWeights = {
  alias: env.WEIGHT_ALIAS,
  vector: env.WEIGHT_VECTOR,
  fuzzy: env.WEIGHT_FUZZY,
  editDistance: env.WEIGHT_EDIT_DISTANCE,
  bm25: env.WEIGHT_BM25,
};
const weightSum = Object.values(rawWeights).reduce((a, b) => a + b, 0) || 1;
const weights = Object.fromEntries(
  Object.entries(rawWeights).map(([k, v]) => [k, Number((v / weightSum).toFixed(4))]),
) as typeof rawWeights;

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  port: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error' | 'silent';
  corsOrigin: string;
  maxUploadBytes: number;
  gemini: {
    apiKey: string | null;
    baseUrl: string;
    visionModel: string;
    reasoningModel: string;
    embeddingModel: string;
    timeoutMs: number;
    maxRetries: number;
    /** False -> MockGeminiClient is used for vision + reasoning + embeddings. */
    live: boolean;
  };
  database: {
    url: string | null;
    ssl: boolean;
    sslRejectUnauthorized: boolean;
    pgvectorEnabled: boolean;
    embeddingDimensions: number;
    /** False -> InMemoryProductRepository is used. */
    live: boolean;
  };
  retrieval: {
    topK: number;
    vectorCandidates: number;
    weights: typeof weights;
  };
  decision: {
    minAcceptConfidence: number;
    ambiguityMargin: number;
  };
}

export const appConfig: AppConfig = Object.freeze({
  env: env.NODE_ENV,
  port: env.PORT,
  logLevel: env.LOG_LEVEL,
  corsOrigin: env.CORS_ORIGIN,
  maxUploadBytes: Math.round(env.MAX_UPLOAD_MB * 1024 * 1024),
  gemini: {
    apiKey: geminiApiKey,
    baseUrl: env.GEMINI_API_BASE_URL.replace(/\/$/, ''),
    visionModel: env.GEMINI_VISION_MODEL,
    reasoningModel: env.GEMINI_REASONING_MODEL,
    embeddingModel: env.GEMINI_EMBEDDING_MODEL,
    timeoutMs: env.GEMINI_TIMEOUT_MS,
    maxRetries: Math.max(0, Math.floor(env.GEMINI_MAX_RETRIES)),
    live: geminiApiKey !== null,
  },
  database: {
    url: env.DATABASE_URL?.trim() || null,
    // Managed Postgres (Neon, Supabase, RDS) requires TLS. A `sslmode=require`
    // in the URL also turns it on; this flag is the explicit override.
    ssl: env.DATABASE_SSL || /sslmode=(require|verify-ca|verify-full)/.test(env.DATABASE_URL ?? ''),
    sslRejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED,
    pgvectorEnabled: env.PGVECTOR_ENABLED,
    embeddingDimensions: Math.round(env.EMBEDDING_DIMENSIONS),
    live: Boolean(env.DATABASE_URL?.trim()),
  },
  retrieval: {
    topK: Math.round(env.RETRIEVAL_TOP_K),
    vectorCandidates: Math.round(env.RETRIEVAL_VECTOR_CANDIDATES),
    weights,
  },
  decision: {
    minAcceptConfidence: env.MIN_ACCEPT_CONFIDENCE,
    ambiguityMargin: env.AMBIGUITY_MARGIN,
  },
});

export type { AppConfig as Config };
