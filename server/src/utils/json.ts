import { AppError } from '../core/errors.js';

/**
 * LLMs still occasionally wrap JSON in prose or a ```json fence even when you
 * ask for raw JSON and set responseMimeType. This extracts the first balanced
 * JSON object/array in a string, so a chatty response degrades to a parse
 * rather than a crash.
 */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) throw new AppError('PARSE_FAILED', 'Model returned an empty response');

  // Fast path: already valid JSON.
  try {
    return JSON.parse(trimmed);
  } catch {
    /* fall through to recovery */
  }

  // Strip markdown fences if present.
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      /* keep going */
    }
  }

  // Scan for the first balanced { } or [ ] block, respecting strings/escapes.
  const start = trimmed.search(/[[{]/);
  if (start === -1) throw new AppError('PARSE_FAILED', 'No JSON found in model response');

  const openChar = trimmed[start] as '{' | '[';
  const closeChar = openChar === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < trimmed.length; i += 1) {
    const char = trimmed[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (char === openChar) depth += 1;
    else if (char === closeChar) {
      depth -= 1;
      if (depth === 0) {
        const slice = trimmed.slice(start, i + 1);
        try {
          return JSON.parse(slice);
        } catch (error) {
          throw new AppError('PARSE_FAILED', `Malformed JSON in model response: ${(error as Error).message}`, {
            slice: slice.slice(0, 500),
          });
        }
      }
    }
  }

  throw new AppError('PARSE_FAILED', 'Unbalanced JSON in model response');
}

/** Clamps a possibly-garbage number into [min,max], with a safe default. */
export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
