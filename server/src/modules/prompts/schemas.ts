/**
 * Response schemas handed to Gemini's structured-output mode.
 *
 * These use the OpenAPI subset Gemini accepts (upper-case type names). Pairing
 * `responseSchema` with `responseMimeType: 'application/json'` is what turns
 * "please return JSON" from a polite request into a decoding constraint, and
 * it is the single biggest reliability win in the whole integration.
 */

export const VISION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    lines: {
      type: 'ARRAY',
      description: 'One entry per handwritten line, in reading order (top to bottom).',
      items: {
        type: 'OBJECT',
        properties: {
          text: { type: 'STRING', description: 'Verbatim transcription in the original script.' },
          language: { type: 'STRING', description: 'Language or script of this line, e.g. Hindi, English, Punjabi.' },
          confidence: { type: 'NUMBER', description: 'Legibility confidence between 0 and 1.' },
          ambiguities: {
            type: 'ARRAY',
            description: 'Characters or words that could not be read with certainty.',
            items: { type: 'STRING' },
          },
        },
        required: ['text', 'language', 'confidence'],
      },
    },
    detected_languages: { type: 'ARRAY', items: { type: 'STRING' } },
    overall_confidence: { type: 'NUMBER' },
    notes: {
      type: 'ARRAY',
      description: 'Image-quality observations: smudges, overlap, torn paper, cropping.',
      items: { type: 'STRING' },
    },
  },
  required: ['lines', 'detected_languages', 'overall_confidence'],
} as const;

export const REASONING_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    decisions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          line_index: { type: 'INTEGER', description: 'The line_index given in the input. Echo it exactly.' },
          product_id: {
            type: 'STRING',
            description: 'id of the chosen candidate, or the empty string when none of them is correct.',
          },
          product: { type: 'STRING', description: 'canonical_name of the chosen candidate. Empty string if none.' },
          quantity: { type: 'NUMBER', description: 'Numeric quantity, or 0 when absent.' },
          unit: { type: 'STRING', description: 'Unit symbol such as kg, g, L, ml, pc, pkt. Empty string if absent.' },
          confidence: { type: 'NUMBER', description: 'Your confidence in this selection, 0 to 1.' },
          reason: { type: 'STRING', description: 'One sentence citing the evidence you used.' },
          alternatives: {
            type: 'ARRAY',
            description: 'Up to two runner-up candidates, most likely first.',
            items: {
              type: 'OBJECT',
              properties: {
                product_id: { type: 'STRING' },
                product: { type: 'STRING' },
                confidence: { type: 'NUMBER' },
              },
              required: ['product_id', 'product', 'confidence'],
            },
          },
        },
        required: ['line_index', 'product_id', 'product', 'confidence', 'reason'],
      },
    },
  },
  required: ['decisions'],
} as const;
