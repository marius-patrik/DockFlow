import type { ThemeEditHistory } from './theme-edit-history';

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
