import { clampEqGains } from '@dockflow/lib/clamp-eq-gains';
import { EQ_PRESETS } from '@dockflow/lib/video-audio';

export function eqPresetName(gains: readonly number[]): string {
  const clamped = clampEqGains(gains);
  for (const [name, preset] of Object.entries(EQ_PRESETS)) {
    if (preset.every((value, i) => value === clamped[i])) return name;
  }
  return 'custom';
}
