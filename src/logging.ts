import { config } from './config/index.js';
const REDACT_KEYS = /token|secret|authorization|cookie|password|code_verifier|raw/i;
function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[DEPTH_LIMIT]';
  if (Array.isArray(value)) return value.slice(0, 50).map(v => sanitize(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = REDACT_KEYS.test(k) ? '[REDACTED]' : sanitize(v, depth + 1);
    return out;
  }
  if (typeof value === 'string' && value.length > 2000) return `${value.slice(0, 2000)}...[truncated]`;
  return value;
}
export function log(level: 'debug'|'info'|'warn'|'error', message: string, fields: Record<string, unknown> = {}): void {
  if (level === 'debug' && !config.debug) return;
  process.stderr.write(`${JSON.stringify({ ts: new Date().toISOString(), level, message, ...sanitize(fields) as object })}\n`);
}
