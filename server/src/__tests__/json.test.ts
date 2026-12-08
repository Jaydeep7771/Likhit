/** Recovery from the ways an LLM mangles "return JSON only". */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AppError } from '../core/errors.js';
import { clampNumber, extractJson } from '../utils/json.js';

describe('extractJson', () => {
  it('parses clean JSON', () => {
    assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
  });

  it('strips a markdown fence', () => {
    assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  });

  it('recovers JSON wrapped in prose', () => {
    assert.deepEqual(extractJson('Sure! Here you go: {"a":1} Hope that helps.'), { a: 1 });
  });

  it('does not stop at a brace inside a string literal', () => {
    assert.deepEqual(extractJson('prefix {"a":"}"} suffix'), { a: '}' });
  });

  it('handles escaped quotes', () => {
    assert.deepEqual(extractJson('{"a":"say \\"hi\\""}'), { a: 'say "hi"' });
  });

  it('parses a top-level array', () => {
    assert.deepEqual(extractJson('noise [1,2,3] noise'), [1, 2, 3]);
  });

  it('throws a typed error on an empty response', () => {
    assert.throws(() => extractJson('   '), (error: unknown) => error instanceof AppError && error.code === 'PARSE_FAILED');
  });

  it('throws a typed error when there is no JSON at all', () => {
    assert.throws(() => extractJson('I cannot help with that.'), (error: unknown) => error instanceof AppError);
  });
});

describe('clampNumber', () => {
  it('clamps into range', () => {
    assert.equal(clampNumber(1.4, 0, 1, 0.5), 1);
    assert.equal(clampNumber(-3, 0, 1, 0.5), 0);
  });

  it('falls back on garbage', () => {
    assert.equal(clampNumber('abc', 0, 1, 0.5), 0.5);
    assert.equal(clampNumber(undefined, 0, 1, 0.5), 0.5);
    assert.equal(clampNumber(Number.NaN, 0, 1, 0.5), 0.5);
  });

  it('coerces numeric strings', () => {
    assert.equal(clampNumber('0.75', 0, 1, 0.5), 0.75);
  });
});
