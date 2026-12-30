import type { ThemeEditHistory } from './theme-edit-history';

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
