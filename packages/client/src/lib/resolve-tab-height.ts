import type { TabHeight } from './tab-sizing';

export function resolveTabHeight(value: unknown): TabHeight {
  return value === 'compact' || value === 'spacious' ? value : 'default';
}
