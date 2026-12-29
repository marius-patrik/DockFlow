import { createHash } from 'node:crypto';

/**
 * Audioscrobbler api_sig: MD5 of the alphabetically sorted
 * name+value concatenation (format/callback excluded) with the
 * shared secret appended — the Last.fm/Libre.fm signing rule.
 */
export function signAudioscrobblerParams(
  params: Record<string, string>,
  sharedSecret: string,
): string {
  const base = Object.keys(params)
    .filter((key) => key !== 'format' && key !== 'callback')
    .sort()
    .map((key) => `${key}${params[key]}`)
    .join('');
  return createHash('md5').update(`${base}${sharedSecret}`, 'utf8').digest('hex');
}
