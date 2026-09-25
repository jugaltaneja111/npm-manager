// Full proxy host lifecycle against the disposable npm-test container (never production).
import { listAccessLists } from '@/api/access-lists';
import { listCertificates } from '@/api/certificates';
import { ApiError } from '@/api/errors';
import {
  createProxyHost,
  deleteProxyHost,
  getProxyHost,
  listProxyHosts,
  setProxyHostEnabled,
  updateProxyHost,
} from '@/api/proxy-hosts';
import { NpmSession } from '@/api/session';
import { normalizeBaseUrl } from '@/api/url';
import { formDefaults, proxyHostFormSchema, toPayload } from '@/lib/proxy-host-form';
import { memoryStore, passwordKey } from '@/storage/secrets';

const baseUrl = normalizeBaseUrl(process.env.TEST_NPM_URL ?? 'http://127.0.0.1:8181')!;
if (new URL(baseUrl).port !== '8181') throw new Error(`Refusing to run against ${baseUrl}`);

const session = new NpmSession(
  { id: 'it-ph', baseUrl, identity: process.env.TEST_NPM_EMAIL ?? '' },
  memoryStore({ [passwordKey('it-ph')]: process.env.TEST_NPM_PASSWORD ?? '' }),
);
const DOMAIN = `it-${Date.now()}.npm-test.local`;
let createdId: number | null = null;

afterAll(async () => {
  if (createdId !== null) await deleteProxyHost(session, createdId).catch(() => {});
});

describe('proxy hosts against npm-test', () => {
  it('lists seeded hosts with expanded relations, validated by zod', async () => {
    const hosts = await listProxyHosts(session);
    expect(hosts.map((h) => h.domain_names[0])).toEqual(
      expect.arrayContaining(['app.npm-test.local', 'grafana.npm-test.local']),
    );
  });

  it('creates, round-trips through the form, toggles and deletes a host', async () => {
    const [cert] = (await listCertificates(session)).filter(
      (c) => c.nice_name === 'Test cert (valid)',
    );
    const [acl] = await listAccessLists(session);
    expect(cert).toBeDefined();

    const created = await createProxyHost(
      session,
      toPayload(
        proxyHostFormSchema.parse({
          ...formDefaults(),
          domains: DOMAIN,
          forward_host: '192.168.0.50',
          forward_port: '8080',
          block_exploits: true,
        }),
      ),
    );
    createdId = created.id;
    expect(created).toMatchObject({ domain_names: [DOMAIN], forward_port: 8080, enabled: true });

    // Edit via the same path the app uses: host -> form -> payload -> PUT.
    const form = formDefaults(await getProxyHost(session, created.id));
    const updated = await updateProxyHost(
      session,
      created.id,
      toPayload(
        proxyHostFormSchema.parse({
          ...form,
          forward_port: '9090',
          certificate_id: cert.id,
          ssl_forced: true,
          http2_support: true,
          access_list_id: acl.id,
          advanced_config: 'client_max_body_size 50m;',
          locations: [
            {
              path: '/api',
              forward_scheme: 'http',
              forward_host: '192.168.0.51',
              forward_port: '3000',
              advanced_config: '',
              access_list_id: 0,
            },
          ],
        }),
      ),
    );
    expect(updated).toMatchObject({
      forward_port: 9090,
      certificate_id: cert.id,
      ssl_forced: true,
      access_list_id: acl.id,
    });

    const expanded = await getProxyHost(session, created.id);
    expect(expanded.certificate?.nice_name).toBe('Test cert (valid)');
    expect(expanded.access_list?.name).toBe(acl.name);
    expect(expanded.locations).toEqual([
      expect.objectContaining({ path: '/api', forward_host: '192.168.0.51', forward_port: 3000 }),
    ]);

    // An unchanged round trip must also be accepted (NPM rejects unknown keys).
    await expect(
      updateProxyHost(
        session,
        created.id,
        toPayload(proxyHostFormSchema.parse(formDefaults(expanded))),
      ),
    ).resolves.toMatchObject({ id: created.id });

    await setProxyHostEnabled(session, created.id, false);
    expect((await getProxyHost(session, created.id)).enabled).toBe(false);
    const again = await setProxyHostEnabled(session, created.id, false).catch((e) => e);
    expect(again).toBeInstanceOf(ApiError);
    expect(again.message).toMatch(/already disabled/i);
    await setProxyHostEnabled(session, created.id, true);

    await deleteProxyHost(session, created.id);
    createdId = null;
    const gone = await getProxyHost(session, created.id).catch((e) => e);
    expect(gone).toMatchObject({ status: 404 });
  });

  it('keeps a per-path access list through an edit in the app (NPM 2.16+)', async () => {
    const [acl] = await listAccessLists(session);
    const domain = `acl-${DOMAIN}`;
    const created = await createProxyHost(
      session,
      toPayload(
        proxyHostFormSchema.parse({
          ...formDefaults(),
          domains: domain,
          forward_host: '192.168.0.50',
          forward_port: '8080',
          locations: [
            {
              path: '/admin',
              forward_scheme: 'http',
              forward_host: 'admin',
              forward_port: '80',
              advanced_config: '',
              access_list_id: acl.id,
            },
          ],
        }),
      ),
    );
    try {
      expect(created.locations[0]).toMatchObject({ path: '/admin', access_list_id: acl.id });
      // Editing something else in the app must not drop it.
      const form = formDefaults(created);
      const updated = await updateProxyHost(
        session,
        created.id,
        toPayload(proxyHostFormSchema.parse({ ...form, forward_port: '9090' })),
      );
      expect(updated.locations[0]).toMatchObject({ access_list_id: acl.id });
      // Choosing "Publicly Accessible" clears it.
      form.locations[0].access_list_id = 0;
      const cleared = await updateProxyHost(
        session,
        created.id,
        toPayload(proxyHostFormSchema.parse(form)),
      );
      expect(cleared.locations[0].access_list_id ?? 0).toBe(0);
    } finally {
      await deleteProxyHost(session, created.id).catch(() => {});
    }
  });

  it('reports a duplicate domain as a readable error', async () => {
    const err = await createProxyHost(
      session,
      toPayload(
        proxyHostFormSchema.parse({
          ...formDefaults(),
          domains: 'app.npm-test.local',
          forward_host: 'x',
          forward_port: '80',
        }),
      ),
    ).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toMatch(/app\.npm-test\.local/);
  });
});
