import { THEME_HISTORY_LIMIT, type ThemeEditHistory } from './theme-edit-history';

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
