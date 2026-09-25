import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { secureStore } from '@/storage/secrets';

/** Non-secret server settings. The password and token live in SecureStore under per-server keys. */
export type Server = {
  id: string;
  name: string;
  /** Normalised, e.g. `http://192.168.0.19:81` or `https://npm.example.com` (no `/api`). */
  baseUrl: string;
  /** NPM login email. */
  identity: string;
};

type ServersState = {
  servers: Server[];
  activeId: string | null;
  hydrated: boolean;
  upsert: (server: Server) => void;
  remove: (id: string) => void;
  setActive: (id: string) => void;
};

export const newServerId = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const useServers = create<ServersState>()(
  persist(
    (set) => ({
      servers: [],
      activeId: null,
      hydrated: false,
      upsert: (server) =>
        set((s) => {
          const exists = s.servers.some((x) => x.id === server.id);
          return {
            servers: exists
              ? s.servers.map((x) => (x.id === server.id ? server : x))
              : [...s.servers, server],
            activeId: s.activeId ?? server.id,
          };
        }),
      remove: (id) =>
        set((s) => {
          const servers = s.servers.filter((x) => x.id !== id);
          return {
            servers,
            activeId: s.activeId === id ? (servers[0]?.id ?? null) : s.activeId,
          };
        }),
      setActive: (id) => set({ activeId: id }),
    }),
    {
      // The list is tiny and this avoids adding AsyncStorage; SecureStore is fine for small JSON.
      name: 'servers_v1',
      storage: createJSONStorage(() => ({
        getItem: (k) => secureStore.get(k),
        setItem: (k, v) => secureStore.set(k, v),
        removeItem: (k) => secureStore.delete(k),
      })),
      partialize: ({ servers, activeId }) => ({ servers, activeId }),
      onRehydrateStorage: () => () => useServers.setState({ hydrated: true }),
    },
  ),
);

export const useActiveServer = () =>
  useServers((s) => s.servers.find((x) => x.id === s.activeId) ?? null);
