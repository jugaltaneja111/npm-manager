import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export type LockMethod = { available: boolean; label: string; reason?: string };

/** What the device can use to unlock the app, and a human label for it. */
export async function getLockMethod(): Promise<LockMethod> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) {
    return {
      available: false,
      label: 'Device lock',
      reason: 'Set up a passcode, Face ID or fingerprint on this device first.',
    };
  }
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  const T = LocalAuthentication.AuthenticationType;
  let label = 'Passcode';
  if (enrolled && types.includes(T.FACIAL_RECOGNITION))
    label = Platform.OS === 'ios' ? 'Face ID' : 'Face unlock';
  else if (enrolled && types.includes(T.FINGERPRINT))
    label = Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
  return { available: true, label };
}

/** Biometric prompt with the device passcode as fallback. */
export async function authenticate(prompt = 'Unlock NPM Manager'): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: prompt,
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
  });
  return result.success;
}

/** Re-lock after the app has been in the background at least this long. */
export const RELOCK_AFTER_MS = 60_000;
