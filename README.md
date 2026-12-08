# Likhit — AI-Powered Handwritten Product Recognition

> **likhit** (लिखित) — *written*.

Reads a photograph of a handwritten Indian grocery list and returns structured,
catalog-backed products with quantities, units, confidence and a full audit
trail of *why* each answer was chosen.

**This is not OCR.** OCR gives you `"शक्कर 2kg"`. Likhit gives you:

```json
{
  "product": "Sugar",
  "quantity": 2,
  "unit": "kg",
  "confidence": 0.97,
  "reason": "Matched Hindi alias 'शक्कर' with highest hybrid retrieval score."
}
```

The difference is everything after the transcription.

---

## The central design decision

Gemini is **never asked what the products are.**

A vision model asked "what groceries are on this list?" will answer from its
own priors. It will read an illegible squiggle and confidently produce
*"Tata Salt 1kg"* — a real product, plausibly Indian, completely invented. You
have no way to detect it, because the hallucination is indistinguishable from
a correct answer.

So the model is confined to two narrow jobs:

| Stage | What Gemini is allowed to do | What it is forbidden to do |
|---|---|---|
| **Vision** | Transcribe pixels. Report script, legibility, ambiguity. | Name, correct, complete or translate a product. |
| **Reasoning** | Pick one item from a closed list of retrieved candidates. | Return anything not on that list. |

Everything between and after those two calls is deterministic, inspectable
retrieval over a real product knowledge base. **The final prediction always
comes from the hybrid retrieval pipeline.** The LLM can reorder within the
evidence; it can never escape it.

This is enforced mechanically, not by prompt wording:

1. **Membership check** — every `product_id` the model returns is validated
   against that specific line's candidate set. An invented id is stripped and
   recorded as `rejectedProductId`.
2. **Support check** — if the model picks candidate #17 when #1 scored far
   higher, the retrieval winner is used instead.
3. **Calibration** — final confidence is 65% retrieval score, 35% model
   certainty, then penalised for near-ties and illegible handwriting. A
   confident model cannot rescue weak retrieval.

Every override is surfaced in the UI as an **arbitration verdict** and in the
API as `verdict` + an arbitration ledger entry. See
[`server/src/modules/retrieval/arbiter.ts`](server/src/modules/retrieval/arbiter.ts)
and its tests in [`server/src/__tests__/arbiter.test.ts`](server/src/__tests__/arbiter.test.ts).

---

## Pipeline

```
         ┌──────────┐
  image →│  Upload  │ validate type, size
         └────┬─────┘
              ▼
         ┌──────────────────┐
         │ Gemini Vision    │  transcription ONLY
         │ gemini-3.5-flash │  → lines, script, confidence, ambiguities
         └────┬─────────────┘
              ▼
         ┌──────────────────┐
         │ Normalization    │  "शक्कर 2kg"
         │                  │   → transliterate  "shakkar"
         │                  │   → quantity       2 kg
         │                  │   → alias lookup   sugar
         └────┬─────────────┘
              ▼
    ┌─────────────────────────────────────────────┐
    │           Hybrid Retrieval  (top 20)        │
    │  ① alias dictionary   exact → token         │
    │  ② vector similarity  pgvector HNSW cosine  │
    │  ③ fuzzy              trigram + Jaro-Winkler│
    │  ④ edit distance      Levenshtein           │
    │  ⑤ BM25               Okapi, IDF-weighted   │
    │        ↓ weighted fusion → hybrid score     │
    └────┬────────────────────────────────────────┘
         ▼
    ┌──────────────────┐
    │ Gemini Reasoning │  choose from candidates, with scores
    │ gemini-3.5-flash │  → product, reason, confidence
    └────┬─────────────┘
         ▼
    ┌──────────────────┐
    │   Arbitration    │  validate membership, check support,
    │                  │  override if needed, calibrate confidence
    └────┬─────────────┘
         ▼
     final output + full debug trace
```

Why five retrieval signals rather than one? Because they fail in *different*
ways, and the blind spots barely overlap:

| Signal | Strong at | Blind to |
|---|---|---|
| Alias | Known vernacular spellings, any script | Spellings nobody has seeded |
| Vector | Cross-lingual synonymy (`atta` ≈ `wheat flour`) | Rare brand tokens |
| Fuzzy | Transliteration drift (`cheeni` / `chini`) | Genuine synonyms |
| Edit distance | Single-character typos (`Suger`) | Word reordering |
| BM25 | Rare, decisive brand tokens (`Aashirvaad`) | Anything unwritten |

An exact alias match raises the fused score to a floor of 0.88 — a verbatim hit
against a curated vernacular alias is the highest-quality evidence the system
has, and a plain weighted sum would let five mediocre signals outvote it.

---

## Quick start

```bash
npm install
cp .env.example .env     # optional — see "Running without anything" below
npm run dev
```

