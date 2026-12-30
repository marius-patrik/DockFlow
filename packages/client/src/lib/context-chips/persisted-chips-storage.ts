export const CONTEXT_CHIPS_STORAGE_KEY = 'dockflow-context-chips-v1';

/** Minimal storage surface, injectable for tests. */
export interface ChipStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}
