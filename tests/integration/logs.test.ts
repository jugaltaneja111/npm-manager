// Log viewer endpoints (NPM 2.16+) against the disposable npm-test container (never production).
import { listProxyHosts } from '@/api/proxy-hosts';
import { tailLog } from '@/api/logs';
import { NpmSession } from '@/api/session';
import { normalizeBaseUrl } from '@/api/url';
import { memoryStore, passwordKey } from '@/storage/secrets';

const baseUrl = normalizeBaseUrl(process.env.TEST_NPM_URL ?? 'http://127.0.0.1:8181')!;
if (new URL(baseUrl).port !== '8181') throw new Error(`Refusing to run against ${baseUrl}`);

const session = new NpmSession(
  { id: 'it-logs', baseUrl, identity: process.env.TEST_NPM_EMAIL ?? '' },
  memoryStore({ [passwordKey('it-logs')]: process.env.TEST_NPM_PASSWORD ?? '' }),
);

describe('logs against npm-test', () => {
  it("tails NPM's system log", async () => {
    const log = await tailLog(session, { type: 'system' }, 50);
    expect(log.exists).toBe(true);
    expect(log.lines.length).toBeGreaterThan(0);
    expect(log.lines.length).toBeLessThanOrEqual(50);
  });

  it("reads a host's access and error logs (validated by zod)", async () => {
    const [host] = await listProxyHosts(session);
    for (const channel of ['access', 'error'] as const) {
      const log = await tailLog(
        session,
        { type: 'host', hostType: 'proxy', hostId: host.id, channel },
        20,
      );
      expect(typeof log.exists).toBe('boolean');
      expect(Array.isArray(log.lines)).toBe(true);
    }
  });
});
