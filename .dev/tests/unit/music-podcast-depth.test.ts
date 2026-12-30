import { describe, expect, test } from 'bun:test';
import { audiobookPlan } from '../../../packages/client/src/lib/audiobook-plan';
import { autoDownloadPlan } from '../../../packages/client/src/lib/auto-download-plan';
import { chapterAt } from '../../../packages/client/src/lib/chapter-at';
import { episodeQueuePlan } from '../../../packages/client/src/lib/episode-queue-plan';
import type { RetentionEpisode } from '../../../packages/client/src/lib/music-podcast-depth';
import { searchTranscript } from '../../../packages/client/src/lib/music-podcast-depth-search-transcript';
import { parsePodcastChapters } from '../../../packages/client/src/lib/parse-podcast-chapters';
import { parseTranscript } from '../../../packages/client/src/lib/parse-transcript';
import { retentionPlan } from '../../../packages/client/src/lib/retention-plan';
import { speechPlaybackPlan } from '../../../packages/client/src/lib/speech-playback-plan';

const ep = (over: Partial<RetentionEpisode>): RetentionEpisode => ({
  id: '1',
  title: 'Ep',
  publishedAt: '2026-01-01T00:00:00Z',
  played: true,
  downloaded: true,
  bookmarked: false,
  ...over,
});

describe('music podcast depth', () => {
  test('chapters parse, sort, infer ends, hide toc false', () => {
    const chapters = parsePodcastChapters(
      JSON.stringify({
        version: '1.2.0',
        chapters: [
          { startTime: 60, title: 'Main', url: 'https://example.com' },
          { startTime: 0, title: 'Intro' },
          { startTime: 120, title: 'Ad', toc: false },
          { startTime: -5, title: 'junk' },
          'junk',
        ],
      }),
    );
    expect(chapters.map((c) => c.title)).toEqual(['Intro', 'Main', 'Ad']);
    expect(chapters[0]?.endSec).toBe(60);
    expect(chapters[2]?.toc).toBe(false);
    expect(chapterAt(chapters, 90)?.chapter.title).toBe('Main');
    expect(chapterAt(chapters, 90)?.progress).toBe(0.5);
    expect(parsePodcastChapters('not json')).toEqual([]);
  });

  test('transcript SRT/VTT/JSON + folded search seek', () => {
    const srt = parseTranscript(
      '1\n00:00:01,000 --> 00:00:03,000\nHOST: Vítejte u pořadu\n\n2\n00:00:04,000 --> 00:00:06,000\nDnes o hudbě',
    );
    expect(srt.format).toBe('srt');
    expect(srt.cues[0]?.speaker).toBe('HOST');
    const hits = searchTranscript(srt.cues, 'vitejte');
    expect(hits[0]?.startSec).toBe(1);
    const vtt = parseTranscript('WEBVTT\n\n00:01.000 --> 00:02.000\nHello');
    expect(vtt.format).toBe('vtt');
    const json = parseTranscript(
      JSON.stringify({ segments: [{ startTime: 5, endTime: 8, speaker: 'A', body: 'Hi' }] }),
    );
    expect(json.format).toBe('json');
    expect(json.cues[0]?.speaker).toBe('A');
    expect(parseTranscript('plain text').format).toBe('unknown');
  });

  test('retention only deletes played old beyond latest', () => {
    const now = new Date('2026-12-27T00:00:00Z');
    const episodes = [
      ep({ id: 'new', publishedAt: '2026-12-20T00:00:00Z' }),
      ep({ id: 'old-played', publishedAt: '2026-01-01T00:00:00Z' }),
      ep({ id: 'old-unplayed', publishedAt: '2026-01-02T00:00:00Z', played: false }),
      ep({ id: 'old-bookmarked', publishedAt: '2026-01-03T00:00:00Z', bookmarked: true }),
      ep({ id: 'not-downloaded', publishedAt: '2026-01-04T00:00:00Z', downloaded: false }),
    ];
    const plan = retentionPlan(episodes, { keepLatest: 1, keepDays: 30 }, now);
    expect(plan.find((d) => d.id === 'old-played')?.action).toBe('delete');
    expect(plan.find((d) => d.id === 'old-unplayed')?.action).toBe('keep');
    expect(plan.find((d) => d.id === 'old-bookmarked')?.reason).toBe('bookmarked');
    expect(plan.some((d) => d.id === 'not-downloaded')).toBe(false);
  });

  test('auto-download caps and skips downloaded/played', () => {
    const episodes = [
      ep({ id: 'a', downloaded: false, played: false, publishedAt: '2026-01-01T00:00:00Z' }),
      ep({ id: 'b', downloaded: false, played: false, publishedAt: '2026-01-02T00:00:00Z' }),
      ep({ id: 'c', downloaded: true, played: false }),
      ep({ id: 'd', downloaded: false, played: true }),
    ];
    expect(autoDownloadPlan(episodes, { maxNew: 1 }).map((d) => d.id)).toEqual(['a']);
    expect(autoDownloadPlan(episodes, { enabled: false })).toEqual([]);
    expect(autoDownloadPlan(episodes, { order: 'newest-first' })[0]?.id).toBe('b');
  });

  test('episode queue resumes in-progress first, remaining at speed', () => {
    const queue = episodeQueuePlan(
      [
        { ...ep({ id: 'a', played: false }), durationSec: 3600, positionSec: 0 },
        {
          ...ep({ id: 'b', played: false, publishedAt: '2026-01-02T00:00:00Z' }),
          durationSec: 3600,
          positionSec: 1800,
        },
        { ...ep({ id: 'c', played: true }), durationSec: 3600, positionSec: 3600 },
      ],
      { speed: 2 },
    );
    expect(queue.queue.map((q) => q.id)).toEqual(['b', 'a']);
    expect(queue.totalRemainingSec).toBe(2700);
  });

  test('speech plan clamps speed, audiobook progress', () => {
    expect(speechPlaybackPlan({ speed: 9 }).speed).toBe(3);
    expect(speechPlaybackPlan({ voiceBoost: true }).voiceBoost.compressor.ratio).toBe(4);
    const book = audiobookPlan({
      title: 'Book',
      durationSec: 36000,
      positionSec: 9000,
      speed: 1.5,
      chapters: [
        { start_time: '0', end_time: '18000', tags: { title: 'Part 1' } },
        { start_time: '18000', tags: { title: 'Part 2' } },
      ],
      bookmarks: [
        { atSec: 100, note: 'here' },
        { atSec: 99999, note: 'junk' },
      ],
    });
    expect(book.progressPercent).toBe(25);
    expect(book.currentChapter?.chapter.title).toBe('Part 1');
    expect(book.remainingSec).toBe(18000);
    expect(book.bookmarks).toHaveLength(1);
  });
});
