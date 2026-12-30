import { EQ_PRESETS } from '@dockflow/plugin-music/functions/music-playback';
import type { CustomEqPreset } from '@dockflow/plugin-music/functions/music-settings';
import { clampEqGains } from '@/lib/clamp-eq-gains';
import { safeParse } from './music-settings-safe-parse';

export function parseCustomEqPresets(value: unknown): CustomEqPreset[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  if (!Array.isArray(raw)) return [];
  const out: CustomEqPreset[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const name = String((entry as { name?: unknown | undefined }).name ?? '')
      .trim()
      .slice(0, 60);
    const gains = (entry as { gains?: unknown }).gains;
    if (!name || !Array.isArray(gains)) continue;
    if (name.toLowerCase() in EQ_PRESETS) continue; // built-ins win
    if (out.some((p) => p.name.toLowerCase() === name.toLowerCase())) continue;
    out.push({ name, gains: clampEqGains(gains.map((g) => Number(g) || 0)) });
    if (out.length >= 32) break;
  }
  return out;
}
