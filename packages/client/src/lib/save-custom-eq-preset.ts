import { EQ_PRESETS } from '@dockflow/plugin-music/functions/music-playback';
import type { CustomEqPreset } from '@dockflow/plugin-music/functions/music-settings';
import { clampEqGains } from '@/lib/clamp-eq-gains';

export function saveCustomEqPreset(
  presets: readonly CustomEqPreset[],
  name: string,
  gains: readonly number[],
): CustomEqPreset[] {
  const trimmed = name.trim().slice(0, 60);
  if (!trimmed || trimmed.toLowerCase() in EQ_PRESETS) return [...presets];
  const rest = presets.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase());
  return [...rest, { name: trimmed, gains: clampEqGains(gains) }].slice(-32);
}
