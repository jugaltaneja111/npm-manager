import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import DashboardScreen from '@/app/index';
import CertificatesScreen from '@/app/certificates/index';
import ProxyHostsScreen from '@/app/proxy-hosts/index';
import StreamsScreen from '@/app/streams/index';
import { queryClient } from '@/lib/query-client';
import { passwordKey, secureStore } from '@/storage/secrets';
import { useServers } from '@/store/servers';

import { mockFetch } from './test-utils';

const server = {
  id: 'd1',
  name: 'Home NPM',
  baseUrl: 'http://192.168.0.19:8181',
  identity: 'me@example.com',
};
const inDays = (d: number) =>
  new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');

beforeEach(() => queryClient.clear());

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
const renderDashboard = () => renderRouter({ index: DashboardScreen }, { wrapper });

describe('Dashboard', () => {
  it('invites adding a server when there is none', async () => {
    useServers.setState({ servers: [], activeId: null, hydrated: true });
    await renderDashboard();
    expect(await screen.findByText('No server yet')).toBeTruthy();
  });

  it('shows host counts and highlights expiring certificates', async () => {
    await secureStore.set(passwordKey(server.id), 'pw');
    useServers.setState({ servers: [server], activeId: server.id, hydrated: true });
    mockFetch({
      'POST /tokens': { body: { token: 't', expires: '2099-01-01T00:00:00.000Z' } },
      'GET /nginx/proxy-hosts': {
        body: [
          { id: 1, enabled: true, meta: { nginx_online: true } },
          { id: 2, enabled: false, meta: {} },
          { id: 3, enabled: true, meta: { nginx_online: false, nginx_err: 'x' } },
        ],
      },
      'GET /nginx/redirection-hosts': { body: [{ id: 1, enabled: true }] },
      'GET /nginx/streams': { body: [] },
      'GET /nginx/dead-hosts': { body: [] },
      'GET /nginx/certificates': {
        body: [
          {
            id: 1,
            provider: 'letsencrypt',
            nice_name: 'soon',
            domain_names: ['a.example.com'],
            expires_on: inDays(5.5),
          },
          {
            id: 2,
            provider: 'letsencrypt',
            nice_name: 'later',
            domain_names: ['b.example.com'],
            expires_on: inDays(80),
          },
        ],
      },
    });

    await renderDashboard();
    expect(
      await screen.findByLabelText('Proxy hosts: 3 total, 2 enabled, 1 disabled, 1 offline'),
    ).toBeTruthy();
    expect(
      screen.getByLabelText('Redirection hosts: 1 total, 1 enabled, 0 disabled, 0 offline'),
    ).toBeTruthy();
    expect(await screen.findByText('SSL certificates · 2')).toBeTruthy();
    expect(screen.getByText('soon')).toBeTruthy();
    expect(screen.getByText('5 days left')).toBeTruthy();
    expect(screen.queryByText('later')).toBeNull();
    expect(screen.getByLabelText('HTTP · not encrypted')).toBeTruthy();
  });

  it('opens the proxy host list from the Proxy hosts card', async () => {
    await secureStore.set(passwordKey(server.id), 'pw');
    useServers.setState({ servers: [server], activeId: server.id, hydrated: true });
    mockFetch({
      'POST /tokens': { body: { token: 't', expires: '2099-01-01T00:00:00.000Z' } },
      'GET /nginx/proxy-hosts': { body: [] },
      'GET /nginx/redirection-hosts': { body: [] },
      'GET /nginx/streams': { body: [] },
      'GET /nginx/dead-hosts': { body: [] },
      'GET /nginx/certificates': { body: [] },
    });
    await renderRouter(
      { index: DashboardScreen, 'proxy-hosts/index': ProxyHostsScreen },
      { wrapper },
    );
    const card = await screen.findByRole('button', { name: /^Proxy hosts: 0 total/ });
    await fireEvent.press(card);
    expect(await screen.findByText('No proxy hosts yet. Tap + to add one.')).toBeTruthy();
  });

  it.each([
    ['Streams card', /^Streams: 0 total/, 'No streams yet. Tap + to add one.'],
    ['certificates card', /^SSL certificates/, 'No certificates yet. Tap + to add one.'],
  ])('opens the right screen from the %s', async (_, name, emptyText) => {
    await secureStore.set(passwordKey(server.id), 'pw');
    useServers.setState({ servers: [server], activeId: server.id, hydrated: true });
    mockFetch({
      'POST /tokens': { body: { token: 't', expires: '2099-01-01T00:00:00.000Z' } },
      'GET /nginx/proxy-hosts': { body: [] },
      'GET /nginx/redirection-hosts': { body: [] },
      'GET /nginx/streams': { body: [] },
      'GET /nginx/dead-hosts': { body: [] },
      'GET /nginx/certificates': { body: [] },
    });
    await renderRouter(
      {
        index: DashboardScreen,
        'streams/index': StreamsScreen,
        'certificates/index': CertificatesScreen,
      },
      { wrapper },
    );
    await fireEvent.press(await screen.findByRole('button', { name }));
    expect(await screen.findByText(emptyText)).toBeTruthy();
  });
});
