/**
 * Quantity + unit extraction.
 *
 * Handwritten Indian grocery lists encode quantity in at least five ways:
 *   "2kg"  "2 किलो"  "आधा किलो" (half kg)  "1/2 kg"  "दो पैकेट" (two packets)
 * plus bare counts ("Oil 1"). All of them end up as {quantity, unit, rawToken}.
 *
 * Returning `rawToken` matters: the debug panel shows exactly which substring
 * produced the number, which is how you diagnose a bad parse in one glance.
 */
import { normalizeDigits } from './transliterate.js';

/** Canonical unit -> every spelling we accept for it. */
const UNIT_LEXICON: Record<string, string[]> = {
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kilogramme', 'किलो', 'किग्रा', 'किलो', 'ਕਿਲੋ', 'કિલો', 'কেজি'],
  g: ['g', 'gm', 'gms', 'gram', 'grams', 'ग्राम', 'ਗ੍ਰਾਮ', 'ગ્રામ', 'গ্রাম'],
  L: ['l', 'lt', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters', 'लीटर', 'लिटर', 'ਲੀਟਰ', 'લિટર', 'লিটার'],
  ml: ['ml', 'mls', 'millilitre', 'milliliter', 'मिली', 'मिलीलीटर', 'ਮਿਲੀ', 'મિલી'],
  pkt: ['pkt', 'pkts', 'packet', 'packets', 'pack', 'packs', 'पैकेट', 'पैकिट', 'ਪੈਕਟ', 'પેકેટ', 'প্যাকেট'],
  pc: ['pc', 'pcs', 'piece', 'pieces', 'no', 'nos', 'नग', 'पीस', 'अदद', 'ਪੀਸ', 'નંગ'],
  dozen: ['dozen', 'dz', 'dozn', 'दर्जन', 'ਦਰਜਨ', 'ડઝન'],
  bottle: ['bottle', 'bottles', 'btl', 'बोतल', 'ਬੋਤਲ', 'બોટલ'],
  bag: ['bag', 'bags', 'बोरी', 'थैली', 'ਬੋਰੀ'],
  tin: ['tin', 'tins', 'can', 'cans', 'डिब्बा', 'टिन', 'ਡੱਬਾ'],
  bundle: ['bundle', 'bundles', 'gaddi', 'गड्डी', 'गुच्छा'],
};

/** Reverse lookup built once: spelling -> canonical unit. */
const UNIT_LOOKUP = new Map<string, string>();
for (const [canonical, spellings] of Object.entries(UNIT_LEXICON)) {
  UNIT_LOOKUP.set(canonical.toLowerCase(), canonical);
  for (const spelling of spellings) UNIT_LOOKUP.set(spelling.toLowerCase(), canonical);
}

/** Vernacular fraction words that carry their own magnitude. */
const FRACTION_WORDS: Record<string, number> = {
  'आधा': 0.5, 'आधी': 0.5, 'adha': 0.5, 'aadha': 0.5, 'half': 0.5, 'ਅੱਧਾ': 0.5,
  'पाव': 0.25, 'paav': 0.25, 'pav': 0.25, 'quarter': 0.25,
  'डेढ़': 1.5, 'डेढ': 1.5, 'dedh': 1.5, 'derh': 1.5,
  'सवा': 1.25, 'sawa': 1.25,
  'ढाई': 2.5, 'dhai': 2.5, 'dhaai': 2.5,
};

/** Vernacular cardinals, so "दो किलो" becomes 2 kg. */
const NUMBER_WORDS: Record<string, number> = {
  'एक': 1, 'ek': 1, 'one': 1,
  'दो': 2, 'do': 2, 'two': 2, 'ਦੋ': 2,
  'तीन': 3, 'teen': 3, 'tin': 3, 'three': 3,
  'चार': 4, 'char': 4, 'chaar': 4, 'four': 4,
  'पांच': 5, 'पाँच': 5, 'paanch': 5, 'panch': 5, 'five': 5,
  'छह': 6, 'छे': 6, 'chhah': 6, 'chhe': 6, 'six': 6,
  'सात': 7, 'saat': 7, 'seven': 7,
  'आठ': 8, 'aath': 8, 'eight': 8,
  'नौ': 9, 'nau': 9, 'nine': 9,
  'दस': 10, 'das': 10, 'ten': 10,
};

export interface QuantityParseResult {
  quantity: number | null;
  unit: string | null;
  rawToken: string | null;
  /** Input with the quantity expression removed. */
  remainder: string;
  /** Trace of the rules that fired. */
  rules: string[];
}

/** Resolves a unit spelling to its canonical symbol, or null. */
export function canonicalUnit(token: string | null | undefined): string | null {
  if (!token) return null;
  return UNIT_LOOKUP.get(token.trim().toLowerCase().replace(/[.]/g, '')) ?? null;
}

/**
 * Extracts the first quantity expression from a line.
 *
 * Order matters: digit+unit is checked before bare digits so that "500g" is
 * not read as "500 of unknown unit", and fraction words are checked before
 * cardinals so "डेढ़ किलो" does not collide with "दो".
 */
export function parseQuantity(input: string): QuantityParseResult {
  const rules: string[] = [];
  const asciiDigits = normalizeDigits(input);
  if (asciiDigits !== input) rules.push('indic-digits-normalised');

  // Unicode-aware token class: Latin letters plus the four Indic blocks.
  const unitChars = 'A-Za-z\\u0900-\\u097F\\u0A00-\\u0A7F\\u0A80-\\u0AFF\\u0980-\\u09FF';

  // ORDER IS LOAD-BEARING. The fraction pattern must run first: on "1/2 kg"
  // the plain number+unit pattern skips the unmatchable "1/" and happily
  // reads the "2 kg" that follows, turning half a kilo into two kilos.
  const patterns: { regex: RegExp; kind: string }[] = [
    // 1/2 kg | 3 / 4 kg
    { regex: new RegExp(`(\\d+\\s*/\\s*\\d+)\\s*([${unitChars}]{1,12})`, 'u'), kind: 'fraction+unit' },
    // 1.5 kg | 500g | 2kg | 2 किलो
    { regex: new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*([${unitChars}]{1,12})`, 'u'), kind: 'number+unit' },
  ];

  for (const { regex, kind } of patterns) {
    const match = asciiDigits.match(regex);
    if (!match) continue;
    const unit = canonicalUnit(match[2]);
    if (!unit) continue;

    rules.push(`matched ${kind}`);
    return {
      quantity: parseNumeric(match[1] as string),
      unit,
      rawToken: match[0]?.trim() ?? null,
      remainder: stripRange(asciiDigits, match.index ?? 0, (match[0] ?? '').length),
      rules,
    };
  }

  // Fraction / cardinal word followed by a unit: "आधा किलो", "दो पैकेट".
  const wordUnit = new RegExp(`([${unitChars}]+)\\s+([${unitChars}]{1,12})`, 'gu');
  for (const match of asciiDigits.matchAll(wordUnit)) {
    const first = (match[1] ?? '').toLowerCase();
    const magnitude = FRACTION_WORDS[first] ?? NUMBER_WORDS[first];
    const unit = canonicalUnit(match[2]);
    if (magnitude === undefined || !unit) continue;

    rules.push(first in FRACTION_WORDS ? 'matched fraction-word+unit' : 'matched number-word+unit');
    return {
      quantity: magnitude,
      unit,
      rawToken: match[0].trim(),
      remainder: stripRange(asciiDigits, match.index ?? 0, match[0].length),
      rules,
    };
  }

  // Standalone unit with no number: "Oil pkt" -> 1 pkt.
  const bareUnit = asciiDigits.match(new RegExp(`(?:^|\\s)([${unitChars}]{1,12})(?:\\s|$)`, 'u'));
  if (bareUnit && canonicalUnit(bareUnit[1])) {
    rules.push('matched bare-unit (assumed quantity 1)');
    return {
      quantity: 1,
      unit: canonicalUnit(bareUnit[1]),
      rawToken: (bareUnit[1] ?? '').trim(),
      remainder: stripRange(asciiDigits, bareUnit.index ?? 0, (bareUnit[0] ?? '').length),
      rules,
    };
  }

  // Trailing or leading bare number: "Oil 1", "2 Maggi".
  const bareNumber = asciiDigits.match(/(?:^|\s)(\d+(?:[.,]\d+)?)(?:\s|$)/);
  if (bareNumber) {
    rules.push('matched bare-number (unit unknown)');
    return {
      quantity: parseNumeric(bareNumber[1] as string),
      unit: null,
      rawToken: (bareNumber[1] ?? '').trim(),
      remainder: stripRange(asciiDigits, bareNumber.index ?? 0, (bareNumber[0] ?? '').length),
      rules,
    };
  }

  // Fraction word alone: "आधा dudh".
  for (const [word, magnitude] of Object.entries(FRACTION_WORDS)) {
    const index = asciiDigits.toLowerCase().indexOf(word.toLowerCase());
    if (index === -1) continue;
    rules.push('matched fraction-word (unit unknown)');
    return {
      quantity: magnitude,
      unit: null,
      rawToken: word,
      remainder: stripRange(asciiDigits, index, word.length),
      rules,
    };
  }

  rules.push('no quantity found');
  return { quantity: null, unit: null, rawToken: null, remainder: asciiDigits, rules };
}

function parseNumeric(token: string): number | null {
  const cleaned = token.replace(/\s+/g, '');
  if (cleaned.includes('/')) {
    const [numerator, denominator] = cleaned.split('/').map(Number);
    if (!numerator || !denominator) return null;
    return Number((numerator / denominator).toFixed(4));
  }
  const value = Number(cleaned.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

function stripRange(input: string, start: number, length: number): string {
  return `${input.slice(0, start)} ${input.slice(start + length)}`.replace(/\s+/g, ' ').trim();
}

export const KNOWN_UNITS = Object.keys(UNIT_LEXICON);
