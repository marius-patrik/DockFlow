import { clampStartSec } from './clamp-start-sec';

/**
 * Build a share link. The link is app-relative so it works on whatever
 * origin Dockflow is served from (Mac tunnel, tailnet, Tauri); `t`
 * carries the start-at offset in seconds when non-zero.
 */
export function buildShareLink(token: string, startSec = 0): string {
  const params = new URLSearchParams({ musicShare: token });
  const start = clampStartSec(startSec);
  if (start > 0) params.set('t', String(start));
  return `/?${params.toString()}`;
}
