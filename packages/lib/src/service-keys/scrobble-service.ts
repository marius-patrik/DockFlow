/**
 * Scrobble services (music requirements): Last.fm and Libre.fm share
 * the Audioscrobbler 2.0 API (signed calls, session key from the web
 * auth token flow); ListenBrainz takes a per-user token. Endpoints
 * are defaults — the account config may override the base URL (a
 * self-hosted GNU FM / ListenBrainz instance), so no operator's
 * instance is special-cased.
 */
export const SCROBBLE_SERVICES = ['lastfm', 'listenbrainz', 'librefm'] as const;
export type ScrobbleService = (typeof SCROBBLE_SERVICES)[number];

export function isScrobbleService(value: string): value is ScrobbleService {
  return (SCROBBLE_SERVICES as readonly string[]).includes(value);
}

export interface ScrobbleServiceInfo {
  /** Audioscrobbler-signed API (Last.fm/Libre.fm) or ListenBrainz token API. */
  kind: 'audioscrobbler' | 'listenbrainz';
  /** Default API base; config.baseUrl overrides it. */
  apiBaseUrl: string;
  /** Web authorisation page for the token flow (audioscrobbler only). */
  authUrl: string | null;
}

export const SCROBBLE_SERVICE_INFO: Record<ScrobbleService, ScrobbleServiceInfo> = {
  lastfm: {
    kind: 'audioscrobbler',
    apiBaseUrl: 'https://ws.audioscrobbler.com/2.0/',
    authUrl: 'https://www.last.fm/api/auth/',
  },
  librefm: {
    kind: 'audioscrobbler',
    apiBaseUrl: 'https://libre.fm/2.0/',
    authUrl: 'https://libre.fm/api/auth/',
  },
  listenbrainz: {
    kind: 'listenbrainz',
    apiBaseUrl: 'https://api.listenbrainz.org',
    authUrl: null,
  },
};
