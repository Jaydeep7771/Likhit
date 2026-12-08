/** The five retrieval signals, as pure functions. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BM25Index } from '../modules/search/bm25.js';
import { editSimilarity, jaroWinkler, levenshtein } from '../modules/search/editDistance.js';
import { fuzzySimilarity, trigramSimilarity } from '../modules/search/fuzzy.js';
import { cosineScore, fromPgVectorLiteral, l2Normalize, toPgVectorLiteral } from '../modules/search/vector.js';

describe('edit distance', () => {
  it('measures single-character typos', () => {
    assert.equal(levenshtein('suger', 'sugar'), 1);
    assert.equal(levenshtein('sugar', 'sugar'), 0);
  });

  it('respects the early-exit budget', () => {
    // Beyond the budget the exact value is not required, only that it exceeds it.
    assert.ok(levenshtein('abcdefgh', 'zzzzzzzz', 2) > 2);
  });

  it('normalises by length', () => {
    assert.equal(editSimilarity('suger', 'sugar'), 0.8);
    assert.equal(editSimilarity('', ''), 1);
  });

  it('rewards shared prefixes via Jaro-Winkler', () => {
    assert.ok(jaroWinkler('shakkar', 'shakar') > 0.9);
    assert.ok(jaroWinkler('sugar', 'kerosene') < 0.6);
  });
});

describe('fuzzy matching', () => {
  it('scores identical strings at 1', () => {
    assert.equal(trigramSimilarity('sugar', 'sugar'), 1);
  });

  it('scores unrelated strings near 0', () => {
    assert.ok(trigramSimilarity('sugar', 'matchbox') < 0.2);
  });

  it('blends trigram and Jaro-Winkler', () => {
    const result = fuzzySimilarity('cheeni', 'chini');
    assert.ok(result.score > 0.7 && result.score <= 1);
    assert.ok(result.trigram >= 0 && result.jaro > 0);
  });
});

describe('BM25', () => {
  const index = BM25Index.build([
    { id: 'sugar', tokens: ['sugar', 'shakkar', 'chini', 'sweeteners'] },
    { id: 'jaggery', tokens: ['jaggery', 'gud', 'gur', 'sweeteners'] },
    { id: 'salt', tokens: ['salt', 'namak', 'spices', 'tata'] },
  ]);

  it('ranks the document containing the query term highest', () => {
    assert.ok(index.score('sugar', ['shakkar']) > index.score('jaggery', ['shakkar']));
  });

  it('gives a rare term more weight than a common one', () => {
    // "sweeteners" appears in 2 of 3 docs; "namak" in 1.
    assert.ok(index.score('salt', ['namak']) > index.score('sugar', ['sweeteners']));
  });

  it('saturates into [0,1]', () => {
    assert.equal(BM25Index.normalize(0), 0);
    assert.ok(BM25Index.normalize(1000) < 1);
    assert.ok(BM25Index.normalize(6) === 0.5);
  });
});

describe('vector helpers', () => {
  it('scores identical directions at 1 and orthogonal at 0', () => {
    assert.equal(cosineScore([1, 0], [1, 0]), 1);
    assert.equal(cosineScore([1, 0], [0, 1]), 0);
  });

  it('clamps opposing vectors to 0 rather than -1', () => {
    assert.equal(cosineScore([1, 0], [-1, 0]), 0);
  });

  it('round-trips the pgvector literal format', () => {
    const vector = l2Normalize([3, 4]);
    const parsed = fromPgVectorLiteral(toPgVectorLiteral(vector));
    assert.ok(parsed);
    assert.ok(Math.abs((parsed[0] as number) - 0.6) < 1e-5);
  });

  it('handles a degenerate zero vector', () => {
    assert.equal(cosineScore([0, 0], [1, 1]), 0);
    assert.deepEqual(l2Normalize([0, 0]), [0, 0]);
  });
});
