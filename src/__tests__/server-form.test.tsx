import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { ServerForm } from '@/components/server-form';
import { passwordKey } from '@/storage/secrets';
import { useServers } from '@/store/servers';

import { mockFetch } from './test-utils';

const health = {
  body: { status: 'OK', setup: true, version: { major: 2, minor: 15, revision: 1 } },
};
const tokenOk = { body: { token: 't', expires: '2099-01-01T00:00:00.000Z' } };

beforeEach(() => {
  useServers.setState({ servers: [], activeId: null });
});

const fill = async (label: string, value: string) =>
  await fireEvent.changeText(screen.getByLabelText(label), value);

describe('ServerForm', () => {
  it('shows validation errors for an empty form', async () => {
    await render(<ServerForm onDone={jest.fn()} />);
    await fireEvent.press(screen.getByText('Add server'));
    expect(await screen.findByText('Enter the server address')).toBeTruthy();
    expect(screen.getByText('Enter the email you use to log in to NPM')).toBeTruthy();
    expect(screen.getByText('Enter your NPM password')).toBeTruthy();
  });

  it('previews the normalised address with an HTTP warning', async () => {
    await render(<ServerForm onDone={jest.fn()} />);
    await fill('Address', '192.168.0.19');
    expect(await screen.findByText('Connects to http://192.168.0.19:81')).toBeTruthy();
    expect(screen.getByLabelText('HTTP · not encrypted')).toBeTruthy();
  });

  it('tests the connection and shows the NPM version', async () => {
    mockFetch({
      'GET /': {
        body: { status: 'OK', setup: true, version: { major: 2, minor: 15, revision: 1 } },
      },
      'POST /tokens': { body: { token: 't', expires: '2099-01-01T00:00:00.000Z' } },
    });
    await render(<ServerForm onDone={jest.fn()} />);
    await fill('Address', '192.168.0.19:8181');
    await fill('Email', 'me@example.com');
    await fill('Password', 'pw');
    await fireEvent.press(screen.getByText('Test connection'));
    expect(await screen.findByText(/Connected · NPM 2\.15\.1/)).toBeTruthy();
  });

  it('shows the server error when the login is wrong', async () => {
    mockFetch({
      'GET /': {
        body: { status: 'OK', setup: true, version: { major: 2, minor: 15, revision: 1 } },
      },
      'POST /tokens': {
        status: 400,
        body: { error: { code: 400, message: 'Invalid email or password' } },
      },
    });
    await render(<ServerForm onDone={jest.fn()} />);
    await fill('Address', '192.168.0.19:8181');
    await fill('Email', 'me@example.com');
    await fill('Password', 'wrong');
    await fireEvent.press(screen.getByText('Test connection'));
    expect(await screen.findByText('Invalid email or password')).toBeTruthy();
  });

  it('refuses to save when NPM rejects the login', async () => {
    mockFetch({
      'GET /': health,
      'POST /tokens': {
        status: 400,
        body: { error: { code: 400, message: 'Invalid email or password' } },
      },
    });
    const onDone = jest.fn();
    await render(<ServerForm onDone={onDone} />);
    await fill('Address', '192.168.0.19:8181');
    await fill('Email', 'me@example.com');
    await fill('Password', 'wrong');
    await fireEvent.press(screen.getByText('Add server'));
    expect(await screen.findByText('Invalid email or password')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    expect(useServers.getState().servers).toEqual([]);
  });

  it('refuses to save when the server is unreachable', async () => {
    mockFetch({ 'GET /': { throws: new TypeError('Network request failed') } });
    const onDone = jest.fn();
    await render(<ServerForm onDone={onDone} />);
    await fill('Address', '192.168.0.19:9999');
    await fill('Email', 'me@example.com');
    await fill('Password', 'pw');
    await fireEvent.press(screen.getByText('Add server'));
    expect(await screen.findByText(/Can't reach 192\.168\.0\.19:9999/)).toBeTruthy();
    expect(useServers.getState().servers).toEqual([]);
  });

  it('requires the password again when the address changes', async () => {
    const { fetchMock } = mockFetch({});
    const existing = {
      id: 'e1',
      name: 'Old',
      baseUrl: 'http://192.168.0.19:8181',
      identity: 'me@example.com',
    };
    useServers.setState({ servers: [existing], activeId: 'e1' });
    await render(<ServerForm server={existing} onDone={jest.fn()} />);
    await fill('Address', '192.168.0.20:8181');
    await fireEvent.press(screen.getByText('Save changes'));
    expect(
      await screen.findByText('Enter the password again because the server address changed.'),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useServers.getState().servers[0].baseUrl).toBe('http://192.168.0.19:8181');
  });

  it('renames a server without signing in again', async () => {
    const { fetchMock } = mockFetch({});
    const existing = {
      id: 'e1',
      name: 'Old',
      baseUrl: 'http://192.168.0.19:8181',
      identity: 'me@example.com',
    };
    useServers.setState({ servers: [existing], activeId: 'e1' });
    const onDone = jest.fn();
    await render(<ServerForm server={existing} onDone={onDone} />);
    await fill('Name', 'Renamed');
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useServers.getState().servers[0].name).toBe('Renamed');
  });

  it('saves the server after a successful sign-in, password in SecureStore only', async () => {
    const { calls } = mockFetch({ 'GET /': health, 'POST /tokens': tokenOk });
    const onDone = jest.fn();
    await render(<ServerForm onDone={onDone} />);
    await fill('Name', 'Home');
    await fill('Address', '192.168.0.19');
    await fill('Email', ' Me@Example.com ');
    await fill('Password', 'secret');
    await fireEvent.press(screen.getByText('Add server'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls.find((c) => c.key === 'POST /tokens')?.body).toEqual({
      identity: 'me@example.com',
      secret: 'secret',
    });

    const { servers, activeId } = useServers.getState();
    expect(servers).toEqual([
      {
        id: expect.any(String),
        name: 'Home',
        baseUrl: 'http://192.168.0.19:81',
        identity: 'me@example.com',
      },
    ]);
    expect(activeId).toBe(servers[0].id);
    expect(JSON.stringify(servers)).not.toContain('secret');
    expect(await SecureStore.getItemAsync(passwordKey(servers[0].id))).toBe('secret');
  });
});
