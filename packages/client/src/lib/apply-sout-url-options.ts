import { clampTtl } from './clamp-ttl';
import { parseSoutDestination } from './parse-sout-destination';

/** TTL is an ffmpeg udp-protocol option carried in the URL query.
 * Other schemes keep the URL and report a warning instead of
 * silently dropping the setting. */
export function applySoutUrlOptions(
  url: string,
  options: { ttl?: number | null },
): { url: string; warnings: string[] } {
  const ttl = clampTtl(options.ttl);
  if (ttl === null) return { url, warnings: [] };
  const parsed = parseSoutDestination(url);
  if (!parsed.ok) return { url, warnings: [parsed.reason] };
  if (!['udp', 'rtp'].includes(parsed.destination.scheme))
    return {
      url,
      warnings: [`TTL applies to udp/rtp destinations, not ${parsed.destination.scheme}`],
    };
  const target = new URL(url);
  target.searchParams.set('ttl', String(ttl));
  return { url: target.toString(), warnings: [] };
}
