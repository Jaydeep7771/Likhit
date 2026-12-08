/**
 * The safety property of the whole system:
 *
 *   The final prediction always comes from the hybrid retrieval pipeline.
 *   The LLM may reorder within the retrieved evidence; it can never escape it.
 *
 * Each test below is one way the model can be wrong, and the behaviour the
 * arbiter must exhibit in response.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DecisionArbiter } from '../modules/retrieval/arbiter.js';
import type { Candidate, NormalizedLine, Product, ReasoningDecision } from '../types/domain.js';

const arbiter = new DecisionArbiter(0.55, 0.06);

function product(id: string, name: string): Product {
  return {
    id,
    canonicalName: name,
    brand: null,
    category: 'Test',
    aliases: [name],
    languages: ['en'],
    unitHint: null,
    embedding: null,
  };
}

function candidate(id: string, name: string, hybrid: number, rank: number): Candidate {
  return {
    product: product(id, name),
    scores: { alias: hybrid, vector: hybrid, fuzzy: hybrid, editDistance: hybrid, bm25: hybrid, hybrid },
    raw: { bm25Raw: 0, editDistanceRaw: 0, cosineSimilarity: 0, trigramSimilarity: 0, jaroWinkler: 0 },
    matchedAlias: name,
    sources: ['alias'],
    rank,
    explain: [`test candidate ${name}`],
  };
}

const line: NormalizedLine = {
  index: 0,
  original: 'शक्कर 2kg',
  language: 'Hindi',
  productText: 'शक्कर',
  transliterated: 'shakkar',
  normalized: 'shakkar',
  tokens: ['shakkar'],
  quantity: { quantity: 2, unit: 'kg', rawToken: '2kg' },
  aliasHits: [],
  appliedRules: [],
};

function decision(overrides: Partial<ReasoningDecision> = {}): ReasoningDecision {
  return {
    lineIndex: 0,
    productId: null,
    product: null,
    quantity: null,
    unit: null,
    confidence: 0.9,
    reason: 'test',
    alternatives: [],
    rejectedProductId: null,
    ...overrides,
  };
}

const base = { line, lineConfidence: 1, visionUsedFallback: false, reasoningUsedFallback: false };

describe('arbiter: agreement', () => {
  it('accepts the pick when the model agrees with retrieval #1', () => {
    const candidates = [candidate('sugar', 'Sugar', 0.9, 1), candidate('jaggery', 'Jaggery', 0.4, 2)];
    const { item } = arbiter.arbitrate({
      ...base,
      candidates,
      decision: decision({ productId: 'sugar', product: 'Sugar' }),
    });

    assert.equal(item.productId, 'sugar');
    assert.equal(item.verdict, 'llm_agreed_with_retrieval');
    assert.equal(item.status, 'resolved');
  });
});

describe('arbiter: hallucination', () => {
  it('rejects a product that was never in the candidate set', () => {
    const candidates = [candidate('sugar', 'Sugar', 0.9, 1), candidate('jaggery', 'Jaggery', 0.4, 2)];
    const { item, trace } = arbiter.arbitrate({
      ...base,
      candidates,
      // This is what GeminiReasoningService produces when the model names an
      // id that is not in the list: productId null, rejectedProductId set.
      decision: decision({ rejectedProductId: 'tata-salt-1kg' }),
    });

    assert.equal(item.verdict, 'llm_overridden_hallucination');
    assert.equal(item.productId, 'sugar', 'must fall back to the retrieval winner');
    assert.match(trace.note, /tata-salt-1kg/);
    assert.match(trace.note, /not among/i);
  });
});

describe('arbiter: unsupported rerank', () => {
  it('overrides a pick that retrieval barely supports', () => {
    const candidates = [
      candidate('sugar', 'Sugar', 0.92, 1),
      candidate('jaggery', 'Jaggery', 0.31, 2), // 0.61 below the winner
    ];
    const { item } = arbiter.arbitrate({
      ...base,
      candidates,
      decision: decision({ productId: 'jaggery', product: 'Jaggery' }),
    });

    assert.equal(item.verdict, 'llm_overridden_low_support');
    assert.equal(item.productId, 'sugar');
  });

  it('accepts a rerank that stays inside the support window', () => {
    const candidates = [
      candidate('sugar', 'Sugar', 0.80, 1),
      candidate('jaggery', 'Jaggery', 0.70, 2), // 0.10 below, under the 0.18 window
    ];
    const { item } = arbiter.arbitrate({
      ...base,
      candidates,
      decision: decision({ productId: 'jaggery', product: 'Jaggery' }),
    });

    assert.equal(item.verdict, 'llm_reranked_within_candidates');
    assert.equal(item.productId, 'jaggery');
  });
});

describe('arbiter: abstention and absence', () => {
  it('falls back to retrieval when the model declines to choose', () => {
    const candidates = [candidate('sugar', 'Sugar', 0.9, 1)];
    const { item } = arbiter.arbitrate({ ...base, candidates, decision: decision() });

    assert.equal(item.verdict, 'retrieval_only');
    assert.equal(item.productId, 'sugar');
  });

  it('falls back to retrieval when the model omits the line entirely', () => {
    const candidates = [candidate('sugar', 'Sugar', 0.9, 1)];
    const { item } = arbiter.arbitrate({ ...base, candidates, decision: undefined });

    assert.equal(item.verdict, 'retrieval_only');
    assert.equal(item.productId, 'sugar');
  });

  it('reports no match when retrieval found nothing', () => {
    const { item } = arbiter.arbitrate({ ...base, candidates: [], decision: undefined });

    assert.equal(item.verdict, 'no_match');
    assert.equal(item.productId, null);
    assert.equal(item.status, 'unmatched');
    assert.equal(item.confidence, 0);
  });
});

describe('arbiter: calibration', () => {
  it('flags a near-tie as ambiguous', () => {
    const candidates = [candidate('sugar', 'Sugar', 0.80, 1), candidate('jaggery', 'Jaggery', 0.77, 2)];
    const { item } = arbiter.arbitrate({
      ...base,
      candidates,
      decision: decision({ productId: 'sugar', product: 'Sugar', confidence: 0.99 }),
    });

    assert.equal(item.status, 'ambiguous', 'a 0.03 margin is inside the 0.06 ambiguity window');
    assert.match(item.reason, /Close call/);
  });

  it('does not let a confident model rescue weak retrieval', () => {
    const candidates = [candidate('sugar', 'Sugar', 0.2, 1)];
    const { item } = arbiter.arbitrate({
      ...base,
      candidates,
      decision: decision({ productId: 'sugar', product: 'Sugar', confidence: 1 }),
    });

    // 0.2*0.65 + 1*0.35 = 0.48, below the 0.55 acceptance threshold.
    assert.ok(item.confidence < 0.55);
    assert.equal(item.status, 'unmatched');
    assert.equal(item.productId, null);
  });

  it('caps confidence when the handwriting was barely legible', () => {
    const candidates = [candidate('sugar', 'Sugar', 0.95, 1)];
    const legible = arbiter.arbitrate({
      ...base,
      candidates,
      decision: decision({ productId: 'sugar', product: 'Sugar' }),
    });
    const illegible = arbiter.arbitrate({
      ...base,
      lineConfidence: 0.2,
      candidates,
      decision: decision({ productId: 'sugar', product: 'Sugar' }),
    });

    assert.ok(illegible.item.confidence < legible.item.confidence);
  });

  it('prefers the deterministic quantity parse over the model reading', () => {
    const candidates = [candidate('sugar', 'Sugar', 0.9, 1)];
    const { item } = arbiter.arbitrate({
      ...base,
      candidates,
      // The model claims 99 litres; the parser read "2kg" off the page.
      decision: decision({ productId: 'sugar', product: 'Sugar', quantity: 99, unit: 'L' }),
    });

    assert.equal(item.quantity, 2);
    assert.equal(item.unit, 'kg');
  });
});
