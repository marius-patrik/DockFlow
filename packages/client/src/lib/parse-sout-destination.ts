import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { isMulticastHost } from './is-multicast-host';
import type { SoutDestination } from './video-sout';

export function parseSoutDestination(
  url: string,
): { ok: true; destination: SoutDestination } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    ignoreCaughtError(
      'parse sout destination',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return { ok: false, reason: 'Not a valid URL' };
  }
  const scheme = parsed.protocol.replace(':', '');
  if (!['rtmp', 'rtmps', 'srt', 'udp', 'rtp'].includes(scheme))
    return {
      ok: false,
      reason: `Scheme ${scheme} not supported for stream-out (rtmp/rtmps/srt/udp/rtp)`,
    };
  if (!parsed.hostname) return { ok: false, reason: 'Missing destination host' };
  if (url.includes('|') || url.includes('\n'))
    return { ok: false, reason: 'Destination URL must not contain | or newlines' };
  return {
    ok: true,
    destination: {
      scheme,
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : null,
      multicast: isMulticastHost(parsed.hostname),
    },
  };
}
