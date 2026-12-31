import { ANIMATION_CATALOGUE } from '@dockflow/plugin-slide/functions/slide-animations';

/** presetID per category:effect (slice 17, from engine catalogue). */
export const ANIMATION_PRESET_IDS: Record<string, number> = Object.fromEntries(
  ANIMATION_CATALOGUE.map((e) => [`${e.category}:${e.id}`, e.presetId]),
);

export const PRESET_CLASS: Record<string, string> = {
  entrance: 'entr',
  emphasis: 'emph',
  exit: 'exit',
  path: 'path',
};

export function effectForPreset(
  presetClass: string,
  presetId: number,
): { category: string; effect: string } | undefined {
  const category = Object.entries(PRESET_CLASS).find(([, v]) => v === presetClass)?.[0];
  if (!category) return undefined;
  const info = ANIMATION_CATALOGUE.find((e) => e.category === category && e.presetId === presetId);
  return info ? { category, effect: info.id } : undefined;
}
