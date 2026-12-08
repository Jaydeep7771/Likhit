/**
 * Rule-based Indic -> Latin transliteration.
 *
 * Purpose: give the lexical signals (fuzzy / edit distance / BM25) something to
 * work with when a handwritten line is in Devanagari or Gurmukhi but the
 * catalog alias we need to reach is Latin. It is deliberately NOT a scholarly
 * ISO-15919 implementation - it targets the loose, phonetic spellings Indian
 * shoppers actually write ("shakkar", "cheeni", "atta").
 *
 * Exact alias matching remains the primary path; this is the safety net for
 * spellings nobody thought to seed.
 *
 * To add a script: add a table and register it in `SCRIPTS`. Nothing else
 * in the codebase needs to change.
 */

interface ScriptTable {
  name: string;
  /** Unicode range test. */
  test: RegExp;
  consonants: Record<string, string>;
  vowels: Record<string, string>;
  /** Dependent vowel signs (matras). */
  matras: Record<string, string>;
  /** Vowel-killer (halant / virama). */
  virama: string;
  /** Nasal marks rendered as a trailing 'n'. */
  nasals: string[];
  digits: Record<string, string>;
}

const DEVANAGARI: ScriptTable = {
  name: 'Devanagari',
  test: /[\u0900-\u097F]/,
  consonants: {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
    'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
    'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
    'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'ळ': 'l',
    'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
    'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
  },
  vowels: {
    'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
    'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  },
  matras: {
    'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
    'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ः': 'h',
  },
  virama: '्',
  nasals: ['ं', 'ँ'],
  digits: { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' },
};

const GURMUKHI: ScriptTable = {
  name: 'Gurmukhi',
  test: /[\u0A00-\u0A7F]/,
  consonants: {
    'ਕ': 'k', 'ਖ': 'kh', 'ਗ': 'g', 'ਘ': 'gh', 'ਙ': 'ng',
    'ਚ': 'ch', 'ਛ': 'chh', 'ਜ': 'j', 'ਝ': 'jh', 'ਞ': 'ny',
    'ਟ': 't', 'ਠ': 'th', 'ਡ': 'd', 'ਢ': 'dh', 'ਣ': 'n',
    'ਤ': 't', 'ਥ': 'th', 'ਦ': 'd', 'ਧ': 'dh', 'ਨ': 'n',
    'ਪ': 'p', 'ਫ': 'ph', 'ਬ': 'b', 'ਭ': 'bh', 'ਮ': 'm',
    'ਯ': 'y', 'ਰ': 'r', 'ਲ': 'l', 'ਵ': 'v', 'ੜ': 'r', 'ਸ': 's', 'ਹ': 'h',
    'ਸ਼': 'sh', 'ਜ਼': 'z', 'ਖ਼': 'kh', 'ਗ਼': 'g', 'ਫ਼': 'f', 'ਲ਼': 'l',
  },
  vowels: {
    'ਅ': 'a', 'ਆ': 'aa', 'ਇ': 'i', 'ਈ': 'ee', 'ਉ': 'u', 'ਊ': 'oo',
    'ਏ': 'e', 'ਐ': 'ai', 'ਓ': 'o', 'ਔ': 'au',
  },
  matras: {
    'ਾ': 'aa', 'ਿ': 'i', 'ੀ': 'ee', 'ੁ': 'u', 'ੂ': 'oo',
    'ੇ': 'e', 'ੈ': 'ai', 'ੋ': 'o', 'ੌ': 'au',
  },
  virama: '੍',
  nasals: ['ੰ', 'ਂ'],
  digits: { '੦': '0', '੧': '1', '੨': '2', '੩': '3', '੪': '4', '੫': '5', '੬': '6', '੭': '7', '੮': '8', '੯': '9' },
};

const GUJARATI: ScriptTable = {
  name: 'Gujarati',
  test: /[\u0A80-\u0AFF]/,
  consonants: {
    'ક': 'k', 'ખ': 'kh', 'ગ': 'g', 'ઘ': 'gh', 'ઙ': 'ng',
    'ચ': 'ch', 'છ': 'chh', 'જ': 'j', 'ઝ': 'jh', 'ઞ': 'ny',
    'ટ': 't', 'ઠ': 'th', 'ડ': 'd', 'ઢ': 'dh', 'ણ': 'n',
    'ત': 't', 'થ': 'th', 'દ': 'd', 'ધ': 'dh', 'ન': 'n',
    'પ': 'p', 'ફ': 'ph', 'બ': 'b', 'ભ': 'bh', 'મ': 'm',
    'ય': 'y', 'ર': 'r', 'લ': 'l', 'વ': 'v', 'ળ': 'l',
    'શ': 'sh', 'ષ': 'sh', 'સ': 's', 'હ': 'h',
  },
  vowels: {
    'અ': 'a', 'આ': 'aa', 'ઇ': 'i', 'ઈ': 'ee', 'ઉ': 'u', 'ઊ': 'oo',
    'એ': 'e', 'ઐ': 'ai', 'ઓ': 'o', 'ઔ': 'au',
  },
  matras: {
    'ા': 'aa', 'િ': 'i', 'ી': 'ee', 'ુ': 'u', 'ૂ': 'oo',
    'ે': 'e', 'ૈ': 'ai', 'ો': 'o', 'ૌ': 'au',
  },
  virama: '્',
  nasals: ['ં', 'ઁ'],
  digits: { '૦': '0', '૧': '1', '૨': '2', '૩': '3', '૪': '4', '૫': '5', '૬': '6', '૭': '7', '૮': '8', '૯': '9' },
};

const BENGALI: ScriptTable = {
  name: 'Bengali',
  test: /[\u0980-\u09FF]/,
  consonants: {
    'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng',
    'চ': 'ch', 'ছ': 'chh', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'ny',
    'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
    'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
    'প': 'p', 'ফ': 'ph', 'ব': 'b', 'ভ': 'bh', 'ম': 'm',
    'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh', 'স': 's', 'হ': 'h',
  },
  vowels: {
    'অ': 'a', 'আ': 'aa', 'ই': 'i', 'ঈ': 'ee', 'উ': 'u', 'ঊ': 'oo',
    'এ': 'e', 'ঐ': 'ai', 'ও': 'o', 'ঔ': 'au',
  },
  matras: {
    'া': 'aa', 'ি': 'i', 'ী': 'ee', 'ু': 'u', 'ূ': 'oo',
    'ে': 'e', 'ৈ': 'ai', 'ো': 'o', 'ৌ': 'au',
  },
  virama: '্',
  nasals: ['ং', 'ঁ'],
  digits: { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' },
};

const SCRIPTS: ScriptTable[] = [DEVANAGARI, GURMUKHI, GUJARATI, BENGALI];

/** Detects the dominant Indic script in a string, or null for Latin/other. */
export function detectScript(input: string): string | null {
  for (const script of SCRIPTS) {
    if (script.test.test(input)) return script.name;
  }
  return null;
}

/** Maps Indic digits (२, ੨, ૨, ২) to ASCII digits across all known scripts. */
export function normalizeDigits(input: string): string {
  let output = '';
  for (const char of input) {
    let mapped = char;
    for (const script of SCRIPTS) {
      const digit = script.digits[char];
      if (digit) {
        mapped = digit;
        break;
      }
    }
    output += mapped;
  }
  return output;
}

function transliterateWithTable(input: string, table: ScriptTable): string {
  const chars = [...input];
  let output = '';

  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i] as string;

    // Handle nukta-composed pairs (क + ़ = क़) that arrive decomposed.
    const pair = char + (chars[i + 1] ?? '');
    if (table.consonants[pair]) {
      output += table.consonants[pair];
      i += 1;
      output += readVowel(chars, i, table, (skip) => (i += skip));
      continue;
    }

    const consonant = table.consonants[char];
    if (consonant) {
      output += consonant;
      output += readVowel(chars, i, table, (skip) => (i += skip));
      continue;
    }

    const vowel = table.vowels[char];
    if (vowel) {
      output += vowel;
      continue;
    }

    const matra = table.matras[char];
    if (matra) {
      output += matra;
      continue;
    }

    if (table.nasals.includes(char)) {
      output += 'n';
      continue;
    }

    if (char === table.virama) continue;

    output += char;
  }

  return output;
}

/**
 * After a consonant, decide which vowel sound follows: an explicit matra, a
 * suppressed vowel (virama), a nasal, or the implicit inherent 'a'.
 */
function readVowel(
  chars: readonly string[],
  consonantIndex: number,
  table: ScriptTable,
  advance: (skip: number) => void,
): string {
  const next = chars[consonantIndex + 1];
  if (next === undefined) return 'a';

  if (next === table.virama) {
    advance(1);
    return '';
  }

  const matra = table.matras[next];
  if (matra) {
    advance(1);
    return matra;
  }

  if (table.nasals.includes(next)) {
    advance(1);
    return 'an';
  }

  return 'a';
}

/**
 * Schwa deletion: Hindi drops the word-final inherent 'a' in speech and in the
 * way people romanise ("shakkara" is written "shakkar"). Applied per word and
 * only when it leaves a pronounceable stem.
 */
function dropFinalSchwa(text: string): string {
  return text
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s+$/.test(part)) return part;
      if (part.length > 3 && part.endsWith('a') && !part.endsWith('aa')) return part.slice(0, -1);
      return part;
    })
    .join('');
}

/**
 * Transliterates any supported Indic script to loose phonetic Latin.
 * Latin input is returned unchanged (minus Indic digit mapping).
 */
export function transliterate(input: string): string {
  if (!input) return '';
  let output = normalizeDigits(input);

  for (const script of SCRIPTS) {
    if (script.test.test(output)) {
      output = transliterateWithTable(output, script);
    }
  }

  return dropFinalSchwa(output);
}

export const SUPPORTED_SCRIPTS = SCRIPTS.map((s) => s.name);
