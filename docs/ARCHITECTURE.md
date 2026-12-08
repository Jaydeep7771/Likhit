# Architecture notes

Decisions, and why they went the way they did. The README covers *what* the
system does; this covers *why it is built like this*, and what you would have
to change to make it something else.

---

## 1. Why the vision model is not allowed to identify products

The obvious design is one call: *"here is a photo of a grocery list, return the
products."* It is also the design that cannot be made reliable.

A multimodal model asked to identify products does two things at once:
transcribe, and recall. The recall half draws on its priors — it knows Indian
grocery brands, it knows what belongs on a kirana list — and it will complete a
half-legible squiggle into a real, plausible, wrong product. There is no signal
in the output distinguishing that from a correct reading. You cannot post-filter
it, because the fabricated answer is a genuine product name.

Splitting the two jobs makes the failure mode *detectable*:

- The vision call returns characters. A bad transcription is still a
  transcription; it can be compared against the image by a human, and it
  carries a per-line legibility score and an explicit ambiguity list.
- The identification step is a lookup against a catalog that exists. Its
  output is constrained by construction — the system cannot name a product it
  does not stock.

The cost is one extra round trip. The benefit is that "the model made it up" is
a condition the code can test for, which is what
`GeminiReasoningService.select` and `DecisionArbiter.arbitrate` actually do.

**Implementation:** [`modules/prompts/visionPrompt.ts`](../server/src/modules/prompts/visionPrompt.ts)
contains the rules that keep the vision call honest. Rule 2 is the load-bearing
one: *"If the page says 'Suger' you output 'Suger', not 'Sugar'."*

---

## 2. Why five retrieval signals

A single retriever is a single failure mode. The five chosen here fail on
disjoint inputs:

| Input | Alias | Vector | Fuzzy | Edit | BM25 |
|---|---|---|---|---|---|
| `शक्कर` (seeded Hindi alias) | ✅ 1.00 | ~0.2 | ~0 | ~0 | ~0 |
| `Suger` (typo) | ✅ 1.00 | 0.34 | ✅ 1.00 | ✅ 1.00 | 0.41 |
| `atta` → *Wheat Flour* | ✅ 1.00 | ✅ (real embeddings) | ~0.3 | ~0.2 | ✅ |
| `Aashirvaad` (rare brand) | ✅ if seeded | weak | weak | weak | ✅ IDF |
| unseen vernacular spelling | ❌ | ✅ | ✅ | ✅ | partial |

The last row is the point. Alias matching is the strongest signal when it
fires, and useless when it does not — which is exactly when a shopper writes a
spelling nobody anticipated. The other four exist to cover that case.

### The alias floor

`fuseScores` is a weighted linear sum with one non-linearity: an exact or
normalised alias hit (≥ 0.95) raises the fused score to a floor of 0.88.

Without it, `शक्कर` scores roughly 0.55 — perfect on alias, near-zero on
everything else, because a Devanagari string shares almost no lexical surface
with "Sugar" — and can lose to a product that is vaguely similar on all five
signals. A verbatim match against a curated vernacular alias is the
highest-quality evidence the system has. The floor encodes that, explicitly and
in one place, instead of distorting the weights to approximate it.

### Why linear fusion and not learning-to-rank

