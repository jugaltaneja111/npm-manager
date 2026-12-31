import { z } from 'zod';

import { ApiError, SchemaError } from '@/api/errors';
import { isAuthFailure, readableErrorMessage, request } from '@/api/http';
import { healthSchema } from '@/api/schemas';

import { mockFetch, npmError } from './test-utils';

const baseUrl = 'http://192.168.0.19:8181';
const get = () => request({ baseUrl, path: '/', schema: healthSchema });

describe('request', () => {
  it('parses a valid response', async () => {
    mockFetch({
      'GET /': {
        body: { status: 'OK', setup: true, version: { major: 2, minor: 15, revision: 1 } },
      },
    });
    await expect(get()).resolves.toMatchObject({ version: { minor: 15 } });
  });

  it('repeats a read once when the connection drops (nginx reload), never a write', async () => {
    const { calls } = mockFetch({
      'GET /': [{ throws: new TypeError('other side closed') }, { body: { status: 'OK' } }],
      'POST /tokens': { throws: new TypeError('other side closed') },
    });
    await expect(
      request({ baseUrl: 'http://h:81', path: '/', schema: z.object({ status: z.string() }) }),
    ).resolves.toEqual({ status: 'OK' });
    await expect(
      request({
        baseUrl: 'http://h:81',
        path: '/tokens',
        method: 'POST',
        body: {},
        schema: z.any(),
      }),
    ).rejects.toMatchObject({ kind: 'network' });
    expect(calls.map((c) => c.key)).toEqual(['GET /', 'GET /', 'POST /tokens']);
  });

  it('maps fetch failures to a readable network error', async () => {
    mockFetch({ 'GET /': { throws: new TypeError('Network request failed') } });
    await expect(get()).rejects.toMatchObject({
      kind: 'network',
      message: expect.stringContaining("Can't reach 192.168.0.19:8181"),
    });
  });

  it('explains a non-JSON reply (wrong port)', async () => {
    mockFetch({ 'GET /': { raw: '<html>hello</html>' } });
    await expect(get()).rejects.toMatchObject({
      kind: 'http',
      message: expect.stringContaining('admin port'),
    });
  });

  it('uses the NPM error message and classifies auth failures', async () => {
    mockFetch({ 'GET /': npmError(400, 'Invalid email or password') });
    const err = await get().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ kind: 'auth', status: 400, message: 'Invalid email or password' });
  });

  it('throws SchemaError with issue paths when the shape is wrong', async () => {
    mockFetch({ 'GET /': { body: { status: 'OK', setup: 'yes' } } });
    const err = await get().catch((e) => e);
    expect(err).toBeInstanceOf(SchemaError);
    expect(err.issues.join(' ')).toMatch(/setup/);
  });

  it('keeps the timeout running until the body is fully read', async () => {
    jest.useFakeTimers();
    const fetchMock = jest.fn((_input: string, init?: RequestInit) => {
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () =>
          new Promise<string>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
            );
          }),
      } as Response);
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    const pending = request({
      baseUrl,
      path: '/',
      schema: healthSchema,
      timeoutMs: 50,
    });
    await Promise.resolve();
    jest.advanceTimersByTime(60);
    try {
      await expect(pending).rejects.toMatchObject({ kind: 'timeout' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('sends the bearer token', async () => {
    const { calls } = mockFetch({
      'GET /': {
        body: { status: 'OK', setup: true, version: { major: 2, minor: 15, revision: 1 } },
      },
    });
    await request({ baseUrl, path: '/', schema: healthSchema, token: 'abc' });
    expect(calls[0].auth).toBe('Bearer abc');
  });
});

describe('isAuthFailure', () => {
  it.each([
    [400, 'Invalid email or password', true],
    [400, 'Token has expired', true],
    [400, 'Invalid verification code', true],
    [401, 'whatever', true],
    [400, "data must have required property 'forward_host'", false],
    [400, 'data/token must be a string', false],
    [500, 'Internal Error', false],
    [403, 'Permission Denied', false],
  ])('%i %s -> %p', (status, message, expected) => {
    expect(isAuthFailure(status, message)).toBe(expected);
  });
});

describe('readableErrorMessage', () => {
  it('extracts certbot output from a generic Internal Error', () => {
    expect(
      readableErrorMessage('Internal Error', [
        'Error: Saving debug log to /data/logs/letsencrypt.log',
        'Unable to register an account with ACME server. The ACME server believes admin@npm-test.local is an invalid email address.',
        'Ask for help or search for solutions at https://community.letsencrypt.org.',
        '',
      ]),
    ).toBe(
      'Unable to register an account with ACME server. The ACME server believes admin@npm-test.local is an invalid email address.',
    );
  });

  it('keeps specific messages and plain Internal Errors as they are', () => {
    expect(readableErrorMessage('Host is already enabled', ['x'])).toBe('Host is already enabled');
    expect(readableErrorMessage('Internal Error', undefined)).toBe('Internal Error');
    expect(readableErrorMessage('Internal Error', ['    at foo (bar.js:1:1)'])).toBe(
      'Internal Error',
    );
  });
});
