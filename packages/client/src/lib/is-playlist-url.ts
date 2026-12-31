import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function isPlaylistUrl(streamUrl: string): boolean {
  try {
    const path = new URL(streamUrl).pathname.toLowerCase();
    return path.endsWith('.pls') || (path.endsWith('.m3u') && !path.endsWith('.m3u8'));
  } catch (error) {
    ignoreCaughtError(
      'check playlist url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return false;
  }
}
