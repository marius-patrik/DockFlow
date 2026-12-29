import { describe, expect, test } from 'bun:test';
import {
  matchesSmartRules,
  parseM3u,
  parseVideoFilename,
  serializeM3u,
} from '../../../packages/client/src/lib/video-library';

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
});
