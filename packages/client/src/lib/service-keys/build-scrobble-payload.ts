/** One finished listen, as recorded in music history. */
export interface ScrobbleListen {
  title: string;
  artist: string;
  album: string;
  /** Unix seconds when the track started/finished playing. */
  timestampSec: number;
}

/** ListenBrainz submit-listens body for a single listen. */
export function buildListenBrainzPayload(listen: ScrobbleListen): Record<string, unknown> {
  return {
    listen_type: 'single',
    payload: [
      {
        listened_at: listen.timestampSec,
        track_metadata: {
          artist_name: listen.artist,
          track_name: listen.title,
          ...(listen.album ? { release_name: listen.album } : {}),
          additional_info: { submission_client: 'Dockflow' },
        },
      },
    ],
  };
}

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