- UI → <http://localhost:5173>
- API → <http://localhost:5174/api/health>

### With Gemini + Postgres (full system)

The server needs any Postgres 14+ with the `vector`, `pg_trgm` and `unaccent`
extensions available. Two paths are supported; pick one.

**Option A - local Postgres via Docker**

> **Model availability.** The original spec named `gemini-2.5-flash`. Google has
> since retired it for newly issued API keys (`404 … no longer available to new
> users`), so the defaults are now `gemini-3.5-flash` for vision and reasoning
> and `gemini-embedding-001` for embeddings, requested at
> `outputDimensionality: 768` so the pgvector column and HNSW index are
> unchanged. All three are overridable via `GEMINI_VISION_MODEL`,
> `GEMINI_REASONING_MODEL` and `GEMINI_EMBEDDING_MODEL`; an older key that still
> has 2.5 access can set them back.

```bash
# 1. Add your Google AI Studio key
echo "GEMINI_API_KEY=your-key-here" >> .env

# 2. Start Postgres 16 with pgvector
docker compose up -d

# 3. Create the schema and seed 73 products with real embeddings
npm run db:reset

# 4. Go
npm run dev
```

**Option B - Neon serverless Postgres (no Docker)**

Create a project at <https://console.neon.tech> (pgvector is available without
extra setup), then put the connection string in `server/.env`:

```bash
# Use the DIRECT endpoint - the host WITHOUT "-pooler" - so the migration's
# CREATE EXTENSION and HNSW index build run on a session-pooled connection.
DATABASE_URL=postgresql://USER:PASSWORD@ep-xxxx.REGION.aws.neon.tech/likhit?sslmode=verify-full
DATABASE_SSL=true
DATABASE_SSL_REJECT_UNAUTHORIZED=true
```

```bash
npm run db:reset   # applies sql/001_init.sql, then seeds 73 products
npm run dev
```

`sslmode=verify-full` is deliberate: it verifies both the certificate chain and
the hostname. `DATABASE_SSL_REJECT_UNAUTHORIZED` defaults to `true` and should
only be turned off for a self-signed certificate in local development.

Confirm which repository is live at any time:

```bash
curl -s http://localhost:5174/api/health | jq .providers.repository
# { "name": "postgres", "vectorIndex": "pgvector HNSW (cosine, dim=768)", "ok": true, ... }
```

`server/.env` is gitignored. Never commit a connection string - it carries a
role password.

### Running without anything

The app boots and works with **no API key and no database**. It degrades
explicitly rather than failing, and the UI badges every degraded provider in
the header so a mock run is never mistaken for a live one:

| Missing | Fallback | Honest about it |
|---|---|---|
| `GEMINI_API_KEY` | Vision returns a fixed demo transcription; reasoning degrades to **retrieval-only** — no fake LLM opinion is synthesised | `usedFallback: true`, amber header chip, warning banner in the debug panel |
| `DATABASE_URL` | In-memory repository seeded with the 73-product catalog, brute-force cosine vector search | Header chip reads "In-memory catalog" |
| Postgres unreachable, or reachable but empty | Same in-memory fallback, logged with a pointer to `npm run db:seed` | Header chip reads "In-memory catalog" |
| Embedding API | Deterministic feature-hashing embeddings (lexical-semantic; cross-lingual synonymy **not** captured) | Header chip reads "Offline embeddings" |

This is deliberate: the architecture's claim is that the system still works
when the LLM is unavailable, so the keyless path exercises exactly that.

---

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Backend (5174) + frontend (5173) with hot reload |
| `npm run build` | Type-check and build both workspaces |
| `npm run typecheck` | Type-check only |
| `npm test` | 57 unit tests (algorithms, parsing, arbitration) |
| `npm run db:migrate` | Apply `server/sql/001_init.sql` |
| `npm run db:seed` | Embed and load the catalog |
| `npm run db:reset` | Migrate + seed |

---

