/**
 * Library browsing depth (slice 36, .agents/plans/music-browsing-depth.md):
 * album/artist/genre/composer pages, album-vs-track artist grouping,
 * folder tree, filter chips, column chooser, alphabet jump, grid
 * density — pure functions over library tracks, shared by panel,
 * server procedures and tests.
 */
import {
  foldLibraryText,
  groupAlbums,
  type LibraryTrackLike,
  sortLibraryTracks,
} from '@dockflow/lib/music-library';
import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/normalize-extended-metadata';
import { splitArtists } from '@dockflow/plugin-music/functions/music-metadata-depth/split-artists';

export interface BrowsingTrack extends LibraryTrackLike {
  playCount?: number;
  explicit?: boolean;
  downloaded?: boolean;
  location?: string | null;
  bitrateKbps?: number | null;
}

export const LOSSLESS_FORMATS = new Set([
  'flac',
  'alac',
  'wav',
  'aiff',
  'ape',
  'dsf',
  'dff',
  'wv',
  'tta',
]);
export function isLosslessTrack(track: BrowsingTrack): boolean {
  return LOSSLESS_FORMATS.has((track.format ?? '').toLowerCase().replace(/^\./, ''));
}

function albumArtistOf(track: BrowsingTrack): string {
  return track.albumArtist?.trim() || track.artist.trim() || 'Unknown artist';
}
function totalDuration(tracks: BrowsingTrack[]): number {
  return tracks.reduce((sum, track) => sum + (track.durationMs ?? 0), 0);
}
function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) =>
    foldLibraryText(a).localeCompare(foldLibraryText(b)),
  );
}

export type ArtistGroupingMode = 'album' | 'track';
export interface BrowsingArtistGroup {
  name: string;
  trackCount: number;
  albumCount: number;
  totalDurationMs: number;
  artworkUrl: string | null;
}

/** Album-artist vs track-artist toggle: track mode splits featured
 *  credits so guests get their own group. */
export function browsingArtistGroups(
  tracks: BrowsingTrack[],
  mode: ArtistGroupingMode,
): BrowsingArtistGroup[] {
  const groups = new Map<string, { name: string; tracks: BrowsingTrack[] }>();
  for (const track of tracks) {
    const names =
      mode === 'album'
        ? [albumArtistOf(track)]
        : splitArtists(track.artist).length
          ? splitArtists(track.artist)
          : ['Unknown artist'];
    for (const name of names) {
      const key = foldLibraryText(name);
      const group = groups.get(key) ?? { name, tracks: [] };
      group.tracks.push(track);
      groups.set(key, group);
    }
  }
  return [...groups.values()]
    .map((group) => ({
      name: group.name,
      trackCount: group.tracks.length,
      albumCount: new Set(group.tracks.map((t) => foldLibraryText(t.album))).size,
      totalDurationMs: totalDuration(group.tracks),
      artworkUrl: group.tracks.find((t) => t.artworkUrl)?.artworkUrl ?? null,
    }))
    .sort((a, b) => foldLibraryText(a.name).localeCompare(foldLibraryText(b.name)));
}

export interface AlbumPage {
  album: string;
  artist: string;
  artworkUrl: string | null;
  discs: Array<{ discNo: number; tracks: BrowsingTrack[] }>;
  trackCount: number;
  totalDurationMs: number;
  credits: {
    composers: string[];
    genres: string[];
    years: number[];
    formats: string[];
    labels: string[];
    catalogueNumbers: string[];
  };
  moreByArtist: Array<{ album: string; artist: string; trackCount: number; year: number | null }>;
}

