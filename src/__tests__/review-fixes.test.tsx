import { QueryClientProvider } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactElement, ReactNode } from 'react';
import { Appearance, ScrollView, Text, View } from 'react-native';

import RootLayout from '@/app/_layout';
import DashboardScreen from '@/app/index';
import EditProxyHostScreen from '@/app/proxy-hosts/edit/[id]';
import ProxyHostScreen from '@/app/proxy-hosts/[id]';
import SettingsScreen from '@/app/settings/index';
import EditStreamScreen from '@/app/streams/edit/[id]';
import StreamNew from '@/app/streams/new';
import { Colors } from '@/constants/theme';
import { queryClient } from '@/lib/query-client';
import { deadHosts } from '@/resources/dead-hosts';
import { redirectionHosts } from '@/resources/redirection-hosts';
import { streams } from '@/resources/streams';
import { secureStore, tokenKey } from '@/storage/secrets';
import { useServers } from '@/store/servers';
import { useSettings } from '@/store/settings';

import { makeHost } from './fixtures/proxy-host';
import { deferred, mockFetch, npmError } from './test-utils';

const server = {
  id: 'r1',
  name: 'Test',
  baseUrl: 'http://192.168.0.19:8181',
  identity: 'me@example.com',
};
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
const render = (routes: Record<string, () => ReactElement | null>, initialUrl: string) =>
  renderRouter(routes, { initialUrl, wrapper });

const stream = {
  id: 5,
  created_on: '',
  modified_on: '',
  incoming_port: 2222,
  forwarding_host: 'nas.lan',
  forwarding_port: 22,
  tcp_forwarding: true,
  udp_forwarding: false,
  certificate_id: 0,
  enabled: true,
  meta: { nginx_online: false, nginx_err: 'bind() failed' },
};

/** Cached a minute ago, so opening a screen refetches it in the background. */
const cacheStale = (resource: string, data: unknown) =>
  queryClient.setQueryData(['server', server.id, resource], data, {
    updatedAt: Date.now() - 60_000,
  });

/** Lets the held refetch fail and React show the result. */
async function failRefetch(gate: ReturnType<typeof deferred>, resource: string) {
  await act(async () => gate.resolve());
  await waitFor(() =>
    expect(queryClient.getQueryState(['server', server.id, resource])?.status).toBe('error'),
  );
  await act(async () => jest.advanceTimersByTime(1000));
}

beforeEach(async () => {
  queryClient.clear();
  jest.restoreAllMocks();
  jest.clearAllMocks();
  await secureStore.set(
    tokenKey(server.id),
    JSON.stringify({ token: 't', expires: '2099-01-01T00:00:00.000Z' }),
  );
  useServers.setState({ servers: [server], activeId: server.id, hydrated: true });
  useSettings.setState({
    appearance: 'system',
    lockEnabled: false,
    locked: false,
    hydrated: true,
  });
});

describe('a background refresh that fails', () => {
  it('keeps what was typed in the proxy host form', async () => {
    cacheStale('proxy-hosts', [makeHost({ id: 1 })]);
    const gate = deferred();
    mockFetch({
      'GET /nginx/proxy-hosts': { ...npmError(403, 'boom'), wait: gate.promise },
      'GET /nginx/certificates': { body: [] },
      'GET /nginx/access-lists': { body: [] },
    });
    await render({ 'proxy-hosts/edit/[id]': EditProxyHostScreen }, '/proxy-hosts/edit/1');
    await fireEvent.changeText(await screen.findByLabelText('Forward Hostname / IP'), 'typed.lan');
    await failRefetch(gate, 'proxy-hosts');
    expect(screen.getByDisplayValue('typed.lan')).toBeTruthy();
  });

  it('keeps what was typed in the shared host form', async () => {
    cacheStale('streams', [stream]);
    const gate = deferred();
    mockFetch({
      'GET /nginx/streams': { ...npmError(403, 'boom'), wait: gate.promise },
      'GET /nginx/certificates': { body: [] },
    });
    await render({ 'streams/edit/[id]': EditStreamScreen }, '/streams/edit/5');
    await fireEvent.changeText(await screen.findByLabelText('Forward host'), 'typed.lan');
    await failRefetch(gate, 'streams');
    expect(screen.getByDisplayValue('typed.lan')).toBeTruthy();
  });

  it('keeps the detail on screen and says it is out of date', async () => {
    cacheStale('proxy-hosts', [makeHost({ id: 1, domain_names: ['app.example.com'] })]);
    const gate = deferred();
    mockFetch({ 'GET /nginx/proxy-hosts': { ...npmError(403, 'boom'), wait: gate.promise } });
    await render({ 'proxy-hosts/[id]': ProxyHostScreen }, '/proxy-hosts/1');
    expect((await screen.findAllByText('app.example.com')).length).toBeGreaterThan(0);
    await failRefetch(gate, 'proxy-hosts');
    expect(screen.getAllByText('app.example.com').length).toBeGreaterThan(0);
    expect(screen.getByText(/Couldn’t refresh/)).toBeTruthy();
    expect(screen.getByText('Retry')).toBeTruthy();
  });
});

