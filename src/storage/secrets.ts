import * as SecureStore from 'expo-secure-store';

/** Minimal async key/value interface so the session logic can be tested with an in-memory store. */
export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export const secureStore: SecretStore = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) =>
    SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED }),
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

// SecureStore keys may only contain alphanumerics, ".", "-" and "_".
export const passwordKey = (serverId: string) => `srv_${serverId}_password`;
export const tokenKey = (serverId: string) => `srv_${serverId}_token`;

export async function deleteServerSecrets(store: SecretStore, serverId: string) {
  await Promise.all([store.delete(passwordKey(serverId)), store.delete(tokenKey(serverId))]);
}