export function albumPage(tracks: BrowsingTrack[], album: string, artist = ''): AlbumPage | null {
  const foldedAlbum = foldLibraryText(album);
  const foldedArtist = foldLibraryText(artist);
  const mine = tracks
    .filter(
      (track) =>
        foldLibraryText(track.album) === foldedAlbum &&
        (!foldedArtist || foldLibraryText(albumArtistOf(track)) === foldedArtist),
    )
    .sort(
      (a, b) =>
        (a.discNo ?? 1) - (b.discNo ?? 1) ||
        (a.trackNo ?? 999) - (b.trackNo ?? 999) ||
        foldLibraryText(a.title).localeCompare(foldLibraryText(b.title)),
    );
  if (!mine.length) return null;
  const pageArtist = albumArtistOf(mine[0] as BrowsingTrack);
  const discs = new Map<number, BrowsingTrack[]>();
  for (const track of mine) {
    const disc = track.discNo ?? 1;
    discs.set(disc, [...(discs.get(disc) ?? []), track]);
  }
  const extended = mine.map((track) => normalizeExtendedMetadata(track.extendedMetadata));
  return {
    album: (mine[0] as BrowsingTrack).album,
    artist: pageArtist,
    artworkUrl: mine.find((t) => t.artworkUrl)?.artworkUrl ?? null,
    discs: [...discs.entries()]
      .sort(([a], [b]) => a - b)
      .map(([discNo, discTracks]) => ({ discNo, tracks: discTracks })),
    trackCount: mine.length,
    totalDurationMs: totalDuration(mine),
    credits: {
      composers: unique(mine.map((t) => t.composer?.trim() ?? '')),
      genres: unique(mine.map((t) => t.genre?.trim() ?? '')),
      years: [...new Set(mine.map((t) => t.year ?? 0).filter(Boolean))].sort(),
      formats: unique(mine.map((t) => t.format ?? '')),
      labels: unique(extended.map((e) => e.label)),
      catalogueNumbers: unique(extended.map((e) => e.catalogueNumber)),
    },
    moreByArtist: groupAlbums(
      tracks.filter(
        (track) =>
          foldLibraryText(albumArtistOf(track)) === foldLibraryText(pageArtist) &&
          foldLibraryText(track.album) !== foldedAlbum,
      ),
    ).map((group) => ({
      album: group.album,
      artist: group.artist,
      trackCount: group.tracks.length,
      year: group.tracks.find((t) => t.year)?.year ?? null,
    })),
  };
}

function topTracks(tracks: BrowsingTrack[], limit = 10): BrowsingTrack[] {
  return [...tracks]
    .sort(
      (a, b) =>
        (b.playCount ?? 0) - (a.playCount ?? 0) ||
        (b.rating ?? 0) - (a.rating ?? 0) ||
        Number(b.favourite) - Number(a.favourite) ||
        foldLibraryText(a.title).localeCompare(foldLibraryText(b.title)),
    )
    .slice(0, limit);
}

export interface ArtistPage {
  artist: string;
  trackCount: number;
  totalDurationMs: number;
  topTracks: BrowsingTrack[];
  albums: Array<{ album: string; trackCount: number; year: number | null }>;
  singlesAndEps: Array<{ album: string; trackCount: number; year: number | null }>;
  appearsOn: BrowsingTrack[];
  genres: string[];
  similarArtists: Array<{ name: string; sharedGenres: string[] }>;
}

export function artistPage(tracks: BrowsingTrack[], artist: string): ArtistPage | null {
  const folded = foldLibraryText(artist);
  const own = tracks.filter((track) => foldLibraryText(albumArtistOf(track)) === folded);
  const appearsOn = tracks.filter(
    (track) =>
      foldLibraryText(albumArtistOf(track)) !== folded &&
      splitArtists(track.artist).some((name) => foldLibraryText(name) === folded),
  );
  if (!own.length && !appearsOn.length) return null;
  const albums: ArtistPage['albums'] = [];
  const singlesAndEps: ArtistPage['singlesAndEps'] = [];
  for (const group of groupAlbums(own)) {
    const entry = {
      album: group.album,
      trackCount: group.tracks.length,
      year: group.tracks.find((t) => t.year)?.year ?? null,
    };
    if (group.tracks.length <= 3 || totalDuration(group.tracks) <= 30 * 60_000) {
      singlesAndEps.push(entry);
    } else {
      albums.push(entry);
    }
  }
  const genres = unique(own.map((t) => t.genre?.trim() ?? ''));
  const genreSet = new Set(genres.map(foldLibraryText));
  const similar = new Map<string, Set<string>>();
  for (const track of tracks) {
    const name = albumArtistOf(track);
    if (foldLibraryText(name) === folded) continue;
    const genre = track.genre?.trim() ?? '';
    if (!genre || !genreSet.has(foldLibraryText(genre))) continue;
    const set = similar.get(name) ?? new Set<string>();
    set.add(genre);
    similar.set(name, set);
  }
  return {
    artist: own[0] ? albumArtistOf(own[0]) : artist,
    trackCount: own.length,
    totalDurationMs: totalDuration(own),
    topTracks: topTracks(own),
    albums,
    singlesAndEps,
    appearsOn,
    genres,
    similarArtists: [...similar.entries()]
      .map(([name, shared]) => ({ name, sharedGenres: [...shared].sort() }))
      .sort((a, b) => b.sharedGenres.length - a.sharedGenres.length || a.name.localeCompare(b.name))
      .slice(0, 10),
  };
}

