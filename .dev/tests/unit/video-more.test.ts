import { describe, expect, test } from 'bun:test';
import { ambientColour } from '../../../packages/client/src/lib/ambient-colour';
import { buildClipArgs } from '../../../packages/client/src/lib/build-clip-args';
import { detectSkipSegments } from '../../../packages/client/src/lib/detect-skip-segments';
import { dialogueEnhanceFilter } from '../../../packages/client/src/lib/dialogue-enhance-filter';
import { dualCuesAt } from '../../../packages/client/src/lib/dual-cues-at';
import { formatTranscript } from '../../../packages/client/src/lib/format-transcript';
import { loudnessGainDb } from '../../../packages/client/src/lib/loudness-gain-db';
import { parseCues } from '../../../packages/client/src/lib/parse-cues';
import { parseLoudnorm } from '../../../packages/client/src/lib/parse-loudnorm';
import { parseSceneTimestamps } from '../../../packages/client/src/lib/parse-scene-timestamps';
import { planPrune } from '../../../packages/client/src/lib/plan-prune';
import { playbackAnalytics } from '../../../packages/client/src/lib/playback-analytics';
import { sceneChapters } from '../../../packages/client/src/lib/scene-chapters';
import { searchTranscript } from '../../../packages/client/src/lib/search-transcript';
import { validateClip } from '../../../packages/client/src/lib/validate-clip';
import { findDuplicates } from '../../../packages/client/src/lib/video-more-find-duplicates';

const VTT = `WEBVTT

00:00:01.000 --> 00:00:03.500
Hello <b>world</b>, příběh začíná.

00:01:02.000 --> 00:01:05.000
The ship sails at dawn.
`;

describe('cues + transcript', () => {
  test('parses VTT, strips markup, searches folded, formats', () => {
    const cues = parseCues(VTT);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({ startSec: 1, endSec: 3.5, text: 'Hello world, příběh začíná.' });
    expect(searchTranscript(cues, 'pribeh')[0]?.index).toBe(0);
    expect(searchTranscript(cues, 'ship dawn')).toHaveLength(1);
    expect(searchTranscript(cues, 'ship hello')).toHaveLength(0);
    expect(formatTranscript(cues, true)).toContain('[1:02] The ship sails');
  });

  test('parses SRT and dual cue lookup', () => {
    const srt = parseCues('1\n00:00:02,000 --> 00:00:04,000\nAhoj.\n');
    expect(srt[0]?.startSec).toBe(2);
    const pair = dualCuesAt(parseCues(VTT), srt, 2.5);
    expect(pair.primary?.text).toContain('Hello');
    expect(pair.secondary?.text).toBe('Ahoj.');
    expect(dualCuesAt(parseCues(VTT), srt, 30).primary).toBeNull();
  });
});

describe('scene chapters + skip', () => {
  test('scene timestamps merge into chapters', () => {
    const cuts = parseSceneTimestamps('pts_time:12.5 x pts_time:14.0 y pts_time:90.25');
    expect(cuts).toEqual([12.5, 14, 90.25]);
    const chapters = sceneChapters(cuts, 180, 20);
    expect(chapters.map((c) => c.startSec)).toEqual([0, 90.25]);
    expect(chapters[0]?.endSec).toBe(90.25);
  });

  test('skip from chapter titles and heuristic intro', () => {
    const titled = detectSkipSegments(
      [
        { startSec: 0, endSec: 80, title: 'Opening Titles' },
        { startSec: 80, endSec: 2400, title: 'Act 1' },
        { startSec: 2400, endSec: 2520, title: 'End Credits' },
      ],
      2520,
    );
    expect(titled.map((s) => s.kind)).toEqual(['intro', 'credits']);
    const heuristic = detectSkipSegments(
      [
        { startSec: 0, endSec: 90, title: null },
        { startSec: 90, endSec: 1200, title: null },
        { startSec: 1200, endSec: 2400, title: null },
      ],
      2400,
    );
    expect(heuristic[0]).toMatchObject({ kind: 'intro', source: 'heuristic', endSec: 90 });
    expect(detectSkipSegments([], 2400)).toEqual([]);
  });
});

