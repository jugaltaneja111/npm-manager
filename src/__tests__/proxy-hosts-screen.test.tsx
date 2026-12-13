import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import ProxyHostsScreen from '@/app/proxy-hosts/index';
import { queryClient } from '@/lib/query-client';
import { passwordKey, secureStore, tokenKey } from '@/storage/secrets';
import { useServers } from '@/store/servers';

import { makeHost } from './fixtures/proxy-host';
import { deferred, mockFetch } from './test-utils';

// Gesture Handler 3 ignores taps on the swipe actions until the row is open, and its mocks can't swipe. So rows
// here are always open; phase4-screens.test.tsx renders the real component.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({
    children,
    renderRightActions,
  }: {
    children: ReactNode;
    renderRightActions: () => ReactNode;
  }) => (
    <>
      {renderRightActions()}
      {children}
    </>
  ),
}));

const server = {
  id: 'p1',
  name: 'Test',
  baseUrl: 'http://192.168.0.19:8181',
  identity: 'me@example.com',
};
const hosts = [
  makeHost({ id: 1, domain_names: ['app.example.com'], enabled: true }),
  makeHost({ id: 2, domain_names: ['grafana.example.com'], enabled: false, certificate_id: 3 }),
];

const wrapper = ({ children }: { children: ReactNode }) => (
  <GestureHandlerRootView>
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  </GestureHandlerRootView>
);
const renderList = () =>
  renderRouter({ 'proxy-hosts/index': ProxyHostsScreen }, { initialUrl: '/proxy-hosts', wrapper });

beforeEach(async () => {
  queryClient.clear();
  jest.restoreAllMocks();
  await secureStore.set(passwordKey(server.id), 'pw');
  await secureStore.set(
    tokenKey(server.id),
    JSON.stringify({ token: 't', expires: '2099-01-01T00:00:00.000Z' }),
  );
  useServers.setState({ servers: [server], activeId: server.id, hydrated: true });
});

const switchFor = (domain: string) => screen.getByLabelText(`${domain} enabled`);

describe('Proxy hosts list', () => {
  it('lists hosts sorted by domain and filters by status', async () => {
    mockFetch({ 'GET /nginx/proxy-hosts': { body: hosts } });
    await renderList();
    expect(await screen.findByText('app.example.com')).toBeTruthy();
    expect(screen.getByText('grafana.example.com')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Status filter: Disabled'));
    expect(screen.queryByText('app.example.com')).toBeNull();
    expect(screen.getByText('grafana.example.com')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Status filter: All'));
    await fireEvent.press(screen.getByLabelText('SSL filter: SSL'));
    expect(screen.queryByText('app.example.com')).toBeNull();
  });

  it('toggles optimistically and keeps the new state on success', async () => {
    const gate = deferred();
    const { calls } = mockFetch({
      'GET /nginx/proxy-hosts': [
        { body: hosts },
        { body: [{ ...hosts[0], enabled: false }, hosts[1]] },
      ],
      'POST /nginx/proxy-hosts/1/disable': { body: true, wait: gate.promise },
    });
    await renderList();
    await screen.findByText('app.example.com');

    await fireEvent(switchFor('app.example.com'), 'valueChange', false);
    // The server reply is held by `gate`, yet the switch already shows "off".
    await waitFor(() => expect(switchFor('app.example.com').props.value).toBe(false));
    expect(calls.some((c) => c.key === 'GET /nginx/proxy-hosts' && calls.indexOf(c) > 0)).toBe(
      false,
    );

    gate.resolve();
    await waitFor(() =>
      expect(calls.some((c) => c.key === 'POST /nginx/proxy-hosts/1/disable')).toBe(true),
    );
    await waitFor(() => expect(switchFor('app.example.com').props.value).toBe(false));
  });

  it('rolls the toggle back and explains when the server refuses', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockFetch({
      'GET /nginx/proxy-hosts': { body: hosts },
      'POST /nginx/proxy-hosts/1/disable': {
        status: 403,
        body: { error: { code: 403, message: 'Permission Denied' } },
      },
    });
    await renderList();
    await screen.findByText('app.example.com');

    await fireEvent(switchFor('app.example.com'), 'valueChange', false);
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith("Couldn't disable host", 'Permission Denied'),
    );
    await waitFor(() => expect(switchFor('app.example.com').props.value).toBe(true));
  });

  it('deletes after confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    const { calls } = mockFetch({
      'GET /nginx/proxy-hosts': [{ body: hosts }, { body: [hosts[1]] }],
      'DELETE /nginx/proxy-hosts/1': { body: true },
    });
    await renderList();
    await screen.findByText('app.example.com');

    await fireEvent.press(screen.getByLabelText('Delete app.example.com'));
    expect(alert).toHaveBeenCalledWith(
      'Delete app.example.com?',
      expect.any(String),
      expect.any(Array),
    );
    await waitFor(() => expect(screen.queryByText('app.example.com')).toBeNull());
    expect(calls.some((c) => c.key === 'DELETE /nginx/proxy-hosts/1')).toBe(true);
  });
});
