// Exercises the real API client against the disposable npm-test container (never production).
// Requires: npm run npm-test:up && npm run seed
import { getHealth, login, refreshToken, versionString } from '@/api/auth';
import { listCertificates } from '@/api/certificates';
import { ApiError } from '@/api/errors';
import { HOST_TYPES, listHostSummaries, type HostType } from '@/api/hosts';
import { getHostReport } from '@/api/reports';
import { NpmSession } from '@/api/session';
import { normalizeBaseUrl } from '@/api/url';
import { memoryStore, passwordKey, tokenKey } from '@/storage/secrets';

const baseUrl = normalizeBaseUrl(process.env.TEST_NPM_URL ?? 'http://127.0.0.1:8181')!;
const email = process.env.TEST_NPM_EMAIL ?? '';
const password = process.env.TEST_NPM_PASSWORD ?? '';

if (new URL(baseUrl).port !== '8181') throw new Error(`Refusing to run against ${baseUrl}`);

const newSession = (stored: Record<string, string> = {}) =>
  new NpmSession(
    { id: 'it', baseUrl, identity: email },
    memoryStore({ [passwordKey('it')]: password, ...stored }),
  );

describe('auth against npm-test', () => {
  it('reads the version', async () => {
    expect(versionString(await getHealth(baseUrl))).toMatch(/^2\.16\./);
  });

  it('logs in with email + password and refreshes the token', async () => {
    const token = await login(baseUrl, email, password);
    expect(Date.parse(token.expires)).toBeGreaterThan(Date.now());
    const fresh = await refreshToken(baseUrl, token.token);
    expect(fresh.token).toEqual(expect.any(String));
  });

  it('rejects a wrong password with a readable auth error', async () => {
    const err = await login(baseUrl, email, 'definitely-wrong').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ kind: 'auth', message: 'Invalid email or password' });
  });

  it('reports an unreachable port as a network error', async () => {
    const err = await getHealth('http://127.0.0.1:1').catch((e) => e);
    expect(err).toMatchObject({ kind: 'network' });
  });
});

describe('session against npm-test', () => {
  it('lists every host type and certificates, validated by zod', async () => {
    const session = newSession();
    const report = await getHostReport(session);
    for (const type of Object.keys(HOST_TYPES) as HostType[]) {
      const hosts = await listHostSummaries(session, type);
      expect(hosts).toHaveLength(report[type]);
    }
    expect(report.proxy).toBeGreaterThanOrEqual(2); // seeded
    await expect(listCertificates(session)).resolves.toEqual(expect.any(Array));
  });

  it('recovers from a token NPM cannot verify by logging in again', async () => {
    const good = await login(baseUrl, email, password);
    const tampered = `${good.token.slice(0, -6)}AAAAAA`;
    const session = newSession({
      [tokenKey('it')]: JSON.stringify({ token: tampered, expires: good.expires }),
    });
    await expect(listHostSummaries(session, 'proxy')).resolves.toEqual(expect.any(Array));
  });
});
