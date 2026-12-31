import type { CatalogueHitAction } from './music-catalogue-depth';

export function catalogueHitActions(hit: {
  title: string;
  artist: string;
  album?: string;
  previewUrl?: string | null;
  providers?: string[];
  owned?: boolean;
  wishlisted?: boolean;
}): CatalogueHitAction[] {
  const providers = hit.providers ?? [];
  const freeProvider = providers.some((p) => ['archive', 'audius', 'jamendo'].includes(p));
  return [
    {
      id: 'preview',
      enabled: Boolean(hit.previewUrl),
      reason: hit.previewUrl ? 'Provider preview available' : 'No preview from providers',
    },
    {
      id: 'freeStream',
      enabled: freeProvider,
      reason: freeProvider ? 'Free provider copy' : 'No free-provider copy matched yet',
    },
    {
      id: 'youtubeMatch',
      enabled: Boolean(hit.artist && hit.title),
      reason: 'Scored YouTube candidates',
    },
    { id: 'importLocal', enabled: true, reason: 'Pick a local file for this recording' },
    { id: 'acquireLink', enabled: true, reason: 'Paste a magnet/YouTube/HTTP link' },
    {
      id: 'addToPlaylist',
      enabled: Boolean(hit.owned),
      reason: hit.owned ? 'Owned copy can join playlists' : 'Acquire or import first',
    },
    {
      id: 'addToWishlist',
      enabled: !hit.owned && !hit.wishlisted,
      reason: hit.owned
        ? 'Already owned'
        : hit.wishlisted
          ? 'Already on wishlist'
          : 'Track until a source appears',
    },
    { id: 'artistPage', enabled: Boolean(hit.artist), reason: 'Discography, aliases, credits' },
    { id: 'albumPage', enabled: Boolean(hit.album), reason: 'Tracklist, label, ISRC, credits' },
    { id: 'lyrics', enabled: Boolean(hit.artist && hit.title), reason: 'LRCLIB synced/plain' },
  ];
}
