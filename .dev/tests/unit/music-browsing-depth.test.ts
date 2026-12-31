import { describe, expect, test } from 'bun:test';
import { albumPage } from '../../../packages/client/src/lib/album-page';
import { alphabetJumpIndex } from '../../../packages/client/src/lib/alphabet-jump-index';
import { applyFilterChips } from '../../../packages/client/src/lib/apply-filter-chips';
import { artistPage } from '../../../packages/client/src/lib/artist-page';
import { browsingArtistGroups } from '../../../packages/client/src/lib/browsing-artist-groups';
import { composerPage } from '../../../packages/client/src/lib/composer-page';
import { folderTree } from '../../../packages/client/src/lib/folder-tree';
import { genrePage } from '../../../packages/client/src/lib/genre-page';
import type { BrowsingTrack } from '../../../packages/client/src/lib/music-browsing-depth';
import { parseGridDensity } from '../../../packages/client/src/lib/parse-grid-density';
import { parseVisibleColumns } from '../../../packages/client/src/lib/parse-visible-columns';
import { sortBrowsingTracks } from '../../../packages/client/src/lib/sort-browsing-tracks';

let nextId = 1;
function track(patch: Partial<BrowsingTrack>): BrowsingTrack {
  return {
    id: nextId++,
    title: 'Song',
    artist: 'Yzomandias',
    album: 'Album',
    durationMs: 180_000,
    artworkUrl: null,
    residency: 'server',
    format: 'flac',
    sizeBytes: 10_000_000,
    favourite: false,
    albumArtist: 'Yzomandias',
    composer: '',
    genre: 'Hip hop',
    year: 2020,
    trackNo: 1,
    discNo: 1,
    rating: 0,
    createdAt: '2026-01-01T00:00:00Z',
    ...patch,
  };
}

const library: BrowsingTrack[] = [
  track({ title: 'A1', trackNo: 2, playCount: 5, rating: 4, location: '/music/Yzo/Album/a1.flac' }),
  track({
    title: 'A2',
    trackNo: 1,
    playCount: 50,
    favourite: true,
    location: '/music/Yzo/Album/a2.flac',
  }),
  track({ title: 'B1', album: 'Second', durationMs: 600_000, discNo: 2, trackNo: 1, year: 2023 }),
  track({ title: 'B2', album: 'Second', durationMs: 600_000, discNo: 1, trackNo: 1, year: 2023 }),
  track({ title: 'B3', album: 'Second', durationMs: 600_000, discNo: 1, trackNo: 2, year: 2023 }),
  track({ title: 'B4', album: 'Second', durationMs: 600_000, discNo: 1, trackNo: 3, year: 2023 }),
  track({ title: 'Single', album: 'One-off', year: 2024 }),
  track({
    title: 'Guest spot',
    artist: 'Someone feat. Yzomandias',
    albumArtist: 'Someone',
    album: 'Theirs',
    genre: 'Hip hop',
  }),
  track({
    title: 'Classical',
    artist: 'Orchestra',
    albumArtist: 'Orchestra',
    composer: 'Dvořák',
    genre: 'Classical',
    album: 'Symphonies',
    format: 'mp3',
    residency: 'remote',
    year: 1995,
    extendedMetadata: { work: 'Symphony No. 9' },
  }),
];

describe('music browsing depth', () => {
  test('album vs track artist grouping splits guests', () => {
    const albumMode = browsingArtistGroups(library, 'album').map((g) => g.name);
    expect(albumMode).toContain('Someone');
    const trackMode = browsingArtistGroups(library, 'track');
    const yzo = trackMode.find((g) => g.name === 'Yzomandias');
    expect(yzo?.trackCount).toBe(8);
  });

  test('album page disc order, credits, more by artist', () => {
    const page = albumPage(library, 'Second', 'Yzomandias');
    expect(page?.discs.map((d) => d.discNo)).toEqual([1, 2]);
    expect(page?.discs[0]?.tracks.map((t) => t.title)).toEqual(['B2', 'B3', 'B4']);
    expect(page?.credits.years).toEqual([2023]);
    expect(page?.moreByArtist.map((a) => a.album)).toContain('Album');
    expect(albumPage(library, 'Nope')).toBeNull();
  });

  test('artist page top tracks, singles split, appears-on, similar', () => {
    const page = artistPage(library, 'Yzomandias');
    expect(page?.topTracks[0]?.title).toBe('A2');
    expect(page?.singlesAndEps.map((a) => a.album)).toContain('One-off');
    expect(page?.albums.map((a) => a.album)).toContain('Second');
    expect(page?.appearsOn.map((t) => t.title)).toEqual(['Guest spot']);
    expect(page?.similarArtists.map((a) => a.name)).toContain('Someone');
  });

  test('genre and composer pages', () => {
    expect(genrePage(library, 'hip hop')?.artists).toContain('Yzomandias');
    const composer = composerPage(library, 'Dvořák');
    expect(composer?.works[0]?.work).toBe('Symphony No. 9');
    expect(composerPage(library, 'Nobody')).toBeNull();
  });

  test('folder tree nests with descendant counts', () => {
    const tree = folderTree(library);
    expect(tree[0]?.name).toBe('music');
    expect(tree[0]?.trackCount).toBe(2);
    expect(tree[0]?.children[0]?.children[0]?.trackIds).toHaveLength(2);
  });

  test('filter chips and decade compose', () => {
    expect(applyFilterChips(library, ['lossless']).every((t) => t.format === 'flac')).toBe(true);
    expect(applyFilterChips(library, ['favourites']).map((t) => t.title)).toEqual(['A2']);
    expect(applyFilterChips(library, [], 1990).map((t) => t.title)).toEqual(['Classical']);
    expect(applyFilterChips(library, ['downloaded']).some((t) => t.title === 'Classical')).toBe(
      false,
    );
  });

  test('columns, alphabet, density, play-count sort junk-repair', () => {
    expect(parseVisibleColumns('plays,bogus,title')).toEqual(['title', 'plays']);
    expect(parseVisibleColumns(null)).toEqual(['title']);
    expect(alphabetJumpIndex(['Žena', 'Alpha', 'Beta', '9lives'])).toEqual([
      { letter: 'Z', index: 0 },
      { letter: 'A', index: 1 },
      { letter: 'B', index: 2 },
      { letter: '#', index: 3 },
    ]);
    expect(parseGridDensity('huge')).toEqual({ density: 'comfortable', artworkPx: 144 });
    expect(sortBrowsingTracks(library, 'playCount')[0]?.title).toBe('A2');
  });
});
