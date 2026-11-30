import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UiState {
  theme: 'dark' | 'light';
  explain: boolean;
  drawerOpen: boolean;
  toggleTheme: () => void;
  toggleExplain: () => void;
  setDrawer: (v: boolean) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: 'dark',
      explain: true,
      drawerOpen: false,
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      toggleExplain: () => set((s) => ({ explain: !s.explain })),
      setDrawer: (v) => set({ drawerOpen: v }),
    }),
    { name: 'drillguard:ui', partialize: (s) => ({ theme: s.theme, explain: s.explain }) },
  ),
);
