import { describe, expect, test } from 'bun:test';
import { addToWishlist } from '../../../packages/client/src/lib/add-to-wishlist';
import { catalogueHitActions } from '../../../packages/client/src/lib/catalogue-hit-actions';
import { catalogueProviderStatus } from '../../../packages/client/src/lib/catalogue-provider-status';
import { groupDiscography } from '../../../packages/client/src/lib/group-discography';
import { parseMusicBrainzArtist } from '../../../packages/client/src/lib/music-catalogue-depth-parse-music-brainz-artist';
import { parseDiscography } from '../../../packages/client/src/lib/parse-discography';
import { parseDiscogsResults } from '../../../packages/client/src/lib/parse-discogs-results';
import { parseMusicBrainzRelease } from '../../../packages/client/src/lib/parse-music-brainz-release';
import { parseWishlist } from '../../../packages/client/src/lib/parse-wishlist';
import { wishlistStatus } from '../../../packages/client/src/lib/wishlist-status';

describe('catalogue providers', () => {
  test('discogs needs token, others ready', () => {
    const status = catalogueProviderStatus({});
    expect(status.find((p) => p.id === 'discogs')).toMatchObject({
      state: 'needs-key',
      env: 'DISCOGS_TOKEN',
    });
    expect(
      catalogueProviderStatus({ discogsToken: ' x ' }).find((p) => p.id === 'discogs')?.state,
    ).toBe('ready');
  });
});

describe('discogs parsing', () => {
  test('splits artist - title, keeps label/catno/have-want, skips artists', () => {
    const hits = parseDiscogsResults({
      results: [
        {
          id: 1,
          type: 'release',
          title: 'Yzomandias - Prozyum',
          year: '2023',
          label: ['Milion+'],
          catno: 'MP001',
          format: ['Vinyl', 'LP'],
          cover_image: 'https://img/x.jpg',
          uri: '/release/1-Yzomandias-Prozyum',
          community: { have: 42, want: 7 },
        },
        { id: 2, type: 'artist', title: 'Yzomandias' },
        { id: 3, type: 'master', title: 'NoDashTitle' },
        'junk',
      ],
    });
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({
      artist: 'Yzomandias',
      album: 'Prozyum',
      year: 2023,
      label: 'Milion+',
      catalogueNumber: 'MP001',
      have: 42,
      want: 7,
    });
    expect(hits[0]?.externalRef.url).toBe('https://www.discogs.com/release/1-Yzomandias-Prozyum');
    expect(hits[1]?.artist).toBe('');
  });
});

describe('artist + discography', () => {
  test('parses aliases/tags/life-span, junk refused', () => {
    const artist = parseMusicBrainzArtist({
      id: 'a1',
      name: 'Yzomandias',
      'sort-name': 'Yzomandias',
      type: 'Person',
      country: 'CZ',
      area: { name: 'Czechia' },
      'life-span': { begin: '1991', ended: false },
      aliases: [{ name: 'Logic' }, { name: 'Yzomandias' }, { name: 'Logic' }],
      tags: [{ name: 'hip hop' }],
      score: 100,
    });
    expect(artist).toMatchObject({ country: 'CZ', area: 'Czechia', beginYear: '1991' });
    expect(artist?.aliases).toEqual(['Logic']);
    expect(parseMusicBrainzArtist({ name: 'x' })).toBeNull();
  });

  test('discography grouped and newest first', () => {
    const entries = parseDiscography({
      'release-groups': [
        {
          id: '1',
          title: 'Old Album',
          'primary-type': 'Album',
          'first-release-date': '2015-01-01',
        },
        {
          id: '2',
          title: 'New Single',
          'primary-type': 'Single',
          'first-release-date': '2024-05-01',
        },
        {
          id: '3',
          title: 'An EP',
          'primary-type': 'EP',
          'secondary-types': ['Mixtape'],
          'first-release-date': '2020',
        },
        {
          id: '4',
          title: 'Live',
          'primary-type': 'Album',
          'secondary-types': ['Live'],
          'first-release-date': '2022-02-02',
        },
      ],
    });
    expect(entries.map((e) => e.title)).toEqual(['New Single', 'Live', 'An EP', 'Old Album']);
    const grouped = groupDiscography(entries);
    expect(grouped.album.map((e) => e.title)).toEqual(['Live', 'Old Album']);
    expect(grouped.single).toHaveLength(1);
    expect(grouped.ep[0]?.secondaryTypes).toEqual(['Mixtape']);
  });
});

