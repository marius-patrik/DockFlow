import { describe, expect, test } from 'bun:test';
import { albumBaseTitle } from '../../../packages/client/src/lib/album-base-title';
import { artistLibrarySummary } from '../../../packages/client/src/lib/artist-library-summary';
import { commonsImageUrl } from '../../../packages/client/src/lib/commons-image-url';
import { discographyCompleteness } from '../../../packages/client/src/lib/discography-completeness';
import { explicitBadge } from '../../../packages/client/src/lib/explicit-badge';
import { groupReleaseVariants } from '../../../packages/client/src/lib/group-release-variants';
import type { EnrichmentTrack } from '../../../packages/client/src/lib/music-enrichment';
import { parseMusicBrainzArtist } from '../../../packages/client/src/lib/music-enrichment-parse-music-brainz-artist';
import { newReleasesSince } from '../../../packages/client/src/lib/new-releases-since';
import { parseAlbumCredits } from '../../../packages/client/src/lib/parse-album-credits';
import { parseCoverArtImages } from '../../../packages/client/src/lib/parse-cover-art-images';
import { parseFollowedArtists } from '../../../packages/client/src/lib/parse-followed-artists';
import { parseReleaseGroups } from '../../../packages/client/src/lib/parse-release-groups';
import { parseWikidataArtist } from '../../../packages/client/src/lib/parse-wikidata-artist';
import { pickMusicBrainzArtist } from '../../../packages/client/src/lib/pick-music-brainz-artist';
import { releaseVariantKind } from '../../../packages/client/src/lib/release-variant-kind';
import { toggleFollowedArtist } from '../../../packages/client/src/lib/toggle-followed-artist';
import { trackPopularity } from '../../../packages/client/src/lib/track-popularity';

function track(partial: Partial<EnrichmentTrack> & { id: number }): EnrichmentTrack {
  return {
    title: `Track ${partial.id}`,
    artist: 'Yzomandias',
    album: 'Zhůra',
    albumArtist: '',
    genre: 'Hip hop',
    year: 2023,
    favourite: false,
    rating: 0,
    artworkUrl: null,
    ...partial,
  };
}

const library = [
  track({ id: 1, title: 'Co Ty Oči?? (Explicit)', favourite: true, rating: 5 }),
  track({ id: 2, title: 'Druhá' }),
  track({ id: 3, title: 'Bonus', album: 'Zhůra (Deluxe)' }),
  track({ id: 4, title: 'Bonus 2', album: 'Zhůra (Deluxe)' }),
  track({ id: 5, title: 'Bonus 3', album: 'Zhůra (Deluxe)' }),
  track({ id: 6, title: 'Clean Cut (Clean)', album: 'Jiná [Clean]', year: 2021 }),
];

describe('music enrichment variants and badges', () => {
  test('variant kinds and base titles', () => {
    expect(releaseVariantKind('Album (Deluxe Edition)')).toBe('deluxe');
    expect(releaseVariantKind('Album - Remastered 2011')).toBe('remaster');
    expect(releaseVariantKind('Album (Japanese Edition)')).toBe('regional');
    expect(releaseVariantKind('Album')).toBe('standard');
    expect(albumBaseTitle('Zhůra (Deluxe)')).toBe('zhura');
    expect(albumBaseTitle('Zhůra')).toBe('zhura');
    expect(albumBaseTitle('Album [Clean]')).toBe('album');
  });

  test('explicit and clean badges', () => {
    expect(explicitBadge('Song (Explicit)')).toBe('explicit');
    expect(explicitBadge('Song', 'Album [Clean]')).toBe('clean');
    expect(explicitBadge('Explicitly Yours')).toBeNull();
  });

  test('variant grouping prefers the fuller edition', () => {
    const groups = groupReleaseVariants(library);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.variants).toHaveLength(2);
    expect(groups[0]?.preferredAlbum).toBe('Zhůra (Deluxe)');
    expect(groups[0]?.displayTitle).toBe('Zhůra');
  });
});

describe('music enrichment discography', () => {
  const groups = parseReleaseGroups({
    'release-groups': [
      {
        id: 'rg-1',
        title: 'Zhůra',
        'primary-type': 'Album',
        'secondary-types': [],
        'first-release-date': '2023-05-01',
      },
      {
        id: 'rg-2',
        title: 'Jiná',
        'primary-type': 'Album',
        'first-release-date': '2021-03-01',
      },
      {
        id: 'rg-3',
        title: 'Nová deska',
        'primary-type': 'Album',
        'first-release-date': '2026-12-20',
      },
    ],
  });

  test('completeness and missing albums ignore variant suffixes', () => {
    const result = discographyCompleteness(library, 'Yzomandias', groups);
    expect(result.total).toBe(3);
    expect(result.owned).toBe(2);
    expect(result.percent).toBe(67);
    expect(result.missing.map((group) => group.title)).toEqual(['Nová deska']);
  });

  test('new releases since follow date', () => {
    expect(newReleasesSince(groups, '2026-01-01').map((group) => group.title)).toEqual([
      'Nová deska',
    ]);
    expect(newReleasesSince(groups, '2027-01-01')).toEqual([]);
  });
});