With no labelled click data, a learned reranker would be fitted to nothing. A
weighted sum is honest about that, it is fully inspectable (the debug panel
shows each term's contribution), and its parameters are configuration rather
than code. The `recognition_runs` table in the schema is where production
traffic would accumulate into the labelled set that justifies replacing
`fuseScores` with a gradient-boosted model. The interface would not change.

---

## 3. The arbiter: three checks, in order

`DecisionArbiter` treats the LLM's answer as a *proposal*.

1. **Membership.** Enforced upstream in `GeminiReasoningService`: every
   returned `product_id` is looked up in that specific line's candidate map. An
   id that is absent — invented, or borrowed from another line in the same
   batch — is stripped and recorded as `rejectedProductId`. The arbiter sees
   the rejection and falls back to the retrieval winner with verdict
   `llm_overridden_hallucination`.

2. **Support.** A rerank from candidate #1 to #3 is plausible — it is usually a
   language-based tie-break the model is genuinely better at than the scorer. A
   jump to #17 is not. The window is `MAX_SUPPORT_DROP = 0.18` on a [0,1]
   scale, with an absolute floor of `MIN_SUPPORT_FLOOR = 0.3`. Outside it, the
   verdict is `llm_overridden_low_support`.

3. **Calibration.** Final confidence is `0.65 × hybrid + 0.35 × llm`, then
   multiplied down for a near-tie (`× 0.85`) and for poor legibility
   (`× (0.7 + 0.3 × lineConfidence)`). An LLM's stated confidence is not a
   probability and must not be treated as one; retrieval score is at least a
   consistent ordering over a fixed catalog.

A consequence worth stating: a maximally confident model paired with weak
retrieval produces `0.2 × 0.65 + 1.0 × 0.35 = 0.48`, which is below the 0.55
acceptance threshold and is returned as **unmatched**. The model cannot talk
the system into an answer the catalog does not support. This is asserted in
`arbiter.test.ts` → *"does not let a confident model rescue weak retrieval"*.

### Quantity is never the model's job

The deterministic parser wins. `arbitrate` takes
`line.quantity.quantity ?? decision.quantity` — the model's reading is used
only where the parser found nothing. The parser is auditable (it reports the
exact substring it used, in `rawToken`), it cannot drift between runs, and
quantity errors are expensive: a misread "2" as "20" is a wrong order, not a
wrong label.

---

## 4. Normalization

`"शक्कर 2kg"` has to become a search key before any retriever can touch it.

1. Strip list markers (`1.`, `-`, `•`).
2. Extract quantity and unit, leaving the product text. **Order inside the
   parser is load-bearing:** the fraction pattern runs before the plain
   number+unit pattern, because on `"1/2 kg"` the latter skips the unmatchable
   `1/` and reads the `2 kg` that follows — turning half a kilo into two kilos.
   This was a real bug, caught by a test, and the comment is in the code.
3. Transliterate Indic → Latin, with Hindi schwa deletion so `shakkara`
   becomes `shakkar`, the form people actually write.
4. Produce the canonical key: NFKD, strip combining marks, lowercase, drop
   punctuation, collapse whitespace.

Step 4 is one function, `normalizeKey`, used by the alias index, the BM25
tokeniser and the fuzzy matchers alike. That is what keeps scores comparable
across retrievers — if the alias index folded diacritics differently from the
BM25 tokeniser, the fused score would be comparing incompatible quantities.

Every step appends to `appliedRules`, which the debug panel renders verbatim.

---

## 5. Storage

`IProductRepository` has five methods. Two implementations ship:

- **`PgProductRepository`** — vector search runs *in the database* via the
  `<=>` cosine-distance operator against an HNSW index, so the catalog is never
  shipped over the wire to be ranked. HNSW over IVFFlat: better recall per unit
  of latency, and no training step, so it works on a cold table.
- **`InMemoryProductRepository`** — brute-force cosine over every row. For a
  few hundred products that is well under a millisecond, which makes it a real
  development backend rather than a stub.

Two details worth knowing if you touch the SQL:

- **Bulk insert uses JSONB, not `unnest`.** `unnest` flattens array-typed
  columns, so `aliases TEXT[]` and `language TEXT[]` would be destroyed by the
  obvious `unnest($1::text[][], ...)` form. `jsonb_to_recordset` keeps each
  row's arrays intact.
- **The vector column width is templated.** `001_init.sql` contains
  `VECTOR({{EMBEDDING_DIMENSIONS}})`, substituted at migration time from the
  environment, so the column can never drift out of step with the configured
  embedding model.

`search_document` and `search_vector` are maintained by a trigger rather than
by the application, so they cannot be left stale by a write path that forgot
about them.

### Embedding model and score calibration

Embeddings come from `gemini-embedding-001` at `outputDimensionality: 768`
(Matryoshka truncation), L2-normalised client-side. One property of this model
is worth knowing before tuning weights: **its cosine similarities are not
zero-centred.** Unrelated grocery terms sit around 0.55-0.60 rather than near
0, and a strong match reaches only ~0.71. The vector signal therefore varies
over roughly a 0.15-wide band while `WEIGHT_VECTOR` treats it as a [0,1]
signal, so it contributes a near-constant offset to every candidate.

This does not cause false positives - unrelated matches land near hybrid 0.29,
far below `MIN_ACCEPT_CONFIDENCE` - and it does not change ranking, since a
constant offset is order-preserving. It does mean the vector signal
discriminates less than its 0.26 weight implies. If that becomes a problem,
calibrate the cosine against the model's observed floor (map `[floor, 1]` to
`[0, 1]`) rather than raising the weight.

### Deployment targets

The SQL is portable across any Postgres 14+ that can install `vector`,
`pg_trgm` and `unaccent`; it is verified against local Postgres 16 (the
bundled `docker-compose.yml`) and against **Neon** serverless Postgres 17.
Two things matter when the database is remote rather than a container:

- **Use the direct endpoint for migrations.** Neon exposes a transaction
  pooler (`-pooler` in the hostname) alongside the direct endpoint. Pooled
  connections are the wrong place for `CREATE EXTENSION` and an HNSW index
  build, so `DATABASE_URL` points at the direct host. The API's own
  `pg.Pool` is long-lived, which is what the direct endpoint wants anyway.
