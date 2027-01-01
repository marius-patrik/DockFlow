import type { SettingKey } from '@/lib/settings-defaults';
import type { DensityRegion } from './resolve-region-density';

/** Settings key for one region's density override. */
export function regionDensityKey(region: DensityRegion): SettingKey {
  return `appearance.density${(region[0] ?? '').toUpperCase()}${region.slice(1)}` as SettingKey;
}
