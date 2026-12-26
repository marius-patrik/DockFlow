import { create } from 'zustand';

interface AppState {
  counter: number;
  selectedNode: string | null;
  increment: () => void;
  reset: () => void;
  selectNode: (id: string | null) => void;
}

export const useAppStore = create<AppState>()((set) => ({
  counter: 0,
  selectedNode: null,
  increment: () => set((state) => ({ counter: state.counter + 1 })),
  reset: () => set({ counter: 0 }),
  selectNode: (id) => set({ selectedNode: id }),
}));