export interface GenrePage {
  genre: string;
  trackCount: number;
  albums: Array<{ album: string; artist: string; trackCount: number }>;
  artists: string[];
  radioSeeds: BrowsingTrack[];
}
export function genrePage(tracks: BrowsingTrack[], genre: string): GenrePage | null {
  const mine = tracks.filter(
    (t) => foldLibraryText(t.genre?.trim() ?? '') === foldLibraryText(genre),
  );
  if (!mine.length) return null;
  return {
    genre: (mine[0] as BrowsingTrack).genre?.trim() || genre,
    trackCount: mine.length,
    albums: groupAlbums(mine).map((g) => ({
      album: g.album,
      artist: g.artist,
      trackCount: g.tracks.length,
    })),
    artists: unique(mine.map(albumArtistOf)),
    radioSeeds: topTracks(mine, 25),
  };
}

export interface ComposerPage {
  composer: string;
  trackCount: number;
  works: Array<{ work: string; tracks: BrowsingTrack[] }>;
  recordings: BrowsingTrack[];
}
export function composerPage(tracks: BrowsingTrack[], composer: string): ComposerPage | null {
  const mine = tracks.filter(
    (t) => foldLibraryText(t.composer?.trim() ?? '') === foldLibraryText(composer),
  );
  if (!mine.length) return null;
  const works = new Map<string, BrowsingTrack[]>();
  for (const track of mine) {
    const work = normalizeExtendedMetadata(track.extendedMetadata).work || track.album || '—';
    works.set(work, [...(works.get(work) ?? []), track]);
  }
  return {
    composer: (mine[0] as BrowsingTrack).composer?.trim() || composer,
    trackCount: mine.length,
    works: [...works.entries()]
      .map(([work, workTracks]) => ({ work, tracks: workTracks }))
      .sort((a, b) => foldLibraryText(a.work).localeCompare(foldLibraryText(b.work))),
    recordings: sortLibraryTracks(mine, 'album'),
  };
}

export interface FolderNode {
  name: string;
  path: string;
  trackCount: number;
  totalDurationMs: number;
  trackIds: number[];
  children: FolderNode[];
}
/** Filesystem tree from track locations; folder trackIds include
 *  descendants so a folder plays as a unit. */
export function folderTree(tracks: BrowsingTrack[]): FolderNode[] {
  const root: FolderNode = {
    name: '',
    path: '',
    trackCount: 0,
    totalDurationMs: 0,
    trackIds: [],
    children: [],
  };
  for (const track of tracks) {
    const location = (track.location ?? '').replace(/\\/g, '/');
    const parts = location.split('/').filter(Boolean);
    if (parts.length < 2) continue;
    let node = root;
    for (const part of parts.slice(0, -1)) {
      const path = node.path ? `${node.path}/${part}` : part;
      let child = node.children.find((c) => c.path === path);
      if (!child) {
        child = { name: part, path, trackCount: 0, totalDurationMs: 0, trackIds: [], children: [] };
        node.children.push(child);
      }
      node = child;
      node.trackCount += 1;
      node.totalDurationMs += track.durationMs ?? 0;
      node.trackIds.push(track.id);
    }
  }
  const sortNodes = (nodes: FolderNode[]) => {
    nodes.sort((a, b) => foldLibraryText(a.name).localeCompare(foldLibraryText(b.name)));
    for (const node of nodes) sortNodes(node.children);
  };
  sortNodes(root.children);
  return root.children;
}