- **TLS is verified, not merely enabled.** `sslmode=verify-full` plus
  `DATABASE_SSL_REJECT_UNAUTHORIZED=true` (the default) checks the
  certificate chain *and* the hostname. The common `rejectUnauthorized:
  false` shortcut encrypts the connection while accepting any certificate,
  which buys nothing against an active attacker; it is available via that
  flag, but only for a self-signed certificate in local development.

Degradation is unchanged by the choice: if the configured database is
unreachable *or* reachable but empty, `createProductRepository()` falls back
to `InMemoryProductRepository` and `/api/health` reports which one is live, so
a misconfigured `DATABASE_URL` surfaces as a visible downgrade rather than a
silent one.

---

## 6. Streaming

The animated pipeline is driven by real Server-Sent Events, not a timer. An
animation that lies about progress is worse than no animation.

`PipelineService.run` takes an optional `onEvent` callback, so the identical
code path serves both `POST /api/recognize` (one JSON document) and
`POST /api/recognize/stream` (one frame per stage). `EventSource` is not used
because it cannot issue a POST and the image has to go in the body; the client
parses frames manually from `fetch` + `ReadableStream`, buffering until a
complete `\n\n`-delimited frame is available so a chunk boundary mid-JSON
cannot corrupt an event.

**One trap, documented in the code.** Disconnect detection must listen on the
*response*, not the request. Since Node 16, `req` emits `close` as soon as the
request body has been fully read — which multer does immediately — so
`req.on('close')` flags every healthy client as gone and silently truncates the
stream after the first few frames. `res.on('close')` fires only when the
response ends or the connection actually drops. This cost an afternoon; see
[`routes/recognize.ts`](../server/src/routes/recognize.ts).

A second trap: `Candidate.product` must not carry its embedding. A 768-dim
vector per candidate, times 20 candidates, times every line, adds megabytes of
noise to each response and to the reasoning prompt. `scoreProduct` strips it
once the vector has done its job.

---

## 7. Degradation

Every external dependency has a fallback, and every fallback is *labelled*.

The design rule is that a degraded run must never be mistakable for a healthy
one. `usedFallback` propagates from the transport through `VisionExtraction`
and `ReasoningOutput` into `DebugTrace.providers`, the header chips and a
warning banner in the debug panel.

The reasoning fallback is the one that matters most. `MockGeminiClient` does
**not** synthesise a fake LLM opinion — it returns the top hybrid candidate
with the retrieval evidence as its stated reason, and the confidence *is* the
retrieval score. With no API key the system degrades to pure retrieval, which
is precisely the behaviour the whole architecture is designed to guarantee. The
keyless path is therefore a live test of the central claim, not a demo shim.

---

## 8. Extending to another vertical

The domain types never mention groceries. `Product` is *"catalog entity with
multilingual aliases and an embedding"*.

| Vertical | Catalog entity | Alias sources | Extra work |
|---|---|---|---|
| Pharmacy | Drug SKU | Brand, generic, salt name, vernacular | Dosage parsing instead of weights; strength as a unit (`mg`, `IU`) |
| Warehouse / inventory | Part number | Part no., description, vendor code | Alphanumeric part numbers need an edit-distance weight bump; BM25 does the heavy lifting |
| Prescriptions | Drug + dosage | As pharmacy | Frequency parsing (`1-0-1`, `BD`, `TDS`); much stricter confidence threshold |
| Invoices | Line item / HSN | Item description, HSN code | Multi-column layout handling in the vision prompt; amount reconciliation |
| Handwritten forms | Field value | Per-field value sets | Field-level rather than line-level retrieval |

The work is: a new seed file, a unit lexicon appropriate to the domain,
possibly a prompt variant, and a re-tuned weight set. The pipeline, the
arbiter, the retrieval fusion and the UI are unchanged.

Two things genuinely do need care when the stakes rise. First,
`MIN_ACCEPT_CONFIDENCE` should go up sharply for anything clinical — the right
behaviour for a prescription is to refuse and escalate, not to guess. Second,
the alias floor assumes aliases are curated; an auto-generated alias list would
need that floor lowered or removed.

---

## 9. What is deliberately not here

- **Authentication, rate limiting, tenancy.** Out of scope for the MVP, and
  adding them badly is worse than leaving the seam visible.
- **Writes to `recognition_runs`.** The table and index exist because that is
  the right shape for turning production traffic into an evaluation set, but
  nothing writes to it yet; adding it without a retention and PII policy would
  be the wrong call to make silently.
- **A learned reranker.** See §2 — it would be fitted to no data.
- **Multi-column form handling.** The vision prompt reads top-to-bottom; a
  two-column list will interleave. Fixing it properly means bounding boxes, not
  a prompt tweak.
