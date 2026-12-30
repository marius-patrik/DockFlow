import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { text } from './music-remote-sources-text';

export function httpsUrl(value: unknown): string | null {
  const raw = text(value, 2000);
  if (!raw) return null;
  try {
    const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch (error) {
    ignoreCaughtError(
      'clean remote source url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}
