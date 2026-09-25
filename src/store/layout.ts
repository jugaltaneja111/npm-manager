import { create } from 'zustand';

/** iPad sidebar visibility (in memory: it's shown again on the next launch). */
export const useLayout = create<{ sidebarHidden: boolean; toggleSidebar: () => void }>((set) => ({
  sidebarHidden: false,
  toggleSidebar: () => set((s) => ({ sidebarHidden: !s.sidebarHidden })),
}));
