import type { AppErrorShape } from './types/domain.js';

export type ErrorCode =
  | 'AUTH_REQUIRED' | 'ACCOUNT_NOT_FOUND' | 'ACCOUNT_DISABLED' | 'PERMISSION_DENIED'
  | 'INVALID_QUERY' | 'MESSAGE_NOT_FOUND' | 'THREAD_NOT_FOUND' | 'ATTACHMENT_NOT_FOUND'
  | 'GOOGLE_RATE_LIMIT' | 'GOOGLE_API_ERROR' | 'TOKEN_REVOKED' | 'DESTRUCTIVE_ACTION_BLOCKED'
  | 'VALIDATION_ERROR' | 'ROUTINE_NOT_FOUND' | 'DRAFT_NOT_FOUND' | 'ACCOUNT_LIMIT_REACHED'
  | 'OAUTH_STATE_INVALID' | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly retryable = false,
    public readonly details?: Record<string, unknown>,
    options?: { cause?: unknown }
  ) { super(message, options); this.name = 'AppError'; }
  toJSON(): AppErrorShape { return { code: this.code, message: this.message, retryable: this.retryable, ...(this.details ? { details: this.details } : {}) }; }
}

export function asAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const e = error as { message?: string; code?: string | number; response?: { status?: number; data?: unknown } };
  const status = e?.response?.status;
  const message = e?.message || 'Internal error';
  if (status === 404) return new AppError('MESSAGE_NOT_FOUND', message, false, undefined, { cause: error });
  if (status === 429) return new AppError('GOOGLE_RATE_LIMIT', 'Google API rate limit reached', true, undefined, { cause: error });
  if (status === 401 || /invalid_grant|invalid credentials|unauthorized/i.test(message)) return new AppError('TOKEN_REVOKED', 'Google authorization is no longer valid; reconnect this account.', false, undefined, { cause: error });
  if (status && status >= 400) return new AppError('GOOGLE_API_ERROR', 'Google API request failed', status >= 500, { status }, { cause: error });
  return new AppError('INTERNAL_ERROR', message, false, undefined, { cause: error });
}

export function publicError(error: unknown): AppErrorShape { return asAppError(error).toJSON(); }
