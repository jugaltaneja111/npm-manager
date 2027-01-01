import { passwordKey, tokenKey, type SecretStore } from '@/storage/secrets';

import { login, refreshToken } from './auth';
import { ApiError } from './errors';
import { request, type RequestOptions } from './http';
import type { TokenResponse } from './schemas';

export type ServerAuth = { id: string; baseUrl: string; identity: string };

/** Refresh a token this long before it expires (NPM tokens last 1 day). */
const REFRESH_MARGIN_MS = 60 * 60 * 1000;
/** Treat a token as unusable this close to expiry. */
const EXPIRY_SKEW_MS = 60 * 1000;

type CallOptions<T> = Omit<RequestOptions<T>, 'baseUrl' | 'token'>;

/**
 * Owns the token for one server: loads it from the secret store, refreshes it before it expires,
 * and falls back to logging in again with the saved email and password. The user never handles tokens.
 * May throw TwoFactorRequiredError; the UI then calls `verifyTwoFactor` and `saveToken`.
 */
export class NpmSession {
  private cached: TokenResponse | null | undefined;
  private pending: Promise<string> | null = null;
  private reauth: Promise<string> | null = null;

  constructor(
    readonly server: ServerAuth,
    private readonly store: SecretStore,
    private readonly now: () => number = Date.now,
  ) {}

  async call<T>(opts: CallOptions<T>): Promise<T> {
    const token = await this.getToken();
    try {
      return await request({ ...opts, baseUrl: this.server.baseUrl, token });
    } catch (err) {
      // Token rejected despite looking valid: log in once more. NPM answers an expired token with an
      // auth 400 (request not executed, safe to retry any method), and a token it cannot verify
      // (tampered, or NPM reinstalled with new keys) with a bare 500 "Internal Error". Certbot 500s
      // carry a specific reason, so they are not treated as auth. Writes are never retried on 500.
      const method = opts.method ?? 'GET';
      const unverifiableToken =
        err instanceof ApiError &&
        err.status === 500 &&
        err.message === 'Internal Error' &&
        method === 'GET';
      if (err instanceof ApiError && (err.kind === 'auth' || unverifiableToken)) {
        const fresh = await this.reauthenticate(token);
        return request({ ...opts, baseUrl: this.server.baseUrl, token: fresh });
      }
      throw err;
    }
  }

  getToken(): Promise<string> {
    // Collapse concurrent callers (the dashboard fires several queries at once) into one login.
    this.pending ??= this.obtainToken().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  async saveToken(token: TokenResponse) {
    this.cached = token;
    await this.store.set(tokenKey(this.server.id), JSON.stringify(token));
  }

  async clearToken() {
    this.cached = null;
    await this.store.delete(tokenKey(this.server.id));
  }

  /**
   * One re-login shared by every request that saw the same rejected token. Concurrent 400s wait
   * for that login instead of each sending the password (NPM 2.17 rate-limits failed logins).
   */
  private reauthenticate(failedToken: string): Promise<string> {
    this.reauth ??= (async () => {
      const current = await this.loadToken();
      if (current?.token && current.token !== failedToken) return current.token;
      await this.clearToken();
      return this.getToken();
    })().finally(() => {
      this.reauth = null;
    });
    return this.reauth;
  }

  private async obtainToken(): Promise<string> {
    const current = await this.loadToken();
    if (current) {
      const msLeft = Date.parse(current.expires) - this.now();
      if (msLeft > REFRESH_MARGIN_MS) return current.token;
      if (msLeft > EXPIRY_SKEW_MS) {
        try {
          const refreshed = await refreshToken(this.server.baseUrl, current.token);
          await this.saveToken(refreshed);
          return refreshed.token;
        } catch (err) {
          // Unreachable server: don't burn the password on a login that will fail the same way.
          if (err instanceof ApiError && (err.kind === 'network' || err.kind === 'timeout'))
            throw err;
        }
      }
    }
    return this.loginWithSavedPassword();
  }

  private async loginWithSavedPassword(): Promise<string> {
    const password = await this.store.get(passwordKey(this.server.id));
    if (!password) {
      throw new ApiError('auth', 'No password saved for this server. Edit the server to add it.');
    }
    const token = await login(this.server.baseUrl, this.server.identity, password);
    await this.saveToken(token);
    return token.token;
  }

  private async loadToken(): Promise<TokenResponse | null> {
    if (this.cached !== undefined) return this.cached;
    const raw = await this.store.get(tokenKey(this.server.id));
    try {
      const parsed = raw ? (JSON.parse(raw) as TokenResponse) : null;
      this.cached = parsed?.token && parsed.expires ? parsed : null;
    } catch {
      this.cached = null;
    }
    return this.cached;
  }
}

const sessions = new Map<string, NpmSession>();

/** One session per server config; a changed address or email gets a fresh session. */
export function getSession(server: ServerAuth, store: SecretStore): NpmSession {
  const key = `${server.id}|${server.baseUrl}|${server.identity}`;
  let session = sessions.get(key);
  if (!session) {
    for (const k of sessions.keys()) if (k.startsWith(`${server.id}|`)) sessions.delete(k);
    session = new NpmSession(server, store);
    sessions.set(key, session);
  }
  return session;
}

export function forgetSession(serverId: string) {
  for (const k of sessions.keys()) if (k.startsWith(`${serverId}|`)) sessions.delete(k);
}
