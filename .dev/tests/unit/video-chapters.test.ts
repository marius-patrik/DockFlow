import { describe, expect, test } from 'bun:test';
import { chapterHotkeyConflicts } from '../../../packages/client/src/lib/chapter-hotkey-conflicts';
import { chapterHotkeys } from '../../../packages/client/src/lib/chapter-hotkeys';
import { chapterNavigation } from '../../../packages/client/src/lib/chapter-navigation';
import { chaptersToFfmetadata } from '../../../packages/client/src/lib/chapters-to-ffmetadata';
import { chaptersToWebVtt } from '../../../packages/client/src/lib/chapters-to-web-vtt';
import { editionCatalogue } from '../../../packages/client/src/lib/edition-catalogue';
import { exportSkipMarkers } from '../../../packages/client/src/lib/export-skip-markers';
import { formatChapterTime } from '../../../packages/client/src/lib/format-chapter-time';
import { importSkipMarkers } from '../../../packages/client/src/lib/import-skip-markers';
import { mapVirtualPosition } from '../../../packages/client/src/lib/map-virtual-position';
import { mergeSkipMarkers } from '../../../packages/client/src/lib/merge-skip-markers';
import { normalizeChapters } from '../../../packages/client/src/lib/normalize-chapters';
import { orderedTimeline } from '../../../packages/client/src/lib/ordered-timeline';
import { parseFfmetadataChapters } from '../../../packages/client/src/lib/parse-ffmetadata-chapters';
import { removeSkipMarker } from '../../../packages/client/src/lib/remove-skip-marker';
import { sceneIndex } from '../../../packages/client/src/lib/scene-index';
import { searchChapters } from '../../../packages/client/src/lib/search-chapters';
import { selectEdition } from '../../../packages/client/src/lib/select-edition';
import { upsertSkipMarker } from '../../../packages/client/src/lib/upsert-skip-marker';
import type { SkipMarker } from '../../../packages/client/src/lib/video-chapters';

const RAW = [
  { startSec: 720, title: 'Act one' },
  { startSec: 0, endSec: 95, title: 'Opening' },
  { startSec: 95, title: 'Intro' },
  { startSec: 2520, title: 'Credits' },
];

