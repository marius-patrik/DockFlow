import type { ThemeEditHistory } from './theme-edit-history';

export function emptyThemeEditHistory<T>(): ThemeEditHistory<T> {
  return { past: [], future: [] };
}
