import { siteOrigin } from './site-origin';

/** Zoom for a page: its site's remembered factor, else the default. */
export function resolveSiteZoom(
  map: Record<string, number>,
  url: string,
  fallback: number,
): number {
  const origin = siteOrigin(url);
  return (origin ? map[origin] : undefined) ?? fallback;
}
