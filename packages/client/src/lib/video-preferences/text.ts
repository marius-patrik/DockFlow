import type { VideoPreferenceArea, VideoPreferenceDefinition } from './video-preference-catalogue';

export const text = (
  key: string,
  area: VideoPreferenceArea,
  label: string,
  description: string,
  def = '',
  advanced = false,
): VideoPreferenceDefinition => ({
  key: `video.${key}`,
  area,
  label,
  description,
  type: 'text',
  default: def,
  advanced,
});
