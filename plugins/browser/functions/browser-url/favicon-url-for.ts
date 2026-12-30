import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
export function faviconUrlFor(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.origin}/favicon.ico`;
  } catch (error) {
    ignoreCaughtError('parse favicon url', error, 'a non-URL page has no favicon');
    return null;
  }
}
