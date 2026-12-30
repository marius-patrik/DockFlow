import { describe, expect, test } from 'bun:test';
import { describeSnapshot } from '../../../packages/client/src/lib/describe-snapshot';
import { normalizeSnapshotOptions } from '../../../packages/client/src/lib/normalize-snapshot-options';
import { planFrameExtraction } from '../../../packages/client/src/lib/plan-frame-extraction';
import { sequentialSnapshotName } from '../../../packages/client/src/lib/sequential-snapshot-name';
import { snapshotDimensions } from '../../../packages/client/src/lib/snapshot-dimensions';
import { DEFAULT_SNAPSHOT_OPTIONS } from '../../../packages/client/src/lib/video-snapshot';

describe('snapshot options', () => {
  test('defaults are a clean original-resolution jpeg with adjustments+crop', () => {
    expect(normalizeSnapshotOptions(undefined)).toEqual(DEFAULT_SNAPSHOT_OPTIONS);
    expect(normalizeSnapshotOptions('junk')).toEqual(DEFAULT_SNAPSHOT_OPTIONS);
  });

  test('junk values clamp and unknown enums fall back', () => {
    const options = normalizeSnapshotOptions({
      format: 'tiff',
      resolution: 'huge',
      displayWidth: 99999,
      displayHeight: -5,
      includeSubtitles: 'yes',
    });
    expect(options.format).toBe('jpeg');
    expect(options.resolution).toBe('original');
    expect(options.displayWidth).toBe(7680);
    expect(options.displayHeight).toBe(16);
    expect(options.includeSubtitles).toBe(false);
  });
});

describe('snapshot dimensions', () => {
  test('original keeps source size with no scale filter', () => {
    expect(snapshotDimensions(1920, 1080, DEFAULT_SNAPSHOT_OPTIONS)).toEqual({
      width: 1920,
      height: 1080,
      scaleFilter: null,
    });
  });

  test('display fits inside the display box preserving aspect, even dims', () => {
    const dims = snapshotDimensions(1920, 1080, {
      ...DEFAULT_SNAPSHOT_OPTIONS,
      resolution: 'display',
      displayWidth: 1000,
      displayHeight: 1000,
    });
    expect(dims.width).toBe(1000);
    expect(dims.height).toBe(562);
    expect(dims.scaleFilter).toContain('scale=1000:562');
  });

  test('display larger than source upscales to the box', () => {
    const dims = snapshotDimensions(640, 360, {
      ...DEFAULT_SNAPSHOT_OPTIONS,
      resolution: 'display',
      displayWidth: 1280,
      displayHeight: 720,
    });
    expect(dims).toMatchObject({ width: 1280, height: 720 });
  });
});

describe('sequential naming', () => {
  const tokens = { title: 'Film', positionSec: 65 };

  test('first free sequence wins, never overwrites', () => {
    const name = sequentialSnapshotName('{title}-{seq}', tokens, 'png', [
      'Film-001.png',
      'Film-002.png',
    ]);
    expect(name).toBe('Film-003.png');
  });

  test('pattern without {seq} gets a numeric suffix on collision', () => {
    expect(sequentialSnapshotName('{title}-{time}s', tokens, 'jpeg', [])).toBe('Film-65s.jpg');
    expect(sequentialSnapshotName('{title}-{time}s', tokens, 'jpeg', ['Film-65s.jpg'])).toBe(
      'Film-65s-2.jpg',
    );
  });

  test('collision check is case-insensitive', () => {
    expect(sequentialSnapshotName('{title}-{seq}', tokens, 'jpeg', ['film-001.JPG'])).toBe(
      'Film-002.jpg',
    );
  });
});

describe('frame extraction plans', () => {
  test('burst steps from the start and stops at the end', () => {
    const plan = planFrameExtraction({
      mode: 'burst',
      startSec: 10,
      count: 5,
      intervalSec: 2,
      durationSec: 16,
    });
    expect(plan.positionsSec).toEqual([10, 12, 14, 15.95]);
  });

  test('interval covers the range and caps at 120 frames', () => {
    const plan = planFrameExtraction({
      mode: 'interval',
      startSec: 0,
      durationSec: 3600,
      intervalSec: 10,
    });
    expect(plan.positionsSec).toHaveLength(120);
    expect(plan.positionsSec[0]).toBe(0);
  });

  test('scene mode carries a clamped threshold and no positions', () => {
    const plan = planFrameExtraction({ mode: 'scene', sceneThreshold: 5 });
    expect(plan.positionsSec).toEqual([]);
    expect(plan.sceneThreshold).toBe(0.95);
  });
});

describe('describe snapshot', () => {
  test('readout carries name, size, bytes and clock', () => {
    expect(
      describeSnapshot({
        fileName: 'Film-001.png',
        width: 1920,
        height: 1080,
        bytes: 2_500_000,
        positionSec: 125,
      }),
    ).toBe('Film-001.png · 1920×1080 · 2.4 MB · at 2:05');
  });
});
