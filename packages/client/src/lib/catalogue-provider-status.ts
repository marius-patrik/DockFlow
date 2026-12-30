import type { CatalogueProviderStatus } from './music-catalogue-depth';

export function catalogueProviderStatus(env: {
  discogsToken?: string | undefined;
}): CatalogueProviderStatus[] {
  const discogsReady = Boolean(env.discogsToken?.trim());
  return [
    { id: 'musicbrainz', state: 'ready', env: null, note: 'Recordings, artists, releases, ISRC' },
    { id: 'deezer', state: 'ready', env: null, note: 'Tracks, previews, artwork, ISRC' },
    { id: 'itunes', state: 'ready', env: null, note: 'Tracks, previews, artwork, explicitness' },
    {
      id: 'discogs',
      state: discogsReady ? 'ready' : 'needs-key',
      env: discogsReady ? null : 'DISCOGS_TOKEN',
      note: discogsReady
        ? 'Releases/masters with label, catalogue number, have/want'
        : 'Discogs search needs a personal token in .env',
    },
    { id: 'lrclib', state: 'ready', env: null, note: 'Synced and plain lyrics' },
  ];
}
