import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { ActionSheetIOS } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import AccessListNew from '@/app/access-lists/new';
import AuditLogScreen from '@/app/audit-log/index';
import CertificateNew from '@/app/certificates/new';
import RedirectionHostsScreen from '@/app/redirection-hosts/index';
import StreamNew from '@/app/streams/new';
import { queryClient } from '@/lib/query-client';
import { tokenKey, secureStore } from '@/storage/secrets';
import { useServers } from '@/store/servers';

import { mockFetch } from './test-utils';

const server = {
  id: 'p4',
  name: 'Test',
  baseUrl: 'http://192.168.0.19:8181',
  identity: 'me@example.com',
};
const wrapper = ({ children }: { children: ReactNode }) => (
  <GestureHandlerRootView>
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  </GestureHandlerRootView>
);
const at = (route: string, component: () => React.ReactElement) =>
  renderRouter(
    { [route.slice(1) || 'index']: component, index: () => null },
    { initialUrl: route, wrapper },
  );

beforeEach(async () => {
  queryClient.clear();
  await secureStore.set(
    tokenKey(server.id),
    JSON.stringify({ token: 't', expires: '2099-01-01T00:00:00.000Z' }),
  );
  useServers.setState({ servers: [server], activeId: server.id, hydrated: true });
});

const body = (calls: { key: string; body?: unknown }[], key: string) =>
  calls.find((c) => c.key === key)?.body;

