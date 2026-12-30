import type { VideoPreferenceArea, VideoPreferenceDefinition } from './video-preference-catalogue';

export const num = (
  key: string,
  area: VideoPreferenceArea,
  label: string,
  description: string,
  def: number,
  min: number,
  max: number,
  step = 1,
  advanced = false,
): VideoPreferenceDefinition => ({
  key: `video.${key}`,
  area,
  label,
  description,
  type: 'number',
  default: def,
  min,
  max,
  step,
  advanced,
});
