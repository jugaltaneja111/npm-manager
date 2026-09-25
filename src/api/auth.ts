import { z } from 'zod';

import { TwoFactorRequiredError } from './errors';
import { request } from './http';
import { healthSchema, loginResponseSchema, tokenSchema, type TokenResponse } from './schemas';

export function getHealth(baseUrl: string) {
  return request({ baseUrl, path: '/', schema: healthSchema, timeoutMs: 8_000 });
}

/** `POST /tokens`. Throws TwoFactorRequiredError when the account has 2FA enabled. */
export async function login(
  baseUrl: string,
  identity: string,
  secret: string,
): Promise<TokenResponse> {
  const res = await request({
    baseUrl,
    path: '/tokens',
    method: 'POST',
    body: { identity: identity.trim(), secret },
    schema: loginResponseSchema,
  });
  if ('requires_2fa' in res) throw new TwoFactorRequiredError(res.challenge_token);
  return res;
}

/** `POST /tokens/2fa` with the challenge from `login` and the TOTP or backup code. */
export function verifyTwoFactor(baseUrl: string, challengeToken: string, code: string) {
  return request({
    baseUrl,
    path: '/tokens/2fa',
    method: 'POST',
    body: { challenge_token: challengeToken, code: code.trim() },
    schema: tokenSchema,
  });
}

/** `GET /tokens`: exchanges a still-valid token for a fresh one. */
export function refreshToken(baseUrl: string, token: string) {
  return request({ baseUrl, path: '/tokens', token, schema: tokenSchema });
}

export const versionString = (h: z.infer<typeof healthSchema>) =>
  `${h.version.major}.${h.version.minor}.${h.version.revision}`;
