/**
 * Dense vector maths - signal #2 of the hybrid scorer.
 *
 * Used for the in-memory repository and for re-scoring; when Postgres is live
 * the heavy lifting happens inside pgvector (`<=>` cosine distance operator)
 * and these helpers only verify/normalise what comes back.
 */

export function dotProduct(a: readonly number[], b: readonly number[]): number {
  const length = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < length; i += 1) sum += (a[i] as number) * (b[i] as number);
  return sum;
}

export function magnitude(vector: readonly number[]): number {
  let sum = 0;
  for (const value of vector) sum += value * value;
  return Math.sqrt(sum);
}

/** Cosine similarity in [-1,1]. Returns 0 for degenerate inputs. */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const denominator = magnitude(a) * magnitude(b);
  if (denominator === 0) return 0;
  return dotProduct(a, b) / denominator;
}

/**
 * Cosine similarity squashed into [0,1] for score blending. Negative cosine
 * means "semantically opposite", which for retrieval purposes is just 0.
 */
export function cosineScore(a: readonly number[], b: readonly number[]): number {
  return Math.max(0, Math.min(1, cosineSimilarity(a, b)));
}

/** L2-normalises in place-style (returns a new array). */
export function l2Normalize(vector: readonly number[]): number[] {
  const norm = magnitude(vector);
  if (norm === 0) return [...vector];
  return vector.map((value) => value / norm);
}

/** Serialises a vector into the literal pgvector expects: '[0.1,0.2,...]'. */
export function toPgVectorLiteral(vector: readonly number[]): string {
  return `[${vector.map((v) => (Number.isFinite(v) ? v.toFixed(6) : '0')).join(',')}]`;
}

/** Parses pgvector's text output back into numbers. */
export function fromPgVectorLiteral(literal: string | null | undefined): number[] | null {
  if (!literal) return null;
  const inner = literal.trim().replace(/^\[/, '').replace(/\]$/, '');
  if (!inner) return null;
  const values = inner.split(',').map((part) => Number(part.trim()));
  return values.every((v) => Number.isFinite(v)) ? values : null;
}
