import type { CustomEqPreset } from './music-settings';

export function deleteCustomEqPreset(
  presets: readonly CustomEqPreset[],
  name: string,
): CustomEqPreset[] {
  return presets.filter((p) => p.name.toLowerCase() !== name.trim().toLowerCase());
}
