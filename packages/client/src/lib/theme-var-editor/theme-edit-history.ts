/**
 * Undo/redo history for theme-variable edits (UX §15): snapshots of
 * the overrides record, capped, with consecutive identical snapshots
 * collapsed (colour-picker drags emit many). Pure and generic over
 * the snapshot shape so the editor owns persistence.
 */
export interface ThemeEditHistory<T> {
  past: T[];
  future: T[];
}

export const THEME_HISTORY_LIMIT = 50;

export function emptyThemeEditHistory<T>(): ThemeEditHistory<T> {
  return { past: [], future: [] };
}

/** Record `previous` as undoable; a fresh edit clears the redo stack. */
export function recordThemeEdit<T>(
  history: ThemeEditHistory<T>,
  previous: T,
  same: (a: T, b: T) => boolean,
): ThemeEditHistory<T> {
  const last = history.past[history.past.length - 1];
  if (last !== undefined && same(last, previous)) return { past: history.past, future: [] };
  return {
    past: [...history.past, previous].slice(-THEME_HISTORY_LIMIT),
    future: [],
  };
}

export function undoThemeEdit<T>(
  history: ThemeEditHistory<T>,
  current: T,
): { history: ThemeEditHistory<T>; value: T } | null {
  const value = history.past[history.past.length - 1];
  if (value === undefined) return null;
  return {
    history: { past: history.past.slice(0, -1), future: [current, ...history.future] },
    value,
  };
}

export function redoThemeEdit<T>(
  history: ThemeEditHistory<T>,
  current: T,
): { history: ThemeEditHistory<T>; value: T } | null {
  const value = history.future[0];
  if (value === undefined) return null;
  return {
    history: { past: [...history.past, current], future: history.future.slice(1) },
    value,
  };
}
