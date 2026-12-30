import type { TabSizing } from './tab-sizing';

export function resolveTabSizing(value: unknown): TabSizing {
  return value === 'shrink' || value === 'fixed' ? value : 'fit';
}
