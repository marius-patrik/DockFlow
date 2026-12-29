import { getSettingsValues } from '@/lib/settings';

export function clipboardSetting<T>(key: string, fallback: T): T {
  try {
    const value = getSettingsValues()[key];
    return (value === undefined ? fallback : value) as T;
  } catch {
    return fallback;
  }
}
