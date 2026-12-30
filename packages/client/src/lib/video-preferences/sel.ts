import type { VideoPreferenceArea, VideoPreferenceDefinition } from './video-preference-catalogue';

export const sel = (
  key: string,
  area: VideoPreferenceArea,
  label: string,
  description: string,
  def: string,
  options: Array<[string, string]>,
  advanced = false,
): VideoPreferenceDefinition => ({
  key: `video.${key}`,
  area,
  label,
  description,
  type: 'select',
  default: def,
  options: options.map(([value, label]) => ({ value, label })),
  advanced,
});
