import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { ServerForm } from '@/components/server-form';
import { passwordKey } from '@/storage/secrets';
import { useServers } from '@/store/servers';

import { mockFetch } from './test-utils';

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

  it('saves the server and keeps the password in SecureStore only', async () => {
    const onDone = jest.fn();
    await render(<ServerForm onDone={onDone} />);
    await fill('Name', 'Home');
    await fill('Address', '192.168.0.19');
    await fill('Email', ' Me@Example.com ');
    await fill('Password', 'secret');
    await fireEvent.press(screen.getByText('Add server'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());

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
