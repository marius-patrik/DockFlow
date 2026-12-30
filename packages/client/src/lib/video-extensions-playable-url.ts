import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function playableUrl(raw: string, baseUrl: string): string | null {
  try {
    const url = new URL(raw.trim(), baseUrl);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch (error) {
    ignoreCaughtError(
      'resolve playable url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}