describe('saving an invalid form', () => {
  // The Jest mocks of View and ScrollView put their (mock) native methods on the prototype.
  const measureLayout = (View as unknown as { prototype: { measureLayout: jest.Mock } }).prototype;
  const scrollView = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype;

  it('scrolls to the topmost field with an error, on every try', async () => {
    const tops = [300, 120, 200];
    let calls = 0;
    jest
      .spyOn(measureLayout, 'measureLayout')
      .mockImplementation((_content, onSuccess: (x: number, y: number) => void) =>
        onSuccess(0, tops[calls++ % tops.length]),
      );
    const scrollTo = jest.spyOn(scrollView, 'scrollTo').mockImplementation(() => {});
    mockFetch({ 'GET /nginx/certificates': { body: [] } });
    await render({ 'streams/new': StreamNew }, '/streams/new');

    // Incoming port, forward host and forward port are all empty.
    await fireEvent.press(await screen.findByText('Create stream'));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
    expect(calls).toBe(3);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 72, animated: true });

    await fireEvent.press(screen.getByText('Create stream'));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(2));
  });

  it('does not scroll when the server, not a field, is the problem', async () => {
    const scrollTo = jest.spyOn(scrollView, 'scrollTo').mockImplementation(() => {});
    mockFetch({
      'GET /nginx/certificates': { body: [] },
      'POST /nginx/streams': npmError(400, 'Port is in use'),
    });
    await render({ 'streams/new': StreamNew }, '/streams/new');
    await fireEvent.changeText(await screen.findByLabelText('Incoming port'), '2222');
    await fireEvent.changeText(screen.getByLabelText('Forward host'), 'nas.lan');
    await fireEvent.changeText(screen.getByLabelText('Forward port'), '22');
    await fireEvent.press(screen.getByText('Create stream'));
    expect(await screen.findByText('Port is in use')).toBeTruthy();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe('dashboard', () => {
  /** Stands in for a detail screen and shows where we ended up. */
  function Destination() {
    return <Text>{`at ${usePathname()}`}</Text>;
  }

  it('lists offline hosts with nginx’s error and opens them', async () => {
    const soon = new Date(Date.now() + 5.5 * 86_400_000).toISOString();
    mockFetch({
      'GET /nginx/proxy-hosts': {
        body: [
          { id: 1, enabled: true, domain_names: ['ok.example.com'], meta: { nginx_online: true } },
          {
            id: 2,
            enabled: false,
            domain_names: ['off.example.com'],
            meta: { nginx_online: false },
          },
        ],
      },
      'GET /nginx/redirection-hosts': { body: [] },
      'GET /nginx/streams': { body: [stream] },
      'GET /nginx/dead-hosts': { body: [] },
      'GET /nginx/certificates': {
        body: [
          {
            id: 9,
            provider: 'letsencrypt',
            nice_name: 'soon',
            domain_names: ['a.b'],
            expires_on: soon,
          },
        ],
      },
    });
    const routes = {
      index: DashboardScreen,
      'streams/[id]': Destination,
    };
    await render(routes, '/');
    expect(await screen.findByText('Needs attention · 1')).toBeTruthy();
    expect(screen.getByText('bind() failed')).toBeTruthy();
    expect(screen.queryByText('off.example.com')).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^Port 2222, Streams, offline/));
    expect(await screen.findByText('at /streams/5')).toBeTruthy();
  });

  it('opens a certificate from its row', async () => {
    const soon = new Date(Date.now() + 5.5 * 86_400_000).toISOString();
    mockFetch({
      'GET /nginx/proxy-hosts': { body: [] },
      'GET /nginx/redirection-hosts': { body: [] },
      'GET /nginx/streams': { body: [] },
      'GET /nginx/dead-hosts': { body: [] },
      'GET /nginx/certificates': {
        body: [
          {
            id: 9,
            provider: 'letsencrypt',
            nice_name: 'soon',
            domain_names: ['a.b'],
            expires_on: soon,
          },
        ],
      },
    });
    await render({ index: DashboardScreen, 'certificates/[id]': Destination }, '/');
    await fireEvent.press(await screen.findByLabelText('soon, 5 days left'));
    expect(screen.queryByText(/Needs attention/)).toBeNull();
    expect(await screen.findByText('at /certificates/9')).toBeTruthy();
  });
});

describe('screen reader summaries', () => {
  it('include the status for every host type', () => {
    expect(streams.describe(stream as never).a11ySummary).toBe(
      'Port 2222, TCP, forwards to nas.lan:22, offline',
    );
    const host = { id: 1, domain_names: ['a.com', 'b.com'], certificate_id: 3, enabled: false };
    expect(deadHosts.describe(host as never).a11ySummary).toBe(
      'a.com and 1 more, responds 404 Not Found, disabled, SSL',
    );
    expect(
      redirectionHosts.describe({
        ...host,
        enabled: true,
        forward_domain_name: 'new.com',
        forward_http_code: 301,
      } as never).a11ySummary,
    ).toBe('a.com and 1 more, redirects to new.com with code 301, online, SSL');
  });
});

describe('theme setting', () => {
  it('switches the app and native parts, and is saved', async () => {
    // The real layout names routes this test doesn't define.
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const native = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
    mockFetch({ 'GET /': { body: { status: 'OK', setup: true, version: {} } } });
    await render({ _layout: RootLayout as never, 'settings/index': SettingsScreen }, '/settings');
    await fireEvent.press(await screen.findByLabelText('Theme: Dark'));
    expect(screen.getByText('App version')).toHaveStyle({ color: Colors.dark.text });
    expect(native).toHaveBeenLastCalledWith('dark');
    await waitFor(async () =>
      expect(JSON.parse((await secureStore.get('settings_v1'))!).state.appearance).toBe('dark'),
    );
    await fireEvent.press(screen.getByLabelText('Theme: System'));
    expect(useSettings.getState().appearance).toBe('system');
    await waitFor(() => expect(native).toHaveBeenLastCalledWith('unspecified'));
  });
});
