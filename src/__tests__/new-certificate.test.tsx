import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { NpmSession } from '@/api/session';
import { ProxyHostForm } from '@/components/proxy-host-form';
import { NEW_CERTIFICATE, newCertificateRequest } from '@/lib/form-fields';
import { formDefaults, proxyHostFormSchema } from '@/lib/proxy-host-form';
import { queryClient } from '@/lib/query-client';
import { memoryStore, tokenKey } from '@/storage/secrets';

import { makeHost } from './fixtures/proxy-host';
import { mockFetch, npmError } from './test-utils';

describe('new certificate rules', () => {
  const base = {
    ...formDefaults(),
    domains: 'a.example.com',
    forward_host: 'h',
    forward_port: '80',
  };
  const messages = (over: object) =>
    proxyHostFormSchema
      .safeParse({ ...base, certificate_id: NEW_CERTIFICATE, ...over })
      .error?.issues.map((i) => i.message) ?? [];

  it('needs provider and credentials for DNS, and DNS for wildcards', () => {
    expect(messages({ le_challenge: 'dns' })).toEqual(
      expect.arrayContaining(['Choose your DNS provider', 'Enter the provider credentials']),
    );
    expect(messages({ domains: '*.example.com' })).toContain(
      'Wildcard domains need the DNS challenge',
    );
    expect(messages({})).toEqual([]);
  });

  it('builds the request from the host domains', () => {
    expect(
      newCertificateRequest(
        {
          certificate_id: -1,
          le_challenge: 'dns',
          le_dns_provider: 'cloudflare',
          le_dns_credentials: 'k = v',
          le_propagation: '30',
        },
        ['*.example.com'],
      ),
    ).toEqual({
      domain_names: ['*.example.com'],
      dns_challenge: true,
      key_type: 'ecdsa',
      dns_provider: 'cloudflare',
      dns_provider_credentials: 'k = v',
      propagation_seconds: 30,
    });
  });
});

describe('proxy host form with a new certificate', () => {
  const session = new NpmSession(
    { id: 'nc', baseUrl: 'http://192.168.0.19:8181', identity: 'me@example.com' },
    memoryStore({
      [tokenKey('nc')]: JSON.stringify({ token: 't', expires: '2099-01-01T00:00:00.000Z' }),
    }),
  );
  const cert = {
    id: 42,
    created_on: '',
    provider: 'letsencrypt',
    nice_name: '',
    domain_names: ['new.example.com'],
    expires_on: '2026-12-24 00:00:00',
  };
  const lists = {
    'GET /nginx/certificates': { body: [] },
    'GET /nginx/access-lists': { body: [] },
    'GET /nginx/proxy-hosts': { body: [] },
  };

  beforeEach(() => {
    queryClient.clear();
  });
  afterEach(() => jest.restoreAllMocks());

  const fillAndChooseNew = async () => {
    await fireEvent.changeText(screen.getByLabelText('Domain Names'), 'new.example.com');
    await fireEvent.changeText(screen.getByLabelText('Forward Hostname / IP'), '192.168.0.50');
    await fireEvent.changeText(screen.getByLabelText('Forward Port'), '8080');
    await fireEvent.press(screen.getByLabelText('SSL'));
    await fireEvent.press(screen.getByLabelText('SSL Certificate: None'));
    await fireEvent.press(screen.getByLabelText("Request a new Certificate, with Let's Encrypt"));
    await fireEvent(await screen.findByLabelText('Force SSL'), 'valueChange', true);
  };
  const renderForm = (onDone = jest.fn()) =>
    render(
      <QueryClientProvider client={queryClient}>
        <ProxyHostForm serverId="nc" session={session} onDone={onDone} />
      </QueryClientProvider>,
    );

  it('opens the certificates below the field, with their type and expiry', async () => {
    const expires = new Date(Date.now() + 78.5 * 24 * 60 * 60 * 1000).toISOString();
    mockFetch({
      ...lists,
      'GET /nginx/certificates': { body: [{ ...cert, nice_name: 'Home', expires_on: expires }] },
    });
    await renderForm();
    await fireEvent.press(screen.getByLabelText('SSL'));
    expect(screen.queryByText('This host will not use HTTPS')).toBeNull();

    await fireEvent.press(screen.getByLabelText('SSL Certificate: None'));
    expect(screen.getByText('This host will not use HTTPS')).toBeTruthy();
    await fireEvent.press(await screen.findByLabelText(/^Home, Let's Encrypt — Expires: /));

    // The choice shows in the box and the list closes.
    expect(screen.getByLabelText('SSL Certificate: Home')).toBeTruthy();
    expect(screen.queryByText('This host will not use HTTPS')).toBeNull();
  });

  it('requests the certificate first, then creates the host with it', async () => {
    const onDone = jest.fn();
    const { calls } = mockFetch({
      ...lists,
      'POST /nginx/certificates': { status: 201, body: cert },
      'POST /nginx/proxy-hosts': { status: 201, body: makeHost({ id: 7, certificate_id: 42 }) },
    });
    await renderForm(onDone);
    await fillAndChooseNew();
    expect(screen.getByText(/requested for this host's domains when you save/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Save'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());

    const posts = calls.filter((c) => c.key.startsWith('POST'));
    expect(posts.map((c) => c.key)).toEqual([
      'POST /nginx/certificates',
      'POST /nginx/proxy-hosts',
    ]);
    expect(posts[0].body).toEqual({
      provider: 'letsencrypt',
      domain_names: ['new.example.com'],
      meta: { dns_challenge: false, key_type: 'ecdsa' },
    });
    expect(posts[1].body).toMatchObject({ certificate_id: 42, ssl_forced: true });
  });

  it("saves nothing when Let's Encrypt fails and shows certbot's reason", async () => {
    const onDone = jest.fn();
    const { calls } = mockFetch({
      ...lists,
      'POST /nginx/certificates': {
        status: 500,
        body: {
          error: { code: 500, message: 'Internal Error' },
          debug: { stack: ['Error: Saving debug log', 'Some challenges have failed.'] },
        },
      },
    });
    await renderForm(onDone);
    await fillAndChooseNew();
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('Some challenges have failed.')).toBeTruthy();
    expect(calls.some((c) => c.key === 'POST /nginx/proxy-hosts')).toBe(false);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("keeps the issued certificate selected when the host save fails, so a retry doesn't request another", async () => {
    const onDone = jest.fn();
    const { calls } = mockFetch({
      ...lists,
      'POST /nginx/certificates': { status: 201, body: cert },
      'POST /nginx/proxy-hosts': [
        npmError(400, 'new.example.com is already in use'),
        { status: 201, body: makeHost({ id: 8, certificate_id: 42 }) },
      ],
    });
    await renderForm(onDone);
    await fillAndChooseNew();
    await fireEvent.press(screen.getByText('Save'));
    expect(
      await screen.findByText(
        /already in use\. The new certificate was issued and is now selected/,
      ),
    ).toBeTruthy();

    await fireEvent.press(screen.getByText('Save'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls.filter((c) => c.key === 'POST /nginx/certificates')).toHaveLength(1);
    expect(
      calls
        .filter((c) => c.key === 'POST /nginx/proxy-hosts')
        .map((c) => (c.body as { certificate_id: number }).certificate_id),
    ).toEqual([42, 42]);
  });
});
