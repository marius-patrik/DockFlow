import { clampEqGains } from './clamp-eq-gains';
import { EQ_PRESETS } from './music-playback';

export function eqPresetName(gains: readonly number[]): string {
  const clamped = clampEqGains(gains);
  for (const [name, preset] of Object.entries(EQ_PRESETS)) {
    if (preset.every((value, i) => value === clamped[i])) return name;
  }
  return 'custom';
}
