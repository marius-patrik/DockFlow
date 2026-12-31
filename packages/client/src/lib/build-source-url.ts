import type { VideoExtension } from './video-extensions';

export function buildSourceUrl(ext: VideoExtension, query: string): string | null {
  if (!ext.source) return null;
  return ext.source.urlTemplate.replaceAll('{query}', encodeURIComponent(query));
}
