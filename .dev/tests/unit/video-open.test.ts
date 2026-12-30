import { describe, expect, test } from 'bun:test';
import { addRecentMedia } from '../../../packages/client/src/lib/add-recent-media';
import { classifyPastedSource } from '../../../packages/client/src/lib/classify-pasted-source';
import { classifySourceHealth } from '../../../packages/client/src/lib/classify-source-health';
import { enqueueItems } from '../../../packages/client/src/lib/enqueue-items';
import { isVideoFileName } from '../../../packages/client/src/lib/is-video-file-name';
import { nextQueueIndex } from '../../../packages/client/src/lib/next-queue-index';
import { normalizeOpenWithOptions } from '../../../packages/client/src/lib/normalize-open-with-options';
import { parsePlaylistText } from '../../../packages/client/src/lib/parse-playlist-text';
import { parseTimeSpec } from '../../../packages/client/src/lib/parse-time-spec';
import { previousQueueIndex } from '../../../packages/client/src/lib/previous-queue-index';
import { searchRecentMedia } from '../../../packages/client/src/lib/search-recent-media';

describe('video open helpers', () => {
  test('classifies pasted sources incl. magnet status', () => {
    expect(classifyPastedSource('https://x.test/live.m3u8').kind).toBe('url');
    expect(classifyPastedSource('https://x.test/list.m3u').kind).toBe('playlist-url');
    expect(classifyPastedSource('rtsp://cam.local/stream').kind).toBe('url');
    const magnet = classifyPastedSource('magnet:?xt=urn:btih:abc');
    expect(magnet.kind).toBe('magnet');
    if (magnet.kind === 'magnet') expect(magnet.status).toContain('not supported');
    expect(classifyPastedSource('media/movie.mkv')).toEqual({
      kind: 'path',
      path: 'media/movie.mkv',
    });
    expect(classifyPastedSource('example.com/stream').kind).toBe('url');
    expect(isVideoFileName('A.MKV')).toBe(true);
    expect(isVideoFileName('notes.txt')).toBe(false);
  });

  test('parses playlist formats', () => {
    expect(parsePlaylistText('a.m3u', '#EXTM3U\n#EXTINF:60,One\na.mp4\nb.mkv\n')).toEqual([
      { target: 'a.mp4', title: 'One' },
      { target: 'b.mkv', title: null },
    ]);
    expect(parsePlaylistText('a.pls', '[playlist]\nFile2=b.mp4\nTitle2=B\nFile1=a.mp4\n')).toEqual([
      { target: 'a.mp4', title: null },
      { target: 'b.mp4', title: 'B' },
    ]);
    expect(
      parsePlaylistText(
        'a.xspf',
        '<playlist><trackList><track><location>file:///x/a%20b.mp4</location><title>A &amp; B</title></track></trackList></playlist>',
      ),
    ).toEqual([{ target: 'file:///x/a%20b.mp4', title: 'A & B' }]);
    expect(
      parsePlaylistText('a.asx', '<asx><entry><ref href="https://x.test/a.wmv"/></entry></asx>'),
    ).toEqual([{ target: 'https://x.test/a.wmv', title: null }]);
    expect(parsePlaylistText('a.cue', 'FILE "album.flac" WAVE\n  TRACK 01 AUDIO\n')).toEqual([
      { target: 'album.flac', title: null },
    ]);
  });

  test('recent list dedupes, pins first, searches', () => {
    let list = addRecentMedia([], { target: 'a.mp4', kind: 'file', title: 'A', lastOpenedAt: 1 });
    list = addRecentMedia(list, { target: 'b.mp4', kind: 'file', title: 'B', lastOpenedAt: 2 });
    list = addRecentMedia(list, {
      target: 'a.mp4',
      kind: 'file',
      title: 'A',
      lastOpenedAt: 3,
      pinned: true,
    });
    expect(list.map((item) => item.target)).toEqual(['a.mp4', 'b.mp4']);
    list = addRecentMedia(list, { target: 'c.mp4', kind: 'file', title: 'C', lastOpenedAt: 4 });
    expect(list[0]?.target).toBe('a.mp4');
    expect(searchRecentMedia(list, 'b.mp').map((item) => item.target)).toEqual(['b.mp4']);
  });

  test('queue navigation and enqueue dedupe', () => {
    const queue = enqueueItems(
      [{ target: 'a', kind: 'file', title: 'A' }],
      [
        { target: 'a', kind: 'file', title: 'A' },
        { target: 'b', kind: 'file', title: 'B' },
      ],
    );
    expect(queue).toHaveLength(2);
    expect(nextQueueIndex(queue, 0, 'off')).toBe(1);
    expect(nextQueueIndex(queue, 1, 'off')).toBeNull();
    expect(nextQueueIndex(queue, 1, 'all')).toBe(0);
    expect(nextQueueIndex(queue, 1, 'one')).toBe(1);
    expect(previousQueueIndex(queue, 1)).toBe(0);
  });

  test('time specs, open options, source health', () => {
    expect(parseTimeSpec('90')).toBe(90);
    expect(parseTimeSpec('1:30')).toBe(90);
    expect(parseTimeSpec('1:02:03')).toBe(3723);
    expect(parseTimeSpec('1h30m')).toBe(5400);
    expect(parseTimeSpec('nope')).toBeNull();
    expect(normalizeOpenWithOptions({ startSec: 60, endSec: 30, rate: 99 })).toMatchObject({
      startSec: 60,
      endSec: null,
      rate: 4,
    });
    expect(
      classifySourceHealth({ sizeBytes: 0, probeOk: false, streamCount: 0, encrypted: false })
        .state,
    ).toBe('zero-byte');
    expect(
      classifySourceHealth({ sizeBytes: 10, probeOk: false, streamCount: 0, encrypted: false })
        .state,
    ).toBe('corrupt');
    expect(
      classifySourceHealth({ sizeBytes: 10, probeOk: true, streamCount: 2, encrypted: true }).state,
    ).toBe('encrypted');
  });
});
