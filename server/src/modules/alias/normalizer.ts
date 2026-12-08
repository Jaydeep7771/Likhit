/**
 * Stage 2 of the pipeline: turn one raw handwritten line into a structured,
 * searchable query.
 *
 *   "शक्कर 2kg"  ->  productText "शक्कर", transliterated "shakkar",
 *                     normalized "shakkar", quantity {2, kg}
 *   "Atta 5 kg"  ->  normalized "atta" (alias dictionary maps -> Wheat Flour)
 *
 * Every transformation appends to `appliedRules` so the debug panel can show
 * exactly how the search key was derived.
 */
import type { AliasHit, ExtractedLine, NormalizedLine } from '../../types/domain.js';
import { parseQuantity } from './quantity.js';
import { detectScript, transliterate } from './transliterate.js';

/** Noise humans add to list items that carries no product meaning. */
const LIST_NOISE = /^(?:[-*\u2022\u2023\u25E6\u2043\u2219+>]|\d+[.)])\s*/;
const TRAILING_NOISE = /[\s.,;:!?\-\u2013\u2014]+$/;

/**
 * Lowercase, strip diacritics, drop punctuation, collapse whitespace.
 * This is THE canonical search key - the alias index, BM25 tokenisation and
 * the fuzzy matchers all consume strings produced by this one function, which
 * is what keeps scores comparable across retrievers.
 */
export function normalizeKey(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '') // combining diacritics
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Space-free variant, so "wheat flour" also matches "wheatflour". */
export function compactKey(input: string): string {
  return normalizeKey(input).replace(/\s+/g, '');
}

export function tokenize(input: string): string[] {
  return normalizeKey(input)
    .split(' ')
    .filter((token) => token.length > 0);
}

export interface INormalizer {
  /** `aliasResolver` is injected so the normalizer never imports the catalog. */
  normalize(line: ExtractedLine, aliasResolver?: (line: Omit<NormalizedLine, 'aliasHits'>) => AliasHit[]): NormalizedLine;
}

export class LineNormalizer implements INormalizer {
  normalize(
    line: ExtractedLine,
    aliasResolver?: (line: Omit<NormalizedLine, 'aliasHits'>) => AliasHit[],
  ): NormalizedLine {
    const appliedRules: string[] = [];
    let working = line.text ?? '';

    const script = detectScript(working);
    if (script) appliedRules.push(`detected script: ${script}`);

    // 1. Strip list bullets / numbering ("1.", "-", "*").
    const deNoised = working.replace(LIST_NOISE, '').replace(TRAILING_NOISE, '');
    if (deNoised !== working) appliedRules.push('stripped list markers');
    working = deNoised;

    // 2. Pull out quantity + unit, keeping the remainder as the product text.
    const quantityResult = parseQuantity(working);
    appliedRules.push(...quantityResult.rules);

    const productText = (quantityResult.remainder || working).replace(TRAILING_NOISE, '').trim();

    // 3. Indic -> Latin, so lexical signals can reach Latin aliases.
    const transliterated = transliterate(productText);
    if (transliterated !== productText) {
      appliedRules.push(`transliterated -> "${transliterated}"`);
    }

    // 4. Canonical search key. Prefer the transliteration when the original was
    //    non-Latin, because the catalog's lexical fields are Latin.
    const latinSource = script ? transliterated : productText;
    const normalized = normalizeKey(latinSource);
    appliedRules.push(`search key: "${normalized}"`);

    const partial: Omit<NormalizedLine, 'aliasHits'> = {
      index: line.index,
      original: line.text,
      language: line.language,
      productText,
      transliterated,
      normalized,
      tokens: tokenize(latinSource),
      quantity: {
        quantity: quantityResult.quantity,
        unit: quantityResult.unit,
        rawToken: quantityResult.rawToken,
      },
      appliedRules,
    };

    // 5. Alias dictionary lookup (injected; may be absent in unit tests).
    const aliasHits = aliasResolver ? aliasResolver(partial) : [];
    if (aliasHits.length > 0) {
      appliedRules.push(
        `alias dictionary: ${aliasHits.length} hit(s), best -> ${aliasHits[0]?.canonicalName ?? '-'}`,
      );
    } else {
      appliedRules.push('alias dictionary: no direct hit');
    }

    return { ...partial, aliasHits };
  }
}
