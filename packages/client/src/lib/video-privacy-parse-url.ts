import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function parseUrl(input: string): URL | null {
  try {
    return new URL(input.trim());
  } catch (error) {
    ignoreCaughtError('parse url', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
}
