import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { SOUT_SCHEMES } from './video-convert';

export function validateSoutUrl(url: string): { ok: boolean; reason?: string } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    ignoreCaughtError(
      'validate sout url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return { ok: false, reason: 'Not a valid URL' };
  }
  const scheme = parsed.protocol.replace(':', '');
  if (!(SOUT_SCHEMES as readonly string[]).includes(scheme))
    return {
      ok: false,
      reason: `Scheme ${scheme} not supported for stream-out (rtmp/rtmps/srt/udp/rtp)`,
    };
  if (!parsed.hostname) return { ok: false, reason: 'Missing destination host' };
  return { ok: true };
}
