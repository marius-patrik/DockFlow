import type { VideoExtension } from './video-extensions';

export function buildMetadataRequest(
  ext: VideoExtension,
  input: { title: string; year?: number | null | undefined },
): string | null {
  if (!ext.metadata) return null;
  return ext.metadata.endpoint
    .replaceAll('{title}', encodeURIComponent(input.title))
    .replaceAll('{year}', input.year ? String(input.year) : '');
}
