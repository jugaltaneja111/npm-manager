import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { secureStore } from '@/storage/secrets';

export type Appearance = 'system' | 'light' | 'dark';

type SettingsState = {
  /** Light or dark theme, or whatever the device uses. */
  appearance: Appearance;
  /** Ask for Face ID / Touch ID / fingerprint (or device passcode) when the app opens. */
  lockEnabled: boolean;
  /** In-memory only: starts locked every launch. */
  locked: boolean;
  hydrated: boolean;
  /** Turning the lock on happens right after a successful prompt, so it starts unlocked. */
  setLockEnabled: (on: boolean) => void;
  setLocked: (locked: boolean) => void;
  setAppearance: (appearance: Appearance) => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      appearance: 'system',
      lockEnabled: false,
      locked: true,
      hydrated: false,
      setLockEnabled: (lockEnabled) => set({ lockEnabled, locked: false }),
      setLocked: (locked) => set({ locked }),
      setAppearance: (appearance) => set({ appearance }),
    }),
    {
      // Stored with the server list in the Keychain so the lock can't be switched off by
      // editing app storage.
      name: 'settings_v1',
      storage: createJSONStorage(() => ({
        getItem: (k) => secureStore.get(k),
        setItem: (k, v) => secureStore.set(k, v),
        removeItem: (k) => secureStore.delete(k),
      })),
      partialize: ({ appearance, lockEnabled }) => ({ appearance, lockEnabled }),
      onRehydrateStorage: () => () => useSettings.setState({ hydrated: true }),
    },
  ),
);
