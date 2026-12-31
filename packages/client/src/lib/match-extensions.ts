import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { VideoExtension } from './video-extensions';
import { matchScore } from './video-extensions-match-score';

export function matchExtensions(extensions: VideoExtension[], rawUrl: string): VideoExtension[] {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch (error) {
    ignoreCaughtError('match extensions', error, 'an unparseable URL is the invalid-input outcome');
    return [];
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return [];
  return extensions
    .map((ext) => ({ ext, score: matchScore(ext, url) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.ext.id.localeCompare(b.ext.id))
    .map((entry) => entry.ext);
}
