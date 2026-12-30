import { VIDEO_EFFECTS, type VideoEffectDef } from './video-effects';

export function searchVideoEffects(query: string): VideoEffectDef[] {
  const folded = query.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (!folded) return VIDEO_EFFECTS;
  return VIDEO_EFFECTS.filter((effect) =>
    `${effect.kind} ${effect.label} ${effect.ffmpeg} ${effect.id}`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .includes(folded),
  );
}
