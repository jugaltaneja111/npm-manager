import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ActionSheetIOS } from 'react-native';

import { NpmSession } from '@/api/session';
import { ProxyHostForm } from '@/components/proxy-host-form';
import { queryClient } from '@/lib/query-client';
import { memoryStore, tokenKey } from '@/storage/secrets';

import { makeHost } from './fixtures/proxy-host';
import { mockFetch } from './test-utils';

const session = new NpmSession(
  { id: 'f1', baseUrl: 'http://192.168.0.19:8181', identity: 'me@example.com' },
  memoryStore({
    [tokenKey('f1')]: JSON.stringify({ token: 't', expires: '2099-01-01T00:00:00.000Z' }),
  }),
);

const renderForm = (props: Partial<Parameters<typeof ProxyHostForm>[0]> = {}) =>
  render(
    <QueryClientProvider client={queryClient}>
      <ProxyHostForm serverId="f1" session={session} onDone={jest.fn()} {...props} />
    </QueryClientProvider>,
  );

const lists = {
  'GET /nginx/certificates': { body: [] },
  'GET /nginx/access-lists': { body: [] },
};

beforeEach(() => queryClient.clear());
afterEach(() => jest.restoreAllMocks());

describe('ProxyHostForm', () => {
  it('validates before sending anything', async () => {
    const { calls } = mockFetch(lists);
    await renderForm();
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('Add at least one domain name')).toBeTruthy();
    expect(screen.getByText('Enter the forward host or IP')).toBeTruthy();
    expect(calls.filter((c) => c.key.startsWith('POST'))).toHaveLength(0);
  });

  it('jumps to the tab with the problem and marks it', async () => {
    mockFetch(lists);
    await renderForm();
    await fireEvent.press(screen.getByLabelText('SSL'));
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('Add at least one domain name')).toBeTruthy();
    expect(screen.getByLabelText('Details, has errors')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Domain Names'), 'a.example.com');
    await fireEvent.changeText(screen.getByLabelText('Forward Hostname / IP'), 'h');
    await fireEvent.changeText(screen.getByLabelText('Forward Port'), '80');
    await fireEvent.press(screen.getByLabelText('Custom Locations'));
    await fireEvent.press(screen.getByText('Add Location'));
    await fireEvent.press(screen.getByLabelText('Details'));
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('Enter a path, e.g. /api')).toBeTruthy();
    expect(screen.getByLabelText('Custom Locations (1), has errors')).toBeTruthy();
  });

  it('creates a host with the exact payload NPM expects', async () => {
    const onDone = jest.fn();
    const { calls } = mockFetch({
      ...lists,
      'POST /nginx/proxy-hosts': { status: 201, body: makeHost({ id: 9 }) },
      'GET /nginx/proxy-hosts': { body: [] },
    });
    // The only picker used here is Scheme: choose "https".
    jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation((_o, cb) => (cb as (i: number) => void)(1));
    await renderForm({ onDone });
    await fireEvent.changeText(
      screen.getByLabelText('Domain Names'),
      'New.example.com\nwww.example.com',
    );
    await fireEvent.press(screen.getByLabelText('Scheme: http'));
    await fireEvent.changeText(screen.getByLabelText('Forward Hostname / IP'), '192.168.0.50');
    await fireEvent.changeText(screen.getByLabelText('Forward Port'), '3000');
    await fireEvent(screen.getByLabelText('Websockets Support'), 'valueChange', true);
    await fireEvent.press(screen.getByLabelText('Custom Locations'));
    await fireEvent.press(screen.getByText('Add Location'));
    await fireEvent.changeText(screen.getByLabelText('Location 1 Path'), '/api');
    await fireEvent.changeText(screen.getByLabelText('Location 1 Host'), 'api/v1/');
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls.find((c) => c.key === 'POST /nginx/proxy-hosts')?.body).toEqual({
      meta: {},
      domain_names: ['new.example.com', 'www.example.com'],
      forward_scheme: 'https',
      forward_host: '192.168.0.50',
      forward_port: 3000,
      certificate_id: 0,
      access_list_id: 0,
      ssl_forced: false,
      http2_support: false,
      hsts_enabled: false,
      hsts_subdomains: false,
      trust_forwarded_proto: false,
      block_exploits: false,
      caching_enabled: false,
      allow_websocket_upgrade: true,
      advanced_config: '',
      locations: [
        {
          path: '/api',
          forward_scheme: 'http',
          forward_host: 'api',
          forward_port: 80,
          forward_path: '/v1/',
        },
      ],
    });
  });

  it('shows the NPM error and stays open when saving fails', async () => {
    const onDone = jest.fn();
    mockFetch({
      ...lists,
      'PUT /nginx/proxy-hosts/1': {
        status: 400,
        body: { error: { code: 400, message: 'app.example.com is already in use' } },
      },
      'GET /nginx/proxy-hosts': { body: [] },
    });
    await renderForm({ host: makeHost(), onDone });
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('app.example.com is already in use')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });
});