export type FilterChip = 'lossless' | 'favourites' | 'downloaded' | 'explicit' | 'clean';
export function applyFilterChips(
  tracks: BrowsingTrack[],
  chips: FilterChip[],
  decade: number | null = null,
): BrowsingTrack[] {
  return tracks.filter((track) => {
    for (const chip of chips) {
      if (chip === 'lossless' && !isLosslessTrack(track)) return false;
      if (chip === 'favourites' && !track.favourite) return false;
      if (chip === 'downloaded' && !(track.downloaded || track.residency !== 'remote'))
        return false;
      if (chip === 'explicit' && !track.explicit) return false;
      if (chip === 'clean' && track.explicit) return false;
    }
    if (decade !== null && Math.floor((track.year ?? 0) / 10) * 10 !== decade) return false;
    return true;
  });
}

export const BROWSING_COLUMNS = [
  'title',
  'artist',
  'album',
  'year',
  'duration',
  'plays',
  'rating',
  'bitrate',
  'format',
  'bpm',
  'key',
  'size',
  'path',
] as const;
export type BrowsingColumn = (typeof BROWSING_COLUMNS)[number];
export function parseVisibleColumns(value: unknown): BrowsingColumn[] {
  const wanted = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const seen = new Set<BrowsingColumn>(['title']);
  for (const entry of wanted) {
    const column = String(entry).trim() as BrowsingColumn;
    if ((BROWSING_COLUMNS as readonly string[]).includes(column)) seen.add(column);
  }
  return BROWSING_COLUMNS.filter((column) => seen.has(column));
}
export function browsingColumnValue(track: BrowsingTrack, column: BrowsingColumn): string {
  switch (column) {
    case 'title':
      return track.title;
    case 'artist':
      return track.artist;
    case 'album':
      return track.album;
    case 'year':
      return track.year ? String(track.year) : '';
    case 'duration':
      return track.durationMs ? `${Math.round(track.durationMs / 1000)}s` : '';
    case 'plays':
      return String(track.playCount ?? 0);
    case 'rating':
      return track.rating ? '★'.repeat(Math.min(5, track.rating)) : '';
    case 'bitrate':
      return track.bitrateKbps ? `${track.bitrateKbps} kbps` : '';
    case 'format':
      return track.format ?? '';
    case 'bpm':
      return track.bpm ? String(track.bpm) : '';
    case 'key':
      return track.musicalKey ?? '';
    case 'size':
      return track.sizeBytes ? `${(track.sizeBytes / 1_048_576).toFixed(1)} MB` : '';
    case 'path':
      return track.location ?? '';
  }
}

/** First index per folded initial for the alphabet jump scrubber. */
export function alphabetJumpIndex(names: string[]): Array<{ letter: string; index: number }> {
  const seen = new Map<string, number>();
  names.forEach((name, index) => {
    const first = foldLibraryText(name).charAt(0).toUpperCase();
    const letter = /[A-Z]/.test(first) ? first : '#';
    if (!seen.has(letter)) seen.set(letter, index);
  });
  return [...seen.entries()]
    .map(([letter, index]) => ({ letter, index }))
    .sort((a, b) => a.index - b.index);
}

export type GridDensity = 'compact' | 'comfortable' | 'large';
export function parseGridDensity(value: unknown): { density: GridDensity; artworkPx: number } {
  const density: GridDensity = value === 'compact' || value === 'large' ? value : 'comfortable';
  return { density, artworkPx: density === 'compact' ? 96 : density === 'large' ? 192 : 144 };
}

export function sortBrowsingTracks(
  tracks: BrowsingTrack[],
  sort: 'playCount' | Parameters<typeof sortLibraryTracks>[1],
): BrowsingTrack[] {
  if (sort === 'playCount') return topTracks(tracks, tracks.length);
  return sortLibraryTracks(tracks, sort);
}
