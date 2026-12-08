/**
 * Normalization + alias dictionary.
 *
 * These are the cases the whole system is built around: the same product
 * written in four scripts and three misspellings must land on one id.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AliasIndex } from '../modules/alias/aliasIndex.js';
import { LineNormalizer, normalizeKey } from '../modules/alias/normalizer.js';
import { parseQuantity } from '../modules/alias/quantity.js';
import { detectScript, transliterate } from '../modules/alias/transliterate.js';
import { SEED_CATALOG } from '../modules/database/seed/catalog.js';
import type { ExtractedLine } from '../types/domain.js';

const catalog = SEED_CATALOG.map((product) => ({ ...product, embedding: null }));
const index = AliasIndex.build(catalog);
const normalizer = new LineNormalizer();

function line(text: string, language = 'Unknown'): ExtractedLine {
  return { index: 0, text, language, confidence: 1, ambiguities: [] };
}

function resolve(text: string): string | null {
  const normalized = normalizer.normalize(line(text), (partial) => index.match(partial));
  return normalized.aliasHits[0]?.productId ?? null;
}

describe('transliteration', () => {
  it('romanises Devanagari with schwa deletion', () => {
    assert.equal(transliterate('शक्कर'), 'shakkar');
    assert.equal(transliterate('बेसन'), 'besan');
  });

  it('romanises Gurmukhi', () => {
    assert.equal(transliterate('ਚੀਨੀ'), 'cheenee');
  });

  it('leaves Latin input alone', () => {
    assert.equal(transliterate('Wheat Flour'), 'Wheat Flour');
  });

  it('maps Indic digits to ASCII', () => {
    assert.equal(transliterate('२'), '2');
  });

  it('identifies the script', () => {
    assert.equal(detectScript('शक्कर'), 'Devanagari');
    assert.equal(detectScript('ਚੀਨੀ'), 'Gurmukhi');
    assert.equal(detectScript('Sugar'), null);
  });
});

describe('normalizeKey', () => {
  it('folds case, punctuation and diacritics', () => {
    assert.equal(normalizeKey('  Wheat-Flour!! '), 'wheat flour');
  });
});

describe('quantity parsing', () => {
  const cases: [string, number | null, string | null][] = [
    ['शक्कर 2kg', 2, 'kg'],
    ['Atta 5 kg', 5, 'kg'],
    ['Suger 500g', 500, 'g'],
    ['दूध 2 लीटर', 2, 'L'],
    ['Maggi 4 pkt', 4, 'pkt'],
    ['आधा किलो दाल', 0.5, 'kg'],
    ['Rice 1/2 kg', 0.5, 'kg'],
    ['दो पैकेट बिस्कुट', 2, 'pkt'],
    ['Oil 1', 1, null],
    ['Paneer', null, null],
  ];

  for (const [input, quantity, unit] of cases) {
    it(`parses "${input}" as ${quantity ?? 'no quantity'} ${unit ?? ''}`.trim(), () => {
      const result = parseQuantity(input);
      assert.equal(result.quantity, quantity);
      assert.equal(result.unit, unit);
    });
  }
});

describe('alias dictionary', () => {
  it('resolves the same product across scripts and spellings', () => {
    for (const spelling of ['Sugar', 'Suger', 'Sugr', 'Shakkar', 'शक्कर', 'चीनी', 'ਚੀਨੀ', 'ખાંડ']) {
      assert.equal(resolve(spelling), 'sugar', `"${spelling}" should resolve to sugar`);
    }
  });

  it('maps Atta to Wheat Flour', () => {
    assert.equal(resolve('Atta'), 'wheat-flour');
    assert.equal(resolve('आटा'), 'wheat-flour');
  });

  it('strips the quantity before looking the product up', () => {
    assert.equal(resolve('शक्कर 2kg'), 'sugar');
    assert.equal(resolve('आधा किलो दाल'), 'toor-dal');
  });

  it('ranks an exact vernacular match above a token match', () => {
    const normalized = normalizer.normalize(line('शक्कर'), (partial) => index.match(partial));
    const [best] = normalized.aliasHits;
    assert.equal(best?.matchType, 'exact');
    assert.equal(best?.weight, 1);
  });

  it('returns nothing for a product that is not in the catalog', () => {
    assert.equal(resolve('quantum widget'), null);
  });
});
