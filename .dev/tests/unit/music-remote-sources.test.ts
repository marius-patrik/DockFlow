import { describe, expect, test } from 'bun:test';
import { archiveSearchParams } from '../../../packages/client/src/lib/archive-search-params';
import { downloadEligibility } from '../../../packages/client/src/lib/download-eligibility';
import { jamendoSearchParams } from '../../../packages/client/src/lib/jamendo-search-params';
import { licenceDisplay } from '../../../packages/client/src/lib/licence-display';
import { linkOutSearchUrl } from '../../../packages/client/src/lib/link-out-search-url';
import { REMOTE_SOURCES } from '../../../packages/client/src/lib/music-remote-sources';
import { parseArchiveItem } from '../../../packages/client/src/lib/parse-archive-item';
import { parseArchiveSearch } from '../../../packages/client/src/lib/parse-archive-search';
import { parseAudiusTracks } from '../../../packages/client/src/lib/parse-audius-tracks';
import { parseJamendoTracks } from '../../../packages/client/src/lib/parse-jamendo-tracks';
import { parseRemoteSourcePrefs } from '../../../packages/client/src/lib/parse-remote-source-prefs';
import { unifyRemoteResults } from '../../../packages/client/src/lib/unify-remote-results';

describe('music remote sources (slice 33)', () => {
  test('registry: catalogue + link-out sources, Jamendo key-gated', () => {
    expect(REMOTE_SOURCES.filter((s) => s.kind === 'catalogue').map((s) => s.id)).toEqual([
      'internet-archive',
      'jamendo',
      'audius',
    ]);
    expect(REMOTE_SOURCES.find((s) => s.id === 'jamendo')?.requiresEnv).toBe('JAMENDO_CLIENT_ID');
    expect(linkOutSearchUrl('bandcamp', 'some artist')).toBe(
      'https://bandcamp.com/search?q=some%20artist',
    );
  });

  test('archive search params + parse, licence badge, needs resolve', () => {
    const params = archiveSearchParams({ query: 'jazz', collection: 'netlabels', limit: 10 });
    expect(params.get('q')).toContain('mediatype:(audio)');
    expect(params.get('q')).toContain('collection:(netlabels)');
    const tracks = parseArchiveSearch({
      response: {
        docs: [
          {
            identifier: 'cc-jazz-01',
            title: 'CC Jazz',
            creator: ['Trio'],
            licenseurl: 'https://creativecommons.org/licenses/by/4.0/',
          },
          { identifier: 'bad id!', title: 'Nope' },
        ],
      },
    });
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      source: 'internet-archive',
      artist: 'Trio',
      licenceBadge: 'CC BY 4.0',
      needsResolve: true,
      streamUrl: null,
    });
  });

  test('archive item expansion prefers mp3 per stem, skips samples', () => {
    const tracks = parseArchiveItem(
      {
        metadata: {
          title: 'Album',
          creator: 'Artist',
          licenseurl: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
        },
        files: [
          { name: '01_song.flac', length: '200' },
          { name: '01_song.mp3', length: '200' },
          { name: '01_song_sample.mp3' },
          { name: 'cover.jpg' },
          { name: '02_next.ogg', length: '180.5' },
        ],
      },
      'album-id',
    );
    expect(tracks.map((t) => t.streamUrl)).toEqual([
      'https://archive.org/download/album-id/01_song.mp3',
      'https://archive.org/download/album-id/02_next.ogg',
    ]);
    expect(tracks[0]?.licenceBadge).toBe('CC BY-NC-SA 3.0');
    expect(downloadEligibility(tracks[0]!).allowed).toBe(true);
  });

  test('jamendo parse: CC licence + download flag honoured', () => {
    const params = jamendoSearchParams({ clientId: 'x', query: '', limit: 5, browse: true });
    expect(params.get('order')).toBe('popularity_total');
    const tracks = parseJamendoTracks({
      results: [
        {
          id: 42,
          name: 'Song',
          artist_name: 'Maker',
          album_name: 'Record',
          duration: 187,
          audio: 'https://prod-1.storage.jamendo.com/track.mp3',
          audiodownload_allowed: false,
          licenses: { ccurl: 'https://creativecommons.org/licenses/by-nc-nd/4.0/' },
        },
        { id: 43, name: 'No audio' },
      ],
    });
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({ downloadable: false, licenceBadge: 'CC BY-NC-ND 4.0' });
    // CC licence on a direct file permits download even without the flag.
    expect(downloadEligibility(tracks[0]!).allowed).toBe(true);
  });

  test('audius parse: stream URL, downloadable flag, unstreamable dropped', () => {
    const tracks = parseAudiusTracks({
      data: [
        {
          id: 'abc',
          title: 'Wave',
          duration: 201,
          downloadable: true,
          permalink: '/artist/wave',
          user: { name: 'Artist', handle: 'artist' },
          artwork: { '480x480': 'https://cdn.example/art.jpg' },
        },
        { id: 'zzz', title: 'Hidden', is_streamable: false, user: {} },
      ],
    });
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.streamUrl).toContain('/v1/tracks/abc/stream');
    expect(tracks[0]?.pageUrl).toBe('https://audius.co/artist/wave');
    expect(downloadEligibility(tracks[0]!).allowed).toBe(true);
  });

  test('licence display + eligibility: unstated licence never downloads', () => {
    expect(licenceDisplay('').badge).toBeNull();
    expect(licenceDisplay('https://creativecommons.org/publicdomain/zero/1.0/').badge).toBe(
      'Public domain',
    );
    expect(
      downloadEligibility({ licence: '', downloadable: false, streamUrl: 'https://x/y.mp3' })
        .allowed,
    ).toBe(false);
    expect(
      downloadEligibility({ licence: 'CC BY 4.0', downloadable: false, streamUrl: null }).allowed,
    ).toBe(false);
  });

  test('unify: dedupe across sources, exact match first, diacritics folded', () => {
    const jamendo = parseJamendoTracks({
      results: [
        {
          id: 1,
          name: 'Žena',
          artist_name: 'Kapela',
          audio: 'https://x/1.mp3',
          audiodownload_allowed: true,
        },
      ],
    });
    const audius = parseAudiusTracks({
      data: [{ id: 'a', title: 'Zena', user: { name: 'Kapela' } }],
    });
    const unified = unifyRemoteResults([audius, jamendo], 'zena');
    expect(unified).toHaveLength(1);
    expect(unified[0]?.source).toBe('jamendo'); // downloadable copy wins
  });

  test('prefs parse is junk-tolerant, defaults all on', () => {
    expect(parseRemoteSourcePrefs(null).audius).toBe(true);
    expect(parseRemoteSourcePrefs('not json').jamendo).toBe(true);
    const prefs = parseRemoteSourcePrefs('{"audius":false,"bogus":false}');
    expect(prefs.audius).toBe(false);
    expect(prefs['internet-archive']).toBe(true);
  });
});
