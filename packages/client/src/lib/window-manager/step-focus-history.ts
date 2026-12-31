import type { FocusHistory } from './focus-policy';

/** Step back/forward, skipping entries whose panel no longer exists. */
export function stepFocusHistory(
  history: FocusHistory,
  delta: -1 | 1,
  exists: (panelId: string) => boolean,
): { history: FocusHistory; panelId: string | null } {
  let index = history.index + delta;
  while (index >= 0 && index < history.entries.length) {
    const panelId = history.entries[index];
    if (panelId && exists(panelId)) return { history: { ...history, index }, panelId };
    index += delta;
  }
  return { history, panelId: null };
}
