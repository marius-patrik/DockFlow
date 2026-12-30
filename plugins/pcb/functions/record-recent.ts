import type { UsageState } from './library-manager';

export function recordRecent(state: UsageState, libId: string, at: number): UsageState {
  return {
    ...state,
    recent: [{ libId, at }, ...state.recent.filter((entry) => entry.libId !== libId)].slice(0, 50),
  };
}
