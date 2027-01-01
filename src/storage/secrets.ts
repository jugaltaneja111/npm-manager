import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Minimal async key/value interface so the session logic can be tested with an in-memory store. */
export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const keychainStore: SecretStore = {
  get: async (key) => {
    const value = await SecureStore.getItemAsync(key);
    // Re-save so items written with WHEN_UNLOCKED pick up THIS_DEVICE_ONLY and stay off backups.
    if (value != null && Platform.OS === 'ios') {
      await SecureStore.setItemAsync(key, value, STORE_OPTIONS);
    }
    return value;
  },
  set: (key, value) => SecureStore.setItemAsync(key, value, STORE_OPTIONS),
  delete: (key) => SecureStore.deleteItemAsync(key),
};

export function memoryStore(initial: Record<string, string> = {}): SecretStore {
  const map = new Map(Object.entries(initial));
  return {
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => void map.set(k, v),
    delete: async (k) => void map.delete(k),
  };
}

/**
 * iOS Keychain / Android Keystore on device. The web build (a dev preview only) has no SecureStore;
 * there, secrets live in memory and are gone on reload. They are never written to localStorage.
 */
export const secureStore: SecretStore = Platform.OS === 'web' ? memoryStore() : keychainStore;

/** Platform wording for where the password is kept. */
export function secretStorageLabel(os: typeof Platform.OS = Platform.OS): string {
  if (os === 'android') return 'Android Keystore';
  if (os === 'ios') return 'iOS Keychain';
  return 'secure storage';
}

// SecureStore keys may only contain alphanumerics, ".", "-" and "_".
export const passwordKey = (serverId: string) => `srv_${serverId}_password`;
export const tokenKey = (serverId: string) => `srv_${serverId}_token`;

export async function deleteServerSecrets(store: SecretStore, serverId: string) {
  await Promise.all([store.delete(passwordKey(serverId)), store.delete(tokenKey(serverId))]);
}
