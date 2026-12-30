import { getSettingsValues } from '@/lib/get-settings-values';

export function windowGap(): number {
  const value = getSettingsValues()['general.windowGap'];
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}
