import { explicitLabel } from '@dockflow/client/lib/explicit-label';
import { parseDiscogsResults } from '@dockflow/client/lib/parse-discogs-results';
import { mergeCatalogueTracks } from './merge-catalogue-tracks';
import type { CatalogueTrack, DeezerTrack, ItunesTrack, MbRecording } from './music-catalogue';
import { discogsToken } from './music-catalogue-depth';
import { fetchJson } from './music-catalogue-fetch-json';
import { musicRemoteFetchJson } from './music-remote-fetch-json';

export async function searchCatalogue(
  query: string,
  limit = 25,
  sourcePriority: readonly string[] = [],
): Promise<CatalogueTrack[]> {
  const q = encodeURIComponent(query);
  const token = discogsToken();
  const [mb, deezer, itunes, discogs] = await Promise.all([
    fetchJson<{ recordings?: MbRecording[] }>(
      'musicbrainz',
      `https://musicbrainz.org/ws/2/recording/?query=${q}&fmt=json&limit=${limit}`,
    ),
    fetchJson<{ data?: DeezerTrack[] | undefined }>(
      'deezer',
      `https://api.deezer.com/search?q=${q}&limit=${limit}`,
    ),
    fetchJson<{ results?: ItunesTrack[] }>(
      'itunes',
      `https://itunes.apple.com/search?term=${q}&entity=song&limit=${limit}`,
    ),
    // Discogs search requires a personal token (slice 35); without
    // DISCOGS_TOKEN in .env the provider reports needs-key and is
    // skipped here, never faked.
    token
      ? musicRemoteFetchJson<unknown>(
          'discogs',
          `https://api.discogs.com/database/search?q=${q}&type=release&per_page=${limit}`,
          [['authorization', `Discogs token=${token}`]],
        )
      : Promise.resolve(null),
  ]);
  const tracks: CatalogueTrack[] = [];
  for (const r of mb?.recordings ?? []) {
    tracks.push({
      title: r.title,
      artist: (r['artist-credit'] ?? []).map((a) => a.name).join(', '),
      album: r.releases?.[0]?.title ?? '',
      durationMs: r.length ?? null,
      isrc: r.isrcs?.[0] ?? null,
      artworkUrl: r.releases?.[0]
        ? `https://coverartarchive.org/release/${r.releases[0].id}/front-250`
        : null,
      previewUrl: null,
      providers: ['musicbrainz'],
      externalRefs: [
        { provider: 'musicbrainz', id: r.id, url: `https://musicbrainz.org/recording/${r.id}` },
      ],
      explicitness: explicitLabel({ title: r.title, album: r.releases?.[0]?.title }),
      score: r.score ?? 0,
    });
  }
  for (const t of deezer?.data ?? []) {
    tracks.push({
      title: t.title,
      artist: t.artist.name,
      album: t.album.title,
      durationMs: t.duration * 1000,
      isrc: t.isrc ?? null,
      artworkUrl: t.album.cover_medium ?? null,
      previewUrl: t.preview || null,
      providers: ['deezer'],
      externalRefs: [{ provider: 'deezer', id: String(t.id), url: t.link }],
      explicitness: explicitLabel({ title: t.title, album: t.album.title }),
      score: 40,
    });
  }
  for (const t of itunes?.results ?? []) {
    tracks.push({
      title: t.trackName,
      artist: t.artistName,
      album: t.collectionName ?? '',
      durationMs: t.trackTimeMillis ?? null,
      isrc: null,
      artworkUrl: t.artworkUrl100?.replace('100x100', '300x300') ?? null,
      previewUrl: t.previewUrl ?? null,
      providers: ['itunes'],
      externalRefs: [{ provider: 'itunes', id: String(t.trackId), url: t.trackViewUrl ?? '' }],
      explicitness: explicitLabel({
        title: t.trackName,
        album: t.collectionName,
        providerExplicitness: t.trackExplicitness,
      }),
      score: 40,
    });
  }
  for (const hit of parseDiscogsResults(discogs)) {
    tracks.push({
      title: hit.title,
      artist: hit.artist,
      album: hit.album,
      durationMs: null,
      isrc: null,
      artworkUrl: hit.artworkUrl,
      previewUrl: null,
      providers: ['discogs'],
      externalRefs: [hit.externalRef],
      explicitness: explicitLabel({ title: hit.title, album: hit.album }),
      score: 35,
    });
  }
  return mergeCatalogueTracks(tracks, query, sourcePriority).slice(0, limit);
}
