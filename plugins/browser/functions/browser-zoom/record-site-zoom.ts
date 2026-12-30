import { siteOrigin } from '@dockflow/plugin-browser/functions/browser-zoom/site-origin';

/**
 * Map with a site's zoom remembered; returning to the default forgets the
 * entry so the site follows future default changes again.
 */
export function recordSiteZoom(
  map: Record<string, number>,
  url: string,
  factor: number,
  fallback: number,
): Record<string, number> {
  const origin = siteOrigin(url);
  if (!origin) return map;
  const next = { ...map };
  if (Math.abs(factor - fallback) < 0.001) delete next[origin];
  else next[origin] = factor;
  return next;
}
