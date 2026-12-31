import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import { ApiError } from '@/api/errors';
import HostLogsScreen from '@/app/logs/[hostType]/[hostId]';
import LogsScreen from '@/app/logs/index';
import { filterLines, lineTone, logsUnavailableReason } from '@/lib/logs';
import { queryClient } from '@/lib/query-client';
import { secureStore, tokenKey } from '@/storage/secrets';
import { useServers } from '@/store/servers';

import { mockFetch } from './test-utils';

describe('log line helpers', () => {
  it('colours access log statuses, nginx and NPM levels, and certbot failures', () => {
    const access = (status: number) =>
      `[25/Sep/2026:10:00:00 +0000] - ${status} ${status} - GET https app.example.com "/" [Client 1.2.3.4]`;
    expect(lineTone(access(200))).toBeUndefined();
    expect(lineTone(access(404))).toBe('warning');
    expect(lineTone(access(502))).toBe('danger');
    expect(lineTone('2026/09/25 10:00:00 [error] 12#12: upstream timed out')).toBe('danger');
    expect(lineTone('2026/09/25 10:00:00 [warn] 12#12: conflicting server name')).toBe('warning');
    expect(lineTone('2026-09-25T10:00:00Z ERROR   [Nginx    ] config test failed')).toBe('danger');
    expect(lineTone('2026-09-25T10:00:00Z SUCCESS [SSL      ] Renew complete')).toBe('success');
    expect(lineTone('2026-09-25T10:00:00Z INFO    [Global   ] Backend listening')).toBeUndefined();
    expect(lineTone('Some challenges have failed.')).toBe('danger');
  });

  it('filters case-insensitively', () => {
    expect(filterLines(['GET /a 200', 'get /b 502', 'POST /c'], ' GET ')).toEqual([
      'GET /a 200',
      'get /b 502',
    ]);
    expect(filterLines(['a', 'b'], '')).toEqual(['a', 'b']);
  });

  it('explains old servers and non-admins', () => {
    expect(logsUnavailableReason(new ApiError('http', 'Not Found', 404))).toMatch(/2\.16 or later/);
    expect(logsUnavailableReason(new ApiError('http', 'Permission Denied', 403))).toMatch(
      /administrators/,
    );
    expect(logsUnavailableReason(new ApiError('network', 'down'))).toBeNull();
  });
});

describe('log screens', () => {
  const server = { id: 'lg', name: 'Test', baseUrl: 'http://192.168.0.19:8181', identity: 'a@b.c' };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const tail = (lines: string[], exists = true) => ({
    body: { lines, size: 2048, truncated: false, exists },
  });
  const urls = (fetchMock: jest.Mock) =>
    fetchMock.mock.calls
      .map(([u]) => new URL(u as string))
      .filter((u) => u.pathname === '/api/logs/tail');

  beforeEach(async () => {
    queryClient.clear();
    await secureStore.set(
      tokenKey(server.id),
      JSON.stringify({ token: 't', expires: '2099-01-01T00:00:00.000Z' }),
    );
    useServers.setState({ servers: [server], activeId: server.id, hydrated: true });
  });

  it("shows NPM's system log, switches to Let's Encrypt, and filters lines", async () => {
    const { fetchMock } = mockFetch({
      'GET /logs/tail': [
        tail(['INFO    [Global   ] started', 'ERROR   [Nginx    ] test failed']),
        tail(['ERROR   [Nginx    ] test failed']),
        tail(['Requesting a certificate for app.example.com']),
      ],
    });
    await renderRouter(
      { 'logs/index': LogsScreen, index: () => null },
      { initialUrl: '/logs', wrapper },
    );

    expect(await screen.findByText('ERROR   [Nginx    ] test failed')).toBeTruthy();
    expect(screen.getByText(/2 lines · file 2\.0 KB/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Filter lines'), 'nginx');
    expect(screen.queryByText('INFO    [Global   ] started')).toBeNull();
    expect(screen.getByText(/1 of 2 lines/)).toBeTruthy();
    await waitFor(() =>
      expect(urls(fetchMock).some((u) => u.searchParams.get('search') === 'nginx')).toBe(true),
    );

    await fireEvent.changeText(screen.getByLabelText('Filter lines'), '');
    await fireEvent.press(screen.getByLabelText("Log: Let's Encrypt"));
    expect(await screen.findByText('Requesting a certificate for app.example.com')).toBeTruthy();
    expect(urls(fetchMock).map((u) => u.searchParams.get('type'))).toEqual([
      'system',
      'system',
      'letsencrypt',
    ]);
  });

  it("reads a host's access log, then its error log", async () => {
    const { fetchMock } = mockFetch({
      'GET /logs/tail': [tail(['[t] - 200 200 - GET https a.example.com "/"']), tail([], false)],
    });
    await renderRouter(
      { 'logs/[hostType]/[hostId]': HostLogsScreen, index: () => null },
      { initialUrl: '/logs/proxy/7?title=a.example.com', wrapper },
    );
    expect(await screen.findByText('[t] - 200 200 - GET https a.example.com "/"')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Log: Error'));
    expect(await screen.findByText('Nothing has been logged here yet.')).toBeTruthy();

    const [access, error] = urls(fetchMock);
    expect(Object.fromEntries(access.searchParams)).toEqual({
      type: 'host',
      lines: '200',
      host_type: 'proxy',
      host_id: '7',
      channel: 'access',
    });
    expect(error.searchParams.get('channel')).toBe('error');
  });

  it('explains when the server is older than 2.16', async () => {
    mockFetch({
      'GET /logs/tail': { status: 404, body: { error: { code: 404, message: 'Not Found' } } },
    });
    await renderRouter(
      { 'logs/index': LogsScreen, index: () => null },
      { initialUrl: '/logs', wrapper },
    );
    await waitFor(() =>
      expect(screen.getByText(/need Nginx Proxy Manager 2\.16 or later/)).toBeTruthy(),
    );
  });

  it('keeps existing lines and shows a stale notice when a refresh fails', async () => {
    mockFetch({
      'GET /logs/tail': [
        tail(['ERROR   [Nginx    ] test failed']),
        { status: 500, body: { error: { code: 500, message: 'Internal Error' } } },
      ],
    });
    await renderRouter(
      { 'logs/index': LogsScreen, index: () => null },
      { initialUrl: '/logs', wrapper },
    );
    expect(await screen.findByText('ERROR   [Nginx    ] test failed')).toBeTruthy();
    await fireEvent(screen.getByLabelText('Live'), 'valueChange', true);
    expect(await screen.findByText(/Couldn’t refresh/, {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByText('ERROR   [Nginx    ] test failed')).toBeTruthy();
  });
});
