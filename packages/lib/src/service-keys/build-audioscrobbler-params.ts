import type { ScrobbleListen } from './scrobble-listen';

/**
 * Audioscrobbler track.scrobble parameters (unsigned; the server
 * adds api_sig with the shared secret). Empty album is omitted, as
 * the API rejects blank optional fields on some instances.
 */
export function buildAudioscrobblerParams(
  listen: ScrobbleListen,
  apiKey: string,
  sessionKey: string,
): Record<string, string> {
  return {
    method: 'track.scrobble',
    api_key: apiKey,
    sk: sessionKey,
    artist: listen.artist,
    track: listen.title,
    timestamp: String(listen.timestampSec),
    ...(listen.album ? { album: listen.album } : {}),
  };
}
