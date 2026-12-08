-- ---------------------------------------------------------------------------
-- Likhit - product knowledge base schema.
--
-- Run with:  npm run db:migrate
--
-- `{{EMBEDDING_DIMENSIONS}}` is substituted at runtime from the environment so
-- the vector column width always matches whichever embedding model is active.
-- ---------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS vector;   -- pgvector: dense vector search
CREATE EXTENSION IF NOT EXISTS pg_trgm;  -- trigram index for fuzzy matching
CREATE EXTENSION IF NOT EXISTS unaccent; -- diacritic folding

CREATE TABLE IF NOT EXISTS products (
  id              TEXT PRIMARY KEY,
  canonical_name  TEXT        NOT NULL,
  brand           TEXT,
  category        TEXT        NOT NULL,
  -- Every known spelling, script and vernacular form.
  aliases         TEXT[]      NOT NULL DEFAULT '{}',
  -- Language tags covered by `aliases`, e.g. {en,hi,pa}.
  language        TEXT[]      NOT NULL DEFAULT '{}',
  unit_hint       TEXT,
  embedding       VECTOR({{EMBEDDING_DIMENSIONS}}),
  -- Materialised lexical blob, kept in sync by a trigger. Used for BM25/FTS
  -- when you outgrow the in-process index.
  search_document TEXT        NOT NULL DEFAULT '',
  search_vector   TSVECTOR,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Keep the lexical fields derived rather than duplicated by the application.
CREATE OR REPLACE FUNCTION products_refresh_search() RETURNS TRIGGER AS $$
BEGIN
  NEW.search_document :=
    lower(unaccent(
      coalesce(NEW.canonical_name, '') || ' ' ||
      coalesce(NEW.brand, '')          || ' ' ||
      coalesce(NEW.category, '')       || ' ' ||
      array_to_string(NEW.aliases, ' ')
    ));
  NEW.search_vector := to_tsvector('simple', NEW.search_document);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS products_refresh_search_trigger ON products;
CREATE TRIGGER products_refresh_search_trigger
  BEFORE INSERT OR UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION products_refresh_search();

-- ---------------------------------------------------------------------------
-- Indexes, one per retrieval signal.
-- ---------------------------------------------------------------------------

-- Signal 1: alias matching. GIN over the array for exact containment.
CREATE INDEX IF NOT EXISTS products_aliases_gin ON products USING GIN (aliases);

-- Signals 3 and 4: fuzzy + edit distance. Trigram index over the lexical blob.
CREATE INDEX IF NOT EXISTS products_search_trgm ON products USING GIN (search_document gin_trgm_ops);

-- Signal 5: BM25-ish full-text ranking.
CREATE INDEX IF NOT EXISTS products_search_vector_gin ON products USING GIN (search_vector);

-- Signal 2: vector similarity. HNSW is the right default - better recall at a
-- given latency than IVFFlat and no training step, so it works on a cold table.
-- vector_cosine_ops because the application L2-normalises every embedding.
CREATE INDEX IF NOT EXISTS products_embedding_hnsw
  ON products USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS products_category_idx ON products (category);

-- ---------------------------------------------------------------------------
-- Recognition audit log. Every request is retained with its full trace, which
-- is what turns production traffic into a labelled evaluation set.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS recognition_runs (
  id              TEXT PRIMARY KEY,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  image_filename  TEXT,
  image_bytes     INTEGER,
  line_count      INTEGER     NOT NULL DEFAULT 0,
  resolved_count  INTEGER     NOT NULL DEFAULT 0,
  total_latency_ms INTEGER,
  -- Full DebugTrace, so a past decision can always be re-explained.
  trace           JSONB
);

CREATE INDEX IF NOT EXISTS recognition_runs_created_at_idx ON recognition_runs (created_at DESC);