## API

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/recognize` | multipart `image` → full `RecognitionResult` with debug trace |
| `POST` | `/api/recognize/stream` | Same, as Server-Sent Events, one frame per stage |
| `GET` | `/api/health` | Which providers are live, catalog stats, active weights |
| `GET` | `/api/products` | Browse the catalog |
| `GET` | `/api/products/categories` | Category counts |
| `GET` | `/api/products/search?q=` | **Run the retrieval stage on typed text** — the fastest way to tune weights or test a new alias without re-uploading a photo |

```bash
curl -s "http://localhost:5174/api/products/search?q=Suger" | jq '.candidates[0]'
```

```json
{
  "rank": 1,
  "canonicalName": "Sugar",
  "matchedAlias": "Suger",
  "sources": ["alias", "vector", "lexical"],
  "scores": { "hybrid": 0.88, "alias": 1, "vector": 0.34, "fuzzy": 1, "editDistance": 1, "bm25": 0.41 }
}
```

The streaming endpoint is what drives the animated pipeline in the UI — the
stage timings shown on screen are the timings that actually happened, not an
animation on a timer.

---

## Architecture

```
server/src/
├── config/              validated, frozen runtime config (zod)
├── core/                errors, logger
├── types/domain.ts      every cross-module contract
├── modules/
│   ├── gemini/          IGeminiClient · IVisionExtractor · IProductSelector
│   │                    + MockGeminiClient for keyless runs
│   ├── prompts/         versioned prompt library + response schemas
│   ├── alias/           transliteration · quantity parsing · alias index
│   ├── embeddings/      IEmbeddingProvider: Gemini | hash-trigram | cached
│   ├── search/          pure algorithms: Levenshtein, Jaro-Winkler,
│   │                    trigram Dice, Okapi BM25, cosine
│   ├── retrieval/       HybridRetriever · score fusion · DecisionArbiter
│   └── database/        IProductRepository: Postgres+pgvector | in-memory
├── services/
│   ├── container.ts     ← the ONLY file that picks implementations
│   ├── CatalogService   catalog + derived alias/BM25/postings indexes
│   └── PipelineService  the six-stage orchestrator
└── routes/              health · products · recognize
```

**Every module exposes an interface and depends on nothing concrete.**
Swapping a component is an edit in `container.ts` and nowhere else:

- Gemini Vision → AWS Textract: implement `IVisionExtractor`
- pgvector → Qdrant: implement `IProductRepository`
- Gemini embeddings → self-hosted BGE: implement `IEmbeddingProvider`
- Linear fusion → a learned reranker: replace `fuseScores`

### Retrieval tuning

All weights are environment variables, renormalised at boot so they need not
sum to 1 yourself:

```bash
WEIGHT_ALIAS=0.34
WEIGHT_VECTOR=0.26
WEIGHT_FUZZY=0.16
WEIGHT_EDIT_DISTANCE=0.12
WEIGHT_BM25=0.12
MIN_ACCEPT_CONFIDENCE=0.55   # below this → "needs review"
AMBIGUITY_MARGIN=0.06        # top-2 closer than this → "ambiguous"
```

The active weights are shown live in the debug panel's *Providers & weights*
tab, with each signal's contribution to a candidate's score on hover.

---

## The knowledge base

73 Indian grocery products, 593 aliases, 13 categories. Each product carries
every spelling the system knows:

```ts
p('sugar', 'Sugar', 'Sweeteners', null, 'kg', ['en','hi','pa','gu','bn'], [
  'Sugar', 'Suger', 'Sugr', 'Shakkar', 'Chini', 'Cheeni', 'Khand',
  'शक्कर', 'चीनी', 'खांड', 'ਚੀਨੀ', 'ਖੰਡ', 'ખાંડ', 'চিনি',
])
```

Transliteration (Devanagari, Gurmukhi, Gujarati, Bengali → Latin, with Hindi
schwa deletion) is the safety net for spellings nobody thought to seed; exact
alias matching is the primary path.

### Extending to another vertical

Nothing in the pipeline is grocery-specific. `Product` is a generic *"catalog
entity with multilingual aliases and an embedding"* — which is also the shape
of a pharmacy SKU, a warehouse part number, a prescription drug and an invoice
line item. To add a vertical:

1. Replace `server/src/modules/database/seed/catalog.ts`.
2. Adjust the unit lexicon in `modules/alias/quantity.ts` (strips, vials, pallets…).
3. Optionally add a prompt variant in `modules/prompts/`.

No pipeline changes.

---

## Developer debug panel

Per request, the UI exposes the complete trace: raw Gemini responses (both
calls), detected languages, every extracted line with its legibility score,
the normalization rule trace, alias matches with match type and weight, all
five retrieval signals **normalised and raw** (cosine, trigram Dice,
Jaro-Winkler, character edit count, unsaturated BM25), the fused hybrid score,
the full top-20 candidate set with which retrievers surfaced each, the model's
reasoning, the arbitration ledger, and the final calibrated confidence.

*Export trace* downloads the whole thing as JSON — a ready-made regression
fixture.

---

## Known limitations

- **Catalog scale.** The lexical signals brute-force scan the catalog below
  5,000 products. Beyond that, push fuzzy matching into Postgres using the
  `search_document gin_trgm_ops` index the migration already creates.
- **Offline embeddings are lexical, not semantic.** The hash-trigram fallback
  will not match `atta` to `wheat flour` by meaning. Use a real key for that.
- **No persistence of runs.** The `recognition_runs` table exists in the
  schema and is the intended home for production traffic as a labelled
  evaluation set, but nothing writes to it yet.
- **Single-column lists only.** Multi-column or tabular handwritten forms are
  transcribed in reading order, which may interleave columns.

---

## Licence

MIT.
