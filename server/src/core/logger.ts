/**
 * Dependency-free structured logger. Small on purpose: one fewer package to
 * audit, and the interface is narrow enough to swap for pino in production.
 */
import { appConfig } from '../config/index.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  child(scope: string): Logger;
}

function write(level: Exclude<LogLevel, 'silent'>, scope: string, message: string, meta?: Record<string, unknown>) {
  if (ORDER[level] < ORDER[appConfig.logLevel]) return;
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} [${scope}] ${message}`;
  const payload = meta && Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
  const sink = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  sink(line + payload);
}

export function createLogger(scope = 'app'): Logger {
  return {
    debug: (m, meta) => write('debug', scope, m, meta),
    info: (m, meta) => write('info', scope, m, meta),
    warn: (m, meta) => write('warn', scope, m, meta),
    error: (m, meta) => write('error', scope, m, meta),
    child: (child) => createLogger(`${scope}:${child}`),
  };
}

export const logger = createLogger('likhit');