describe('loudness + dialogue', () => {
  test('parses loudnorm and caps gain by true peak', () => {
    const loudness = parseLoudnorm(
      'blah\n{\n "input_i": "-27.50", "input_tp": "-0.40", "input_lra": "9.10", "input_thresh": "-38.00"\n}',
    );
    expect(loudness?.integratedLufs).toBe(-27.5);
    // streaming wants +13.5dB but peak headroom is only -0.6dB
    expect(loudness && loudnessGainDb(loudness, 'streaming')).toBe(-0.6);
    expect(parseLoudnorm('no json')).toBeNull();
  });

  test('dialogue filter centre-boosts surround only', () => {
    expect(dialogueEnhanceFilter(6)).toContain('pan=stereo');
    expect(dialogueEnhanceFilter(6)).toContain('1.4*c2');
    expect(
      dialogueEnhanceFilter(2)
        .split(',')
        .filter((f) => f.startsWith('pan=')),
    ).toEqual([]);
    expect(dialogueEnhanceFilter(null)).toContain('acompressor');
  });
});

describe('clips', () => {
  test('validates and builds gif/webp/mp4 argv with escaped caption', () => {
    const request = {
      startSec: 5,
      endSec: 9,
      format: 'gif' as const,
      width: 480,
      fps: 12,
      caption: "it's 100%: go",
    };
    expect(validateClip(request)).toBeNull();
    expect(validateClip({ ...request, endSec: 200 })).toContain('120');
    const gif = buildClipArgs('in.mkv', 'out.gif', request);
    expect(gif.join(' ')).toContain('palettegen');
    expect(gif.join(' ')).toContain("it\\'s 100\\%\\: go");
    expect(buildClipArgs('in.mkv', 'out.webp', { ...request, format: 'webp' })).toContain(
      'libwebp',
    );
    expect(buildClipArgs('in.mkv', 'out.mp4', { ...request, format: 'mp4' })).toContain(
      '+faststart',
    );
  });
});

describe('storage, duplicates, analytics, ambient', () => {
  test('prune deletes oldest cache only', () => {
    const plan = planPrune(
      [
        { path: 'cache/a', sizeBytes: 100, modifiedMs: 1, kind: 'cache' },
        { path: 'cache/b', sizeBytes: 100, modifiedMs: 2, kind: 'cache' },
        { path: 'out/c', sizeBytes: 500, modifiedMs: 0, kind: 'output' },
      ],
      600,
    );
    expect(plan.delete.map((e) => e.path)).toEqual(['cache/a']);
    expect(plan.remainingBytes).toBe(600);
  });

  test('duplicates rank best encode, duration mismatch excluded', () => {
    const groups = findDuplicates([
      { path: 'a.mkv', title: 'Film', durationSec: 3600, sizeBytes: 10, height: 720 },
      { path: 'b.mkv', title: 'film', durationSec: 3610, sizeBytes: 20, height: 1080 },
      { path: 'c.mkv', title: 'Other', durationSec: 60, sizeBytes: 1, height: 720 },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.bestPath).toBe('b.mkv');
  });

  test('analytics + ambient', () => {
    const stats = playbackAnalytics([
      { title: 'A', durationSec: 100, positionSec: 100, playCount: 2, watched: true },
      { title: 'B', durationSec: 100, positionSec: 50, playCount: 1, watched: false },
      { title: 'C', durationSec: 100, positionSec: 0, playCount: 0, watched: false },
    ]);
    expect(stats).toMatchObject({ started: 2, completed: 1, completionRate: 0.5, totalPlays: 3 });
    expect(stats.estimatedWatchedSec).toBe(250);
    expect(
      ambientColour([
        { r: 10, g: 20, b: 30 },
        { r: 30, g: 40, b: 50 },
      ]),
    ).toEqual({
      r: 20,
      g: 30,
      b: 40,
    });
    expect(ambientColour([])).toBeNull();
  });
});