describe('album page', () => {
  test('release tracklist, credits, label, total length', () => {
    const album = parseMusicBrainzRelease({
      id: 'r1',
      title: 'Prozyum',
      date: '2023-11-17',
      country: 'CZ',
      status: 'Official',
      barcode: '123',
      'artist-credit': [
        { name: 'Yzomandias', joinphrase: ' feat. ' },
        { artist: { name: 'Nik Tendo' } },
      ],
      'label-info': [{ label: { name: 'Milion+' }, 'catalog-number': 'MP001' }],
      media: [
        {
          tracks: [
            { position: 1, title: 'Intro', length: 60000, recording: { id: 't1' } },
            { position: 2, title: 'Song', recording: { id: 't2', length: 180000 } },
          ],
        },
      ],
    });
    expect(album).toMatchObject({
      artist: 'Yzomandias feat. Nik Tendo',
      label: 'Milion+',
      catalogueNumber: 'MP001',
      totalLengthMs: 240000,
    });
    expect(album?.tracks).toHaveLength(2);
    expect(album?.artworkUrl).toContain('/release/r1/front-500');
    expect(parseMusicBrainzRelease({ title: 'x' })).toBeNull();
  });
});

describe('wishlist', () => {
  test('dedupe by isrc and folded artist/title, junk repaired', () => {
    const entries = parseWishlist([
      { title: 'Skladba', artist: 'Žena', isrc: 'czabc1234567', addedAt: 2 },
      { title: 'Skladba', artist: 'Zena', isrc: 'CZABC1234567', addedAt: 3 },
      { title: 'Other', artist: 'A', addedAt: 1 },
      { artist: 'no title' },
    ]);
    expect(entries).toHaveLength(2);
    const added = addToWishlist(entries, {
      title: 'Other',
      artist: 'A',
      album: '',
      isrc: null,
      providers: [],
      externalRefs: [],
      note: '',
    });
    expect(added.added).toBe(false);
  });

  test('status matches owned by isrc then folded name', () => {
    const entries = parseWishlist([
      { title: 'One', artist: 'Žena', isrc: null, addedAt: 2 },
      { title: 'Two', artist: 'B', isrc: 'XX1', addedAt: 1 },
      { title: 'Three', artist: 'C', addedAt: 0 },
    ]);
    const status = wishlistStatus(entries, [
      { id: 9, title: 'one', artist: 'Zena' },
      { id: 10, title: 'Different', artist: 'B', isrc: 'xx1' },
    ]);
    expect(status.owned).toBe(2);
    expect(status.wanted).toBe(1);
    expect(status.newlyAvailable.map((e) => e.ownedTrackId)).toEqual([9, 10]);
  });
});

describe('hit actions', () => {
  test('enabled flags follow preview/owned/wishlisted', () => {
    const actions = catalogueHitActions({
      title: 'T',
      artist: 'A',
      album: 'Al',
      previewUrl: null,
      providers: ['musicbrainz'],
      owned: false,
      wishlisted: true,
    });
    const byId = Object.fromEntries(actions.map((a) => [a.id, a.enabled]));
    expect(byId.preview).toBe(false);
    expect(byId.freeStream).toBe(false);
    expect(byId.addToPlaylist).toBe(false);
    expect(byId.addToWishlist).toBe(false);
    expect(byId.youtubeMatch).toBe(true);
    expect(byId.artistPage).toBe(true);
  });
});
