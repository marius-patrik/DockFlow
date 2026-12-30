import type { ScrobbleListen } from './scrobble-listen';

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