describe('music enrichment external payloads', () => {
  test('artist parse with relations, wikidata and genres', () => {
    const artist = parseMusicBrainzArtist({
      id: 'mbid-1',
      name: 'Yzomandias',
      type: 'Person',
      country: 'CZ',
      'life-span': { begin: '1991-12-14', ended: false },
      genres: [{ name: 'hip hop', count: 3 }],
      aliases: [{ name: 'Logic' }],
      relations: [
        { type: 'wikidata', url: { resource: 'https://www.wikidata.org/wiki/Q12345' } },
        { type: 'member of band', artist: { id: 'mbid-2', name: 'Milion+' } },
      ],
    });
    expect(artist?.wikidataId).toBe('Q12345');
    expect(artist?.beginYear).toBe(1991);
    expect(artist?.related[0]?.name).toBe('Milion+');
  });

  test('artist search picks exact folded name over score', () => {
    const picked = pickMusicBrainzArtist(
      {
        artists: [
          { id: 'a', name: 'Yzomandias Tribute', score: 100 },
          { id: 'b', name: 'Yzomandias', score: 90 },
        ],
      },
      'yzomandias',
    );
    expect(picked?.mbid).toBe('b');
  });

  test('credits, booklet images and wikidata image', () => {
    const credits = parseAlbumCredits({
      id: 'rel-1',
      title: 'Zhůra',
      date: '2023-05-01',
      country: 'CZ',
      barcode: '1234567890123',
      'artist-credit': [{ name: 'Yzomandias', joinphrase: '' }],
      'label-info': [{ 'catalog-number': 'CAT-1', label: { name: 'Milion+ Entertainment' } }],
      media: [{ 'track-count': 12 }],
    });
    expect(credits?.labels[0]?.name).toBe('Milion+ Entertainment');
    expect(credits?.trackCount).toBe(12);

    const images = parseCoverArtImages({
      images: [
        {
          id: 1,
          types: ['Front'],
          image: 'https://example.test/front.jpg',
          thumbnails: { '250': 'https://example.test/front-250.jpg' },
        },
        { id: 2, types: ['Booklet'], image: 'https://example.test/booklet.jpg' },
      ],
    });
    expect(images[1]?.isBooklet).toBe(true);
    expect(images[0]?.thumbnailUrl).toContain('250');

    const wikidata = parseWikidataArtist(
      {
        entities: {
          Q12345: {
            claims: { P18: [{ mainsnak: { datavalue: { value: 'Yzomandias live.jpg' } } }] },
            sitelinks: { enwiki: { title: 'Yzomandias' } },
          },
        },
      },
      'Q12345',
    );
    expect(wikidata.wikipediaTitle).toBe('Yzomandias');
    expect(commonsImageUrl(wikidata.imageFile ?? '')).toContain('Special:FilePath');
  });
});

describe('music enrichment follows and popularity', () => {
  test('follow toggle and parse round-trip', () => {
    const followed = toggleFollowedArtist(
      [],
      { name: 'Yzomandias', mbid: 'mbid-1' },
      '2026-12-27T10:00:00Z',
    );
    expect(followed[0]?.since).toBe('2026-12-27');
    expect(parseFollowedArtists(JSON.stringify(followed))).toEqual(followed);
    expect(parseFollowedArtists('junk')).toEqual([]);
    expect(
      toggleFollowedArtist(followed, { name: 'yzomandias', mbid: null }, '2026-12-28'),
    ).toEqual([]);
  });

  test('popularity ranks plays with favourite lift and badges', () => {
    const plays = [
      { trackId: 1, title: 'Co Ty Oči?? (Explicit)', artist: 'Yzomandias', playedAtMs: 1 },
      { trackId: 1, title: 'Co Ty Oči?? (Explicit)', artist: 'Yzomandias', playedAtMs: 2 },
      { trackId: 2, title: 'Druhá', artist: 'Yzomandias', playedAtMs: 3 },
    ];
    const popular = trackPopularity(library, plays);
    expect(popular[0]?.track.id).toBe(1);
    expect(popular[0]?.plays).toBe(2);
    expect(popular[0]?.badge).toBe('explicit');
    expect(popular[0]?.score).toBeGreaterThan(popular[1]?.score ?? 0);
  });

  test('artist library summary', () => {
    const summary = artistLibrarySummary(library, [], 'Yzomandias');
    expect(summary.trackCount).toBe(6);
    expect(summary.albumCount).toBe(3);
    expect(summary.years).toEqual({ from: 2021, to: 2023 });
  });
});
