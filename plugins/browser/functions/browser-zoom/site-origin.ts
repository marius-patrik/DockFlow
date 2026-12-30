import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/** Origin a per-site zoom preference belongs to; null for non-web pages. */
export function siteOrigin(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.origin : null;
  } catch (error) {
    ignoreCaughtError('parse site origin', error, 'a non-URL page has no zoom origin');
    return null;
  }
}
