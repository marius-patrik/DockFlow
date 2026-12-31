import { OPTIONS, type PreferenceKind } from './preferences';

export function fieldKind(key: string, value: unknown): PreferenceKind {
  if (OPTIONS[key]) return 'select';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string' && value.startsWith('#')) return 'color';
  return 'text';
}
