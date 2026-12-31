import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { getSettingsValues } from '@/lib/get-settings-values';

export function clipboardSetting<T>(key: string, fallback: T): T {
  try {
    const value = getSettingsValues()[key];
    return (value === undefined ? fallback : value) as T;
  } catch (error) {
    reportCaughtError(`read clipboard setting ${key}`, error);
    return fallback;
  }
}
