import { DOMAIN_PLUGIN } from './package-inventory';

/** Longest domain key matching a segment exactly or as a `-` prefix. */
export function domainPlugin(segment: string): string | undefined {
  const lower = segment.toLowerCase();
  let best: string | undefined;
  for (const key of Object.keys(DOMAIN_PLUGIN)) {
    if (lower === key || lower.startsWith(`${key}-`) || lower.startsWith(`${key}.`)) {
      if (best === undefined || key.length > best.length) best = key;
    }
  }
  return best === undefined ? undefined : DOMAIN_PLUGIN[best];
}
