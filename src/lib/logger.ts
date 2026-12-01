import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogEntry = {
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
  meta?: unknown;
};

const MAX_ENTRIES = 200;
const SENSITIVE_KEY_RE =
  /pass(word)?|token|secret|authorization|cookie|betakey|recoverycode|challenge|otp/i;
const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const KV_SECRET_RE =
  /(["']?(?:password|newPassword|oldPassword|token|accessToken|refreshToken|secret|secretKey|betaKey|code)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,&}]+)/gi;

const buffer: LogEntry[] = [];

export function redactString(input: string): string {
  return input
    .replace(BEARER_RE, 'Bearer [REDACTED]')
    .replace(JWT_RE, '[REDACTED_JWT]')
    .replace(KV_SECRET_RE, '$1[REDACTED]');
}

export function redactMeta(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactMeta(item, seen));
  }
  if (typeof value === 'object') {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactMeta(entry, seen);
      }
    }
    return out;
  }
  return String(value);
}

function append(level: LogLevel, scope: string, message: string, meta?: unknown) {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    scope: redactString(scope),
    message: redactString(message),
    ...(meta !== undefined ? { meta: redactMeta(meta) } : {}),
  };

  if (buffer.length >= MAX_ENTRIES) {
    buffer.shift();
  }
  buffer.push(entry);
}

function formatEntry(entry: LogEntry): string {
  const base = `[${entry.timestamp}][${entry.level.toUpperCase()}][${entry.scope}] ${entry.message}`;
  if (entry.meta === undefined) return base;
  try {
    return `${base} ${JSON.stringify(entry.meta)}`;
  } catch {
    return base;
  }
}

export const logger = {
  debug(scope: string, message: string, meta?: unknown) {
    append('debug', scope, message, meta);
  },

  info(scope: string, message: string, meta?: unknown) {
    append('info', scope, message, meta);
  },

  warn(scope: string, message: string, meta?: unknown) {
    append('warn', scope, message, meta);
  },

  error(scope: string, message: string, meta?: unknown) {
    append('error', scope, message, meta);
  },

  getEntries(): LogEntry[] {
    return [...buffer];
  },

  clear() {
    buffer.length = 0;
  },

  formatDiagnostics(context?: Record<string, unknown>): string {
    const version = Constants?.expoConfig?.version ?? '1.0.0';
    const header = {
      app: 'DayQuest',
      version,
      platform: Platform.OS,
      timestamp: new Date().toISOString(),
      ...(context ? { context: redactMeta(context) } : {}),
    };
    const recent = buffer.slice(-50).map(formatEntry);
    const lines = [
      `DayQuest Diagnostics`,
      JSON.stringify(header, null, 2),
      `--- Recent Logs (${recent.length}) ---`,
      ...(recent.length > 0 ? recent : ['(no log entries)']),
    ];
    return lines.join('\n');
  },
};
