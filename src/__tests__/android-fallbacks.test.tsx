import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { PickerRow } from '@/components/form-controls';
import { ServerForm } from '@/components/server-form';
import { TextPromptHost } from '@/components/text-prompt';
import { useServers } from '@/store/servers';

import { mockFetch } from './test-utils';

// These components have iOS-native paths (ActionSheetIOS, Alert.prompt) that don't exist on Android.
const originalOS = Platform.OS;
beforeAll(() => Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true }));
afterAll(() => Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true }));

describe('on Android', () => {
  it('PickerRow opens a list dialog and selects an option', async () => {
    const onChange = jest.fn();
    await render(
      <PickerRow
        label="Certificate"
        value={0}
        options={[
          { value: 0, label: 'None' },
          { value: 2, label: 'Test cert (valid)' },
        ]}
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Certificate: None'));
    await fireEvent.press(await screen.findByText('Test cert (valid)'));
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.queryByText('Test cert (valid)')).toBeNull();
  });

  it('asks for a 2FA code in a dialog and completes the login', async () => {
    useServers.setState({ servers: [], activeId: null });
    const { calls } = mockFetch({
      'GET /': {
        body: { status: 'OK', setup: true, version: { major: 2, minor: 15, revision: 1 } },
      },
      'POST /tokens': { body: { requires_2fa: true, challenge_token: 'challenge' } },
      'POST /tokens/2fa': [
        { status: 400, body: { error: { code: 400, message: 'Invalid verification code' } } },
        { body: { token: 't', expires: '2099-01-01T00:00:00.000Z' } },
      ],
    });
    await render(
      <>
        <ServerForm onDone={jest.fn()} />
        <TextPromptHost />
      </>,
    );
    await fireEvent.changeText(screen.getByLabelText('Address'), '192.168.0.19:8181');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'me@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'pw');
    await fireEvent.press(screen.getByText('Test connection'));

    await fireEvent.changeText(await screen.findByLabelText('Two-factor code'), '000000');
    await fireEvent.press(screen.getByText('Verify'));
    // Wrong code: the dialog comes back with NPM's message.
    expect(await screen.findByText(/Invalid verification code\. Try again\./)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Two-factor code'), '123456');
    await fireEvent.press(screen.getByText('Verify'));

    expect(await screen.findByText(/Connected · NPM 2\.15\.1/)).toBeTruthy();
    expect(calls.filter((c) => c.key === 'POST /tokens/2fa').map((c) => c.body)).toEqual([
      { challenge_token: 'challenge', code: '000000' },
      { challenge_token: 'challenge', code: '123456' },
    ]);
    await waitFor(() => expect(screen.queryByLabelText('Two-factor code')).toBeNull());
  });
});
