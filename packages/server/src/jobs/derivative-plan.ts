/**
 * Upload-flow derivative plan (database.md §9): which regenerable
 * derivatives an uploaded blob gets queued for, decided from the
 * declared content type first and the file-name extension only when
 * the type is missing or generic. Images get a thumbnail, audio a
 * waveform, video a proxy plus an HLS rendition. Anything else gets none — no job is
 * queued for bytes no producer can read, and a mislabelled upload
 * dead-letters visibly in its producer instead of completing empty.
 */
export type DerivativeKind = 'thumbnail' | 'waveform' | 'proxy' | 'hls';

const EXTENSION_KINDS: Record<string, DerivativeKind> = {
  png: 'thumbnail',
  jpg: 'thumbnail',
  jpeg: 'thumbnail',
  gif: 'thumbnail',
  webp: 'thumbnail',
  avif: 'thumbnail',
  bmp: 'thumbnail',
  tif: 'thumbnail',
  tiff: 'thumbnail',
  svg: 'thumbnail',
  mp3: 'waveform',
  wav: 'waveform',
  wave: 'waveform',
  flac: 'waveform',
  ogg: 'waveform',
  oga: 'waveform',
  opus: 'waveform',
  m4a: 'waveform',
  aac: 'waveform',
  aif: 'waveform',
  aiff: 'waveform',
  mp4: 'proxy',
  m4v: 'proxy',
  webm: 'proxy',
  mov: 'proxy',
  mkv: 'proxy',
  avi: 'proxy',
};

export function derivativeKindsForUpload(input: {
  contentType?: string | null | undefined;
  name?: string | null | undefined;
}): DerivativeKind[] {
  const contentType = (input.contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (contentType.startsWith('image/')) return ['thumbnail'];
  if (contentType.startsWith('audio/')) return ['waveform'];
  if (contentType.startsWith('video/')) return ['proxy', 'hls'];
  if (contentType && contentType !== 'application/octet-stream') return [];
  const extension = (input.name ?? '').trim().toLowerCase().split('.').pop() ?? '';
  const kind = EXTENSION_KINDS[extension];
  if (!kind) return [];
  return kind === 'proxy' ? ['proxy', 'hls'] : [kind];
}
