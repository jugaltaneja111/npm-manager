import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import DashboardScreen from '@/app/index';
import ProxyHostScreen from '@/app/proxy-hosts/[id]';
import ProxyHostsScreen from '@/app/proxy-hosts/index';
import ServersScreen from '@/app/servers/index';
import { queryClient } from '@/lib/query-client';
import { secureStore, tokenKey } from '@/storage/secrets';
import { useServers } from '@/store/servers';

import { makeHost } from './fixtures/proxy-host';
import { mockFetch } from './test-utils';

const serverA = {
  id: 'sa',
  name: 'Alpha',
  baseUrl: 'http://192.168.0.19:8181',
  identity: 'a@example.com',
};
const serverB = {
  id: 'sb',
  name: 'Beta',
  baseUrl: 'http://192.168.0.20:8181',
  identity: 'b@example.com',
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const dashboardMocks = {
  'GET /': { body: { status: 'OK', setup: true, version: { major: 2, minor: 16, revision: 0 } } },
  'GET /nginx/redirection-hosts': { body: [] },
  'GET /nginx/streams': { body: [] },
  'GET /nginx/dead-hosts': { body: [] },
  'GET /nginx/certificates': { body: [] },
};

beforeEach(async () => {
  queryClient.clear();
  await secureStore.set(
    tokenKey(serverA.id),
    JSON.stringify({ token: 'ta', expires: '2099-01-01T00:00:00.000Z' }),
  );
  await secureStore.set(
    tokenKey(serverB.id),
    JSON.stringify({ token: 'tb', expires: '2099-01-01T00:00:00.000Z' }),
  );
  useServers.setState({ servers: [serverA, serverB], activeId: serverA.id, hydrated: true });
});

describe('switching servers', () => {
  it('leaves a detail screen so the same host id on the new server is not shown', async () => {
    mockFetch({
      'GET /nginx/proxy-hosts': [
        { body: [makeHost({ id: 1, domain_names: ['alpha.example.com'] })] },
        { body: [makeHost({ id: 1, domain_names: ['beta.example.com'] })] },
      ],
      ...dashboardMocks,
    });

    await renderRouter(
      {
        index: DashboardScreen,
        'proxy-hosts/index': ProxyHostsScreen,
        'proxy-hosts/[id]': ProxyHostScreen,
        'servers/index': ServersScreen,
      },
      { initialUrl: '/proxy-hosts/1', wrapper },
    );

    expect((await screen.findAllByText('alpha.example.com')).length).toBeGreaterThan(0);

    await act(async () => {
      useServers.getState().setActive(serverB.id);
    });

    await waitFor(() => expect(screen.queryByText('beta.example.com')).toBeNull());
    expect(screen.queryByText('alpha.example.com')).toBeNull();
  });

  it('resets navigation to the dashboard when a server is chosen', async () => {
    mockFetch({
      'GET /nginx/proxy-hosts': { body: [] },
      ...dashboardMocks,
    });

    await renderRouter(
      {
        index: DashboardScreen,
        'servers/index': ServersScreen,
      },
      { initialUrl: '/servers', wrapper },
    );

    await fireEvent.press(await screen.findByLabelText('Beta'));
    await waitFor(() => expect(useServers.getState().activeId).toBe(serverB.id));
    expect(
      await screen.findByLabelText('Proxy hosts: 0 total, 0 enabled, 0 disabled, 0 offline'),
    ).toBeTruthy();
  });
});
