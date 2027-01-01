import { z } from 'zod';

import { ApiError, TwoFactorRequiredError } from '@/api/errors';
import { NpmSession } from '@/api/session';
import { memoryStore, passwordKey, tokenKey } from '@/storage/secrets';

import { mockFetch, npmError } from './test-utils';

const NOW = Date.parse('2026-09-25T12:00:00Z');
const HOUR = 3600_000;
const server = { id: 's1', baseUrl: 'http://192.168.0.19:8181', identity: 'me@example.com' };
const iso = (ms: number) => new Date(ms).toISOString();
const tokenJson = (token: string, expiresMs: number) =>
  JSON.stringify({ token, expires: iso(expiresMs) });

const listCall = (session: NpmSession) =>
  session.call({ path: '/nginx/proxy-hosts', schema: z.array(z.unknown()) });

function setup(stored: Record<string, string> = {}) {
  const store = memoryStore({ [passwordKey('s1')]: 'pw', ...stored });
  const session = new NpmSession(server, store, () => NOW);
  return { store, session };
}

const loginOk = { body: { token: 'fresh', expires: iso(NOW + 24 * HOUR) } };

describe('NpmSession', () => {
  it('logs in with the saved email and password when there is no token', async () => {
    const { calls } = mockFetch({
      'POST /tokens': loginOk,
      'GET /nginx/proxy-hosts': { body: [] },
    });
    const { session, store } = setup();
    await listCall(session);
    expect(calls.map((c) => c.key)).toEqual(['POST /tokens', 'GET /nginx/proxy-hosts']);
    expect(calls[0].body).toEqual({ identity: 'me@example.com', secret: 'pw' });
    expect(calls[1].auth).toBe('Bearer fresh');
    expect(JSON.parse((await store.get(tokenKey('s1')))!).token).toBe('fresh');
  });

  it('reuses a stored token that is far from expiry', async () => {
    const { calls } = mockFetch({ 'GET /nginx/proxy-hosts': { body: [] } });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('saved', NOW + 10 * HOUR) });
    await listCall(session);
    expect(calls.map((c) => [c.key, c.auth])).toEqual([['GET /nginx/proxy-hosts', 'Bearer saved']]);
  });

  it('refreshes a token that expires within the hour', async () => {
    const { calls } = mockFetch({
      'GET /tokens': { body: { token: 'refreshed', expires: iso(NOW + 24 * HOUR) } },
      'GET /nginx/proxy-hosts': { body: [] },
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('old', NOW + 20 * 60_000) });
    await listCall(session);
    expect(calls.map((c) => [c.key, c.auth])).toEqual([
      ['GET /tokens', 'Bearer old'],
      ['GET /nginx/proxy-hosts', 'Bearer refreshed'],
    ]);
  });

  it('falls back to login when refresh is rejected, and when the token has expired', async () => {
    const { calls } = mockFetch({
      'GET /tokens': npmError(400, 'Token has expired'),
      'POST /tokens': loginOk,
      'GET /nginx/proxy-hosts': { body: [] },
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('old', NOW + 20 * 60_000) });
    await listCall(session);
    expect(calls.map((c) => c.key)).toEqual([
      'GET /tokens',
      'POST /tokens',
      'GET /nginx/proxy-hosts',
    ]);

    const expired = setup({ [tokenKey('s1')]: tokenJson('dead', NOW - HOUR) });
    const second = mockFetch({ 'POST /tokens': loginOk, 'GET /nginx/proxy-hosts': { body: [] } });
    await listCall(expired.session);
    expect(second.calls.map((c) => c.key)).toEqual(['POST /tokens', 'GET /nginx/proxy-hosts']);
  });

  it('does not attempt login when the server is unreachable during refresh', async () => {
    const { calls } = mockFetch({
      'GET /tokens': { throws: new TypeError('Network request failed') },
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('old', NOW + 20 * 60_000) });
    await expect(listCall(session)).rejects.toMatchObject({ kind: 'network' });
    // The refresh read is retried once (dropped connection), but no login is attempted.
    expect(calls.map((c) => c.key)).toEqual(['GET /tokens', 'GET /tokens']);
  });

  it('re-logs in once and retries after an auth 400', async () => {
    const { calls } = mockFetch({
      'GET /nginx/proxy-hosts': [npmError(400, 'Token has expired'), { body: [] }],
      'POST /tokens': loginOk,
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('revoked', NOW + 10 * HOUR) });
    await expect(listCall(session)).resolves.toEqual([]);
    expect(calls.map((c) => [c.key, c.auth])).toEqual([
      ['GET /nginx/proxy-hosts', 'Bearer revoked'],
      ['POST /tokens', undefined],
      ['GET /nginx/proxy-hosts', 'Bearer fresh'],
    ]);
  });

  it('re-logs in once after a bare 500 Internal Error on a read (unverifiable token)', async () => {
    const { calls } = mockFetch({
      'GET /nginx/proxy-hosts': [npmError(500, 'Internal Error'), { body: [] }],
      'POST /tokens': loginOk,
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('tampered', NOW + 10 * HOUR) });
    await expect(listCall(session)).resolves.toEqual([]);
    expect(calls.map((c) => c.key)).toEqual([
      'GET /nginx/proxy-hosts',
      'POST /tokens',
      'GET /nginx/proxy-hosts',
    ]);
  });

  it('does not treat a 500 with a specific reason as an auth failure', async () => {
    const { calls } = mockFetch({
      'GET /nginx/proxy-hosts': npmError(500, 'nginx: configuration file test failed'),
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('ok', NOW + 10 * HOUR) });
    await expect(listCall(session)).rejects.toMatchObject({ status: 500, kind: 'http' });
    expect(calls.map((c) => c.key)).toEqual(['GET /nginx/proxy-hosts']);
  });

  it('does not treat a 400 that merely mentions token as auth', async () => {
    const { calls } = mockFetch({
      'GET /nginx/proxy-hosts': npmError(400, 'data/token must be a string'),
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('ok', NOW + 10 * HOUR) });
    await expect(listCall(session)).rejects.toMatchObject({ status: 400, kind: 'http' });
    expect(calls.map((c) => c.key)).toEqual(['GET /nginx/proxy-hosts']);
  });

  it('surfaces wrong credentials without looping', async () => {
    const { calls } = mockFetch({ 'POST /tokens': npmError(400, 'Invalid email or password') });
    const { session } = setup();
    await expect(listCall(session)).rejects.toEqual(
      new ApiError('auth', 'Invalid email or password', 400),
    );
    expect(calls).toHaveLength(1);
  });

  it('asks for a saved password when none is stored', async () => {
    mockFetch({});
    const session = new NpmSession(server, memoryStore(), () => NOW);
    await expect(listCall(session)).rejects.toThrow(/No password saved/);
  });

  it('throws TwoFactorRequiredError with the challenge token', async () => {
    mockFetch({ 'POST /tokens': { body: { requires_2fa: true, challenge_token: 'ch' } } });
    const { session } = setup();
    const err = await listCall(session).catch((e) => e);
    expect(err).toBeInstanceOf(TwoFactorRequiredError);
    expect(err.challengeToken).toBe('ch');
  });

  it('shares one re-login between concurrent auth failures', async () => {
    const { calls } = mockFetch({
      'GET /nginx/proxy-hosts': [
        npmError(400, 'Token has expired'),
        npmError(400, 'Token has expired'),
        { body: [] },
      ],
      'POST /tokens': loginOk,
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('revoked', NOW + 10 * HOUR) });
    await Promise.all([listCall(session), listCall(session)]);
    expect(calls.filter((c) => c.key === 'POST /tokens')).toHaveLength(1);
    expect(calls.filter((c) => c.key === 'GET /nginx/proxy-hosts')).toHaveLength(4);
  });

  it('shares one login between concurrent requests', async () => {
    const { calls } = mockFetch({
      'POST /tokens': loginOk,
      'GET /nginx/proxy-hosts': { body: [] },
    });
    const { session } = setup();
    await Promise.all([listCall(session), listCall(session), listCall(session)]);
    expect(calls.filter((c) => c.key === 'POST /tokens')).toHaveLength(1);
  });

  it('never retries a write that failed with 500 (it may have run)', async () => {
    const { calls } = mockFetch({
      'POST /nginx/certificates': npmError(500, 'Internal Error'),
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('ok', NOW + 10 * HOUR) });
    await expect(
      session.call({ path: '/nginx/certificates', method: 'POST', body: {}, schema: z.unknown() }),
    ).rejects.toMatchObject({ status: 500 });
    expect(calls.map((c) => c.key)).toEqual(['POST /nginx/certificates']);
  });

  it('does retry a write rejected for an expired token (it never ran)', async () => {
    const { calls } = mockFetch({
      'PUT /nginx/proxy-hosts/1': [npmError(400, 'Token has expired'), { body: {} }],
      'POST /tokens': loginOk,
    });
    const { session } = setup({ [tokenKey('s1')]: tokenJson('old', NOW + 10 * HOUR) });
    await session.call({
      path: '/nginx/proxy-hosts/1',
      method: 'PUT',
      body: {},
      schema: z.unknown(),
    });
    expect(calls.map((c) => c.key)).toEqual([
      'PUT /nginx/proxy-hosts/1',
      'POST /tokens',
      'PUT /nginx/proxy-hosts/1',
    ]);
  });
});
