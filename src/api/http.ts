import type { z } from 'zod';

import { ApiError, SchemaError } from './errors';
import { errorBodySchema } from './schemas';

export const DEFAULT_TIMEOUT_MS = 15_000;

export type RequestOptions<T> = {
  baseUrl: string;
  /** Path under `/api`, e.g. `/nginx/proxy-hosts`. */
  path: string;
  schema: z.ZodType<T>;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string;
  query?: Record<string, string | undefined>;
  timeoutMs?: number;
};

/** Pause before repeating a read that lost its connection. */
export const RELOAD_RETRY_DELAY_MS = 300;

/**
 * Single low-level request to NPM. Never logs headers, tokens or bodies.
 * Throws ApiError (network/timeout/http/auth) or SchemaError.
 */
export async function request<T>(opts: RequestOptions<T>): Promise<T> {
  const { baseUrl, path, schema, method = 'GET', body, token, query } = opts;
  const url = new URL(`${baseUrl}/api${path}`);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, v);

  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const send = () =>
    fetch(url.toString(), {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  try {
    let res: Response;
    try {
      try {
        res = await send();
      } catch (err) {
        // NPM reloads nginx after every host change, which can drop a request in flight (seen on
        // 2.16, ~1% of requests during a reload). Reads are safe to repeat once; writes are not.
        if (method !== 'GET' || controller.signal.aborted) throw err;
        await new Promise((resolve) => setTimeout(resolve, RELOAD_RETRY_DELAY_MS));
        res = await send();
      }
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError(
          'timeout',
          `No response from ${url.host} after ${Math.round(timeoutMs / 1000)}s.`,
        );
      }
      throw new ApiError(
        'network',
        `Can't reach ${url.host}. Check the address and that this device is on the same network.`,
      );
    }

    let text: string;
    try {
      text = await res.text();
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError(
          'timeout',
          `No response from ${url.host} after ${Math.round(timeoutMs / 1000)}s.`,
        );
      }
      throw new ApiError(
        'network',
        `Can't reach ${url.host}. Check the address and that this device is on the same network.`,
      );
    }

    let json: unknown = undefined;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        // A non-JSON reply usually means the address points at something that isn't the NPM admin port.
        throw new ApiError(
          'http',
          res.ok
            ? `${url.host} did not answer like Nginx Proxy Manager. Is this the admin port (usually 81)?`
            : `${url.host} returned HTTP ${res.status}. Is this the NPM admin port (usually 81)?`,
          res.status,
        );
      }
    }

    if (!res.ok) {
      const parsed = errorBodySchema.safeParse(json);
      const message = parsed.success
        ? readableErrorMessage(parsed.data.error.message, parsed.data.debug?.stack)
        : `HTTP ${res.status}`;
      throw new ApiError(isAuthFailure(res.status, message) ? 'auth' : 'http', message, res.status);
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new SchemaError(path, parsed.error);
    return parsed.data;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * NPM 2.15 never sends 401: bad credentials and expired tokens are 400 AuthErrors, see docs/npm-api.md.
 * Match the known auth messages only, so a validation error that happens to mention "token" is not
 * treated as a login failure.
 */
export function isAuthFailure(status: number, message: string): boolean {
  if (status === 401) return true;
  if (status !== 400) return false;
  return /invalid email or password|token has expired|invalid token|token was issued|invalid verification code|jwt (expired|malformed)|not authorised|not authorized/i.test(
    message,
  );
}

/** Lines of certbot/NPM boilerplate that never help the user. */
const NOISE = [/^Error: Saving debug log/i, /^Ask for help or search/i, /^See the logfile/i];

/**
 * For NPM's generic "Internal Error", pull the real reason out of `debug.stack` (certbot output for
 * Let's Encrypt failures). Stack frames ("    at …") are dropped.
 */
export function readableErrorMessage(message: string, stack?: string[]): string {
  if (message !== 'Internal Error' || !stack?.length) return message;
  const lines = stack
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('at ') && !NOISE.some((re) => re.test(l)))
    .map((l) => l.replace(/^Error: /, ''));
  return lines.length ? lines.slice(0, 3).join(' ') : message;
}
