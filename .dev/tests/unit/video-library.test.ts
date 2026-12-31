import { describe, expect, test } from 'bun:test';
import { matchesSmartRules } from '../../../packages/client/src/lib/matches-smart-rules';
import { parseM3u } from '../../../packages/client/src/lib/parse-m3u';
import { parseVideoFilename } from '../../../packages/client/src/lib/parse-video-filename';
import { serializeM3u } from '../../../packages/client/src/lib/serialize-m3u';

describe('parseVideoFilename', () => {
  test('show episode', () => {
    expect(parseVideoFilename('The.Show.S02E05.1080p.WEB-DL.x264.mkv')).toEqual({
      title: 'The Show',
      year: null,
      season: 2,
      episode: 5,
      kind: 'show',
    });
  });
  test('movie year', () => {
    const p = parseVideoFilename('Some Film (2021) 2160p HDR.mkv');
    expect(p).toMatchObject({ title: 'Some Film', year: 2021, kind: 'movie' });
  });
  test('other', () => {
    expect(parseVideoFilename('holiday-clip.mp4').kind).toBe('other');
  });
});

describe('smart rules + m3u', () => {
  const item = {
    title: 'Film',
    path: 'movies/film.mkv',
    kind: 'movie',
    watched: false,
    favourite: true,
    rating: 4,
    durationSec: 5400,
  };
  test('rules', () => {
    expect(matchesSmartRules(item, { unwatched: true, minRating: 3 })).toBe(true);
    expect(matchesSmartRules(item, { kind: 'show' })).toBe(false);
    expect(matchesSmartRules(item, { maxDurationSec: 3600 })).toBe(false);
  });
  test('m3u round trip', () => {
    const text = serializeM3u([{ path: 'a/b.mkv', title: 'B', durationSec: 61.4 }]);
    expect(parseM3u(text)).toEqual([{ path: 'a/b.mkv', title: 'B', durationSec: 61 }]);
  });
  test('m3u export/import strips stream credentials, plain entries unchanged (row 62)', () => {
    const text = serializeM3u([
      {
        path: 'https://u:p@cdn.example/v.mkv?token=sekret&quality=hd&X-Amz-Signature=zzz#t=30&access_token=sekret',
        title: 'Film',
        durationSec: 60,
      },
      { path: 'media/plain.mkv?quality=hd', title: 'Plain', durationSec: null },
    ]);
    expect(text).toBe(
      '#EXTM3U\n#EXTINF:60,Film\nhttps://cdn.example/v.mkv?quality=hd#t=30\n' +
        '#EXTINF:-1,Plain\nmedia/plain.mkv?quality=hd\n',
    );
    expect(
      parseM3u('#EXTM3U\n#EXTINF:-1,Shared\nhttps://cdn.example/s?api_key=sekret&v=2\n'),
    ).toEqual([{ path: 'https://cdn.example/s?v=2', title: 'Shared', durationSec: null }]);
    // A title cannot inject an extra playlist entry.
    expect(
      serializeM3u([{ path: 'a.mkv', title: 'A\nhttps://evil.example/x', durationSec: 1 }]),
    ).toBe('#EXTM3U\n#EXTINF:1,A https://evil.example/x\na.mkv\n');
  });
});
