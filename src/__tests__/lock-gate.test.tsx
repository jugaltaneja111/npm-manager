import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppState, type AppStateStatus } from 'react-native';

import { LockGate } from '@/components/lock-gate';
import { useSettings } from '@/store/settings';

jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(),
  getEnrolledLevelAsync: jest.fn(async () => 3),
  supportedAuthenticationTypesAsync: jest.fn(async () => [2]),
  isEnrolledAsync: jest.fn(async () => true),
  SecurityLevel: { NONE: 0 },
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 },
}));
const authenticate = LocalAuthentication.authenticateAsync as jest.Mock;

let appStateListener: ((s: AppStateStatus) => void) | null = null;
beforeEach(() => {
  authenticate.mockReset();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, fn) => {
    appStateListener = fn as (s: AppStateStatus) => void;
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
  });
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
});
afterEach(() => jest.restoreAllMocks());

const setState = (over: Partial<ReturnType<typeof useSettings.getState>>) =>
  useSettings.setState({ hydrated: true, lockEnabled: false, locked: true, ...over });

describe('LockGate', () => {
  it('renders nothing when the lock is off', async () => {
    setState({ lockEnabled: false });
    await render(<LockGate />);
    expect(screen.queryByText('NPM Manager is locked')).toBeNull();
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('covers the app until settings have loaded', async () => {
    useSettings.setState({ hydrated: false, lockEnabled: true, locked: true });
    await render(<LockGate />);
    expect(screen.toJSON()).not.toBeNull();
    expect(screen.queryByText('Unlock')).toBeNull();
  });

  it('prompts at launch and unlocks on success', async () => {
    authenticate.mockResolvedValue({ success: true });
    setState({ lockEnabled: true });
    await render(<LockGate />);
    await waitFor(() => expect(authenticate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText('NPM Manager is locked')).toBeNull());
  });

  it('stays locked on a cancelled prompt and lets the user retry', async () => {
    authenticate.mockResolvedValueOnce({ success: false }).mockResolvedValueOnce({ success: true });
    setState({ lockEnabled: true });
    await render(<LockGate />);
    expect(await screen.findByText('Not unlocked. Try again.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Unlock'));
    await waitFor(() => expect(screen.queryByText('NPM Manager is locked')).toBeNull());
  });

  it('re-locks after a minute in the background, and hides content while inactive', async () => {
    authenticate.mockResolvedValue({ success: true });
    setState({ lockEnabled: true, locked: false });
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    await render(<LockGate />);
    expect(screen.queryByText('NPM Manager is locked')).toBeNull();

    await act(async () => appStateListener?.('inactive'));
    expect(screen.getByText('NPM Manager is locked')).toBeTruthy(); // app switcher cover
    expect(screen.queryByText('Unlock')).toBeNull();

    await act(async () => appStateListener?.('background'));
    now.mockReturnValue(1_000_000 + 61_000);
    await act(async () => appStateListener?.('active'));
    await waitFor(() => expect(authenticate).toHaveBeenCalledTimes(1));
  });

  it('does not re-lock after a short trip to the background', async () => {
    setState({ lockEnabled: true, locked: false });
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(2_000_000);
    await render(<LockGate />);
    await act(async () => appStateListener?.('background'));
    now.mockReturnValue(2_000_000 + 10_000);
    await act(async () => appStateListener?.('active'));
    expect(screen.queryByText('NPM Manager is locked')).toBeNull();
    expect(authenticate).not.toHaveBeenCalled();
  });
});