describe('redirection hosts', () => {
  it('lists hosts with their redirect target and filters by status', async () => {
    mockFetch({
      'GET /nginx/redirection-hosts': {
        body: [
          {
            id: 1,
            created_on: '',
            modified_on: '',
            domain_names: ['old.example.com'],
            forward_http_code: 301,
            forward_scheme: 'https',
            forward_domain_name: 'new.example.com',
            preserve_path: true,
            certificate_id: 0,
            ssl_forced: false,
            hsts_enabled: false,
            hsts_subdomains: false,
            http2_support: false,
            block_exploits: false,
            advanced_config: '',
            enabled: false,
            meta: {},
            certificate: null,
          },
        ],
      },
    });
    await renderRouter(
      { 'redirection-hosts/index': RedirectionHostsScreen },
      { initialUrl: '/redirection-hosts', wrapper },
    );
    expect(await screen.findByText('old.example.com')).toBeTruthy();
    expect(screen.getByText('301 → https://new.example.com')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Status filter: Enabled'));
    expect(screen.queryByText('old.example.com')).toBeNull();
  });
});

describe('streams form', () => {
  it('explains protocol rules and sends numeric ports', async () => {
    const { calls } = mockFetch({
      'GET /nginx/certificates': { body: [] },
      'GET /nginx/streams': { body: [] },
      'POST /nginx/streams': {
        status: 201,
        body: {
          id: 5,
          created_on: '',
          modified_on: '',
          incoming_port: 2222,
          forwarding_host: 'nas.lan',
          forwarding_port: 22,
          tcp_forwarding: false,
          udp_forwarding: true,
          certificate_id: 0,
          enabled: true,
        },
      },
    });
    await at('/streams/new', StreamNew);
    await fireEvent.changeText(await screen.findByLabelText('Incoming port'), '2222');
    await fireEvent.changeText(screen.getByLabelText('Forward host'), 'nas.lan');
    await fireEvent.changeText(screen.getByLabelText('Forward port'), '22');
    await fireEvent(screen.getByLabelText('TCP forwarding'), 'valueChange', false);
    await fireEvent.press(screen.getByText('Create stream'));
    expect(await screen.findByText('Turn on TCP, UDP or both')).toBeTruthy();

    await fireEvent(screen.getByLabelText('UDP forwarding'), 'valueChange', true);
    await fireEvent.press(screen.getByText('Create stream'));
    await waitFor(() =>
      expect(body(calls, 'POST /nginx/streams')).toEqual({
        meta: {},
        incoming_port: 2222,
        forwarding_host: 'nas.lan',
        forwarding_port: 22,
        tcp_forwarding: false,
        udp_forwarding: true,
        certificate_id: 0,
      }),
    );
  });
});

describe("Let's Encrypt request", () => {
  it('pre-fills the DNS provider credential template and sends the DNS challenge', async () => {
    const { calls } = mockFetch({
      'GET /nginx/certificates/dns-providers': {
        body: [
          { id: 'cloudflare', name: 'Cloudflare', credentials: 'dns_cloudflare_api_token = 0123' },
        ],
      },
      'POST /nginx/certificates': {
        status: 201,
        body: {
          id: 9,
          created_on: '',
          provider: 'letsencrypt',
          nice_name: '',
          domain_names: ['*.example.com'],
          expires_on: null,
        },
      },
      'GET /nginx/certificates': { body: [] },
    });
    await at('/certificates/new', CertificateNew);
    await fireEvent.changeText(await screen.findByLabelText('Domain names'), '*.example.com');
    await fireEvent.press(screen.getByLabelText('Challenge: DNS'));
    // iOS picker is an action sheet; drive the form value through the picker's onChange instead.
    const picker = await screen.findByLabelText(/^DNS provider:/);
    await waitFor(() => expect(picker.props.accessibilityState?.disabled).not.toBe(true));
    jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation((_o, cb) => (cb as (i: number) => void)(1));
    await fireEvent.press(picker);
    expect(await screen.findByDisplayValue('dns_cloudflare_api_token = 0123')).toBeTruthy();
    await fireEvent.press(screen.getByText('Request certificate'));
    await waitFor(() =>
      expect(body(calls, 'POST /nginx/certificates')).toEqual({
        provider: 'letsencrypt',
        domain_names: ['*.example.com'],
        meta: {
          dns_challenge: true,
          key_type: 'ecdsa',
          dns_provider: 'cloudflare',
          dns_provider_credentials: 'dns_cloudflare_api_token = 0123',
        },
      }),
    );
  });
});

describe('access list form', () => {
  it('creates a list with users and address rules', async () => {
    const { calls } = mockFetch({
      'POST /nginx/access-lists': {
        status: 201,
        body: { id: 3, created_on: '', name: 'Office', satisfy_any: true, pass_auth: false },
      },
      'GET /nginx/access-lists': { body: [] },
    });
    await at('/access-lists/new', AccessListNew);
    await fireEvent.changeText(await screen.findByLabelText('Name'), 'Office');
    await fireEvent(screen.getByLabelText('Satisfy any'), 'valueChange', true);
    await fireEvent.press(screen.getByText('+ Add user'));
    await fireEvent.changeText(screen.getByLabelText('Username'), 'alice');
    await fireEvent.press(screen.getByText('+ Add rule'));
    await fireEvent.changeText(screen.getByLabelText('Address'), 'office-pc');
    await fireEvent.press(screen.getByText('Create access list'));
    expect(await screen.findByText('New users need a password')).toBeTruthy();
    expect(screen.getByText('Use an IP, a CIDR range like 192.168.0.0/24, or "all"')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Password'), 's3cret');
    await fireEvent.changeText(screen.getByLabelText('Address'), '10.1.0.0/16');
    await fireEvent.press(screen.getByText('Create access list'));
    await waitFor(() =>
      expect(body(calls, 'POST /nginx/access-lists')).toEqual({
        name: 'Office',
        satisfy_any: true,
        pass_auth: false,
        items: [{ username: 'alice', password: 's3cret' }],
        clients: [{ directive: 'allow', address: '10.1.0.0/16' }],
      }),
    );
  });
});

describe('audit log', () => {
  const entries = Array.from({ length: 30 }, (_, i) => ({
    id: 100 - i,
    created_on: '2026-09-25 07:34:02',
    user_id: 1,
    object_type: i === 3 ? 'stream' : 'proxy-host',
    object_id: i,
    action: i === 3 ? 'deleted' : 'updated',
    meta: i === 3 ? { incoming_port: 9000 } : { domain_names: [`host${i}.example.com`] },
    user: { name: 'Test Admin', email: 'admin@npm-test.local' },
  }));

  it('pages 25 at a time, searches locally and expands details', async () => {
    const { calls } = mockFetch({ 'GET /audit-log': { body: entries } });
    await renderRouter(
      { 'audit-log/index': AuditLogScreen },
      { initialUrl: '/audit-log', wrapper },
    );
    expect(await screen.findByText('Updated proxy host host0.example.com')).toBeTruthy();
    // 30 entries: first page of 25, then the remaining 5. (FlatList only renders ~10 rows in tests.)
    await fireEvent.press(screen.getByText('Show 5 more'));
    await waitFor(() => expect(screen.queryByText(/^Show \d+ more$/)).toBeNull());

    await fireEvent.press(screen.getByText('Deleted stream port 9000'));
    expect(await screen.findByText(/"incoming_port": 9000/)).toBeTruthy();
    // Only one request: search and paging are local.
    expect(calls.filter((c) => c.key === 'GET /audit-log')).toHaveLength(1);
  });
});
