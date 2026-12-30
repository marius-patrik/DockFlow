import type { ConvertProfile } from './video-convert';

export function outputNameFor(sourceName: string, profile: ConvertProfile, suffix = ''): string {
  const base =
    sourceName
      .replace(/\.[^.]+$/, '')
      .replace(/[^\w\- ]+/g, '_')
      .trim() || 'video';
  return `${base}${suffix}.${profile.container}`;
}