describe('video chapters (§14)', () => {
  test('formatChapterTime', () => {
    expect(formatChapterTime(0)).toBe('0:00');
    expect(formatChapterTime(95)).toBe('1:35');
    expect(formatChapterTime(3725)).toBe('1:02:05');
    expect(formatChapterTime(-5)).toBe('0:00');
  });

  test('normalize sorts, fills ends, labels, reports issues', () => {
    const { chapters, issues } = normalizeChapters(
      [...RAW, { startSec: 95 }, { startSec: 9999, title: 'Beyond' }, { startSec: -1 }],
      2700,
    );
    expect(chapters.map((c) => c.title)).toEqual(['Opening', 'Intro', 'Act one', 'Credits']);
    expect(chapters[1]?.endSec).toBe(720);
    expect(chapters[3]?.endSec).toBe(2700);
    expect(chapters[2]?.startLabel).toBe('12:00');
    expect(issues.some((i) => i.includes('duplicate'))).toBe(true);
    expect(issues.some((i) => i.includes('beyond duration'))).toBe(true);
    const untitled = normalizeChapters([{ startSec: 0 }], 100);
    expect(untitled.chapters[0]?.title).toBe('Chapter 1');
    expect(untitled.chapters[0]?.titled).toBe(false);
  });

  test('navigation: current, restart-previous, next, menu active', () => {
    const { chapters } = normalizeChapters(RAW, 2700);
    const nav = chapterNavigation(chapters, 800);
    expect(nav.current?.title).toBe('Act one');
    expect(nav.previousTargetSec).toBe(720);
    expect(nav.nextTargetSec).toBe(2520);
    expect(nav.menu.find((c) => c.active)?.title).toBe('Act one');
    expect(chapterNavigation(chapters, 721).previousTargetSec).toBe(95);
    expect(chapterNavigation(chapters, 2600).nextTargetSec).toBeNull();
    expect(nav.remainingInChapterSec).toBe(1720);
  });

  test('hotkey catalogue + conflicts', () => {
    expect(chapterHotkeys()).toHaveLength(5);
    expect(chapterHotkeyConflicts({ 'seek-forward': 'Alt+Right' })).toEqual([
      'Alt+Right already bound to seek-forward',
    ]);
    expect(chapterHotkeyConflicts({ 'next-chapter': 'Alt+Right' })).toEqual([]);
  });

  test('search by title, number, label', () => {
    const { chapters } = normalizeChapters(RAW, 2700);
    expect(searchChapters(chapters, 'act')).toHaveLength(1);
    expect(searchChapters(chapters, 'chapter 2')[0]?.title).toBe('Intro');
    expect(searchChapters(chapters, '')).toHaveLength(4);
  });

  test('manual skip markers: upsert, validate, merge manual-wins, export/import', () => {
    const manual: SkipMarker = {
      id: 'm1',
      kind: 'intro',
      startSec: 90,
      endSec: 180,
      label: 'Skip intro',
      source: 'manual',
    };
    const added = upsertSkipMarker([], manual, 2700);
    expect(added.errors).toEqual([]);
    expect(upsertSkipMarker([], { ...manual, endSec: 10 }).errors.length).toBeGreaterThan(0);
    const detected: SkipMarker[] = [
      { id: 'd1', kind: 'intro', startSec: 95, endSec: 720, label: 'Intro', source: 'chapter' },
      {
        id: 'd2',
        kind: 'credits',
        startSec: 2520,
        endSec: 2700,
        label: 'Credits',
        source: 'chapter',
      },
    ];
    const merged = mergeSkipMarkers(detected, added.markers);
    expect(merged.map((m) => m.id)).toEqual(['m1', 'd2']);
    expect(removeSkipMarker(merged, 'm1')).toHaveLength(1);
    const roundTrip = importSkipMarkers(exportSkipMarkers(added.markers), 2700);
    expect(roundTrip.markers).toEqual(added.markers);
    expect(importSkipMarkers('nope').errors.length).toBeGreaterThan(0);
  });

  test('scene index merges cuts away from authored chapters + thumbnail schedule', () => {
    const { chapters } = normalizeChapters(RAW, 2700);
    const { entries, thumbnailScheduleSec } = sceneIndex({
      chapters,
      sceneCuts: [400, 725, 1900],
      durationSec: 2700,
      thumbEverySec: 600,
    });
    expect(entries.some((e) => e.startSec === 400 && e.source === 'scene')).toBe(true);
    expect(entries.some((e) => e.startSec === 725)).toBe(false);
    expect(entries[0]?.source).toBe('authored');
    expect(thumbnailScheduleSec).toEqual([300, 900, 1500, 2100]);
    expect(entries.every((e) => e.thumbnailAtSec >= e.startSec)).toBe(true);
  });

  test('ordered timeline resolves segments, flags missing, maps positions', () => {
    const edition = {
      id: 'ordered',
      label: 'Ordered',
      ordered: true,
      chapters: [
        { startSec: 0, endSec: 720, title: 'Start' },
        { startSec: 0, endSec: 300, segmentUid: 'extra', title: 'Extra' },
        { startSec: 720, endSec: 2700, title: 'Rest' },
        { startSec: 0, endSec: 60, title: 'Hidden', hidden: true },
      ],
    };
    const timeline = orderedTimeline(edition, [{ uid: 'extra', durationSec: 300 }], 2700);
    expect(timeline.entries).toHaveLength(3);
    expect(timeline.virtualDurationSec).toBe(3000);
    expect(timeline.missingSegmentUids).toEqual([]);
    const mapped = mapVirtualPosition(timeline.entries, 800);
    expect(mapped?.entry.title).toBe('Extra');
    expect(mapped?.sourceSec).toBe(80);
    const missing = orderedTimeline(edition, [], 2700);
    expect(missing.missingSegmentUids).toEqual(['extra']);
    expect(missing.entries[1]?.missingSegment).toBe(true);
    expect(missing.virtualDurationSec).toBe(3000);
  });

  test('edition catalogue selection: default playable, preferred wins', () => {
    const editions = [
      { id: 'a', label: 'A', ordered: false, isDefault: true, chapters: RAW },
      {
        id: 'b',
        label: 'B',
        ordered: true,
        chapters: [{ startSec: 0, endSec: 10, segmentUid: 'gone' }],
      },
    ];
    const catalogue = editionCatalogue(editions, [], 2700);
    expect(catalogue.selectedId).toBe('a');
    expect(catalogue.editions[1]?.playable).toBe(false);
    expect(selectEdition(editions, [], 'b', 2700)?.id).toBe('a');
    expect(selectEdition(editions, [{ uid: 'gone', durationSec: 10 }], 'b', 2700)?.id).toBe('b');
  });

  test('ffmetadata + WebVTT export round-trip', () => {
    const { chapters } = normalizeChapters(RAW, 2700);
    const ff = chaptersToFfmetadata(chapters);
    expect(ff).toContain('[CHAPTER]');
    const parsed = parseFfmetadataChapters(ff);
    expect(parsed).toHaveLength(4);
    expect(parsed[1]).toEqual({ startSec: 95, endSec: 720, title: 'Intro' });
    const vtt = chaptersToWebVtt(chapters);
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('00:12:00.000 --> 00:42:00.000');
  });
});
