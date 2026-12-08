/** Public surface of the alias + normalization module. */
export { LineNormalizer, normalizeKey, compactKey, tokenize } from './normalizer.js';
export type { INormalizer } from './normalizer.js';
export { AliasIndex } from './aliasIndex.js';
export type { IAliasMatcher } from './aliasIndex.js';
export { transliterate, detectScript, normalizeDigits, SUPPORTED_SCRIPTS } from './transliterate.js';
export { parseQuantity, canonicalUnit, KNOWN_UNITS } from './quantity.js';
export type { QuantityParseResult } from './quantity.js';
