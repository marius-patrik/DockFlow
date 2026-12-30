import type { VideoPreferenceArea, VideoPreferenceDefinition } from './video-preference-catalogue';

export const bool = (
  key: string,
  area: VideoPreferenceArea,
  label: string,
  description: string,
  def: boolean,
  advanced = false,
): VideoPreferenceDefinition => ({
  key: `video.${key}`,
  area,
  label,
  description,
  type: 'boolean',
  default: def,
  advanced,
});
