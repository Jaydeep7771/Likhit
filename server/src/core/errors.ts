/**
 * Typed error taxonomy. Routes map these onto HTTP status codes in one place,
 * so no module needs to know it is being used behind HTTP.
 */
export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'PAYLOAD_TOO_LARGE'
  | 'VISION_FAILED'
  | 'REASONING_FAILED'
  | 'EMBEDDING_FAILED'
  | 'RETRIEVAL_FAILED'
  | 'REPOSITORY_FAILED'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_ERROR'
  | 'PARSE_FAILED'
  | 'INTERNAL';

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  UNSUPPORTED_MEDIA_TYPE: 415,
  PAYLOAD_TOO_LARGE: 413,
  VISION_FAILED: 502,
  REASONING_FAILED: 502,
  EMBEDDING_FAILED: 502,
  RETRIEVAL_FAILED: 500,
  REPOSITORY_FAILED: 500,
  UPSTREAM_TIMEOUT: 504,
  UPSTREAM_ERROR: 502,
  PARSE_FAILED: 502,
  INTERNAL: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS[code];
    this.details = details ?? null;
  }

  static from(error: unknown, fallbackCode: ErrorCode = 'INTERNAL'): AppError {
    if (error instanceof AppError) return error;
    if (error instanceof Error) return new AppError(fallbackCode, error.message, { cause: error.name });
    return new AppError(fallbackCode, String(error));
  }

  toJSON() {
    return { error: { code: this.code, message: this.message, details: this.details } };
  }
}
