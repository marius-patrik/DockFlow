import { describe, expect, test } from 'bun:test';
import {
  adjacentKeyframeTime,
  cinemagraphPlan,
  clampTimeline,
  DEFAULT_TIMELINE,
  frameAtTime,
  gifDisposalPlan,
  type ImageTimeline,
  keyframeValueAt,
  onionSkinPlan,
  optimizeFrames,
  parseDataSetCsv,
  removeClip,
  splitClip,
  timelineDurationMs,
  trimClip,
  tweenFrames,
  type VideoClip,
  validateDataSets,
} from '@dockflow/plugin-image/functions/image-timeline';

let seq = 0;
const makeId = () => `id-${++seq}`;
const frame = (
  delayMs: number,
  state: Record<string, { visible: boolean; opacity: number; offsetX?: number }>,
) => ({
  id: makeId(),
  name: 'F',
  delayMs,
  layerState: state,
});
const clip = (over: Partial<VideoClip> = {}): VideoClip => ({
  id: 'c1',
  layerId: 'l1',
  name: 'Clip',
  startSec: 0,
  durationSec: 4,
  inSec: 1,
  outSec: 9,
  sourceFps: 24,
  interpretFps: 24,
  alphaMode: 'straight',
  keyframes: [],
  ...over,
});

describe('image timeline', () => {
  test('clamp + duration + frameAtTime looping', () => {
    const t: ImageTimeline = clampTimeline({
      ...structuredClone(DEFAULT_TIMELINE),
      fps: 999,
      frames: [frame(100, {}), frame(200, {}), frame(100, {})],
    });
    expect(t.fps).toBe(120);
    expect(timelineDurationMs(t)).toBe(400);
    expect(frameAtTime(t, 0)).toBe(0);
    expect(frameAtTime(t, 150)).toBe(1);
    expect(frameAtTime(t, 450)).toBe(0);
    const once = { ...t, loopCount: 1 };
    expect(frameAtTime(once, 5000)).toBe(2);
  });

  test('tween interpolates opacity and position', () => {
    const a = frame(100, { l: { visible: true, opacity: 0, offsetX: 0 } });
    const b = frame(100, { l: { visible: true, opacity: 1, offsetX: 40 } });
    const mid = tweenFrames(a, b, 3, { position: true, opacity: true, effects: true }, makeId);
    expect(mid).toHaveLength(3);
    expect(mid[1]!.layerState.l!.opacity).toBeCloseTo(0.5);
    expect(mid[1]!.layerState.l!.offsetX).toBeCloseTo(20);
  });

  test('optimize merges identical frames; disposal on hide', () => {
    const frames = [
      frame(100, { l: { visible: true, opacity: 1 } }),
      frame(100, { l: { visible: true, opacity: 1 } }),
      frame(100, { l: { visible: false, opacity: 1 } }),
    ];
    const opt = optimizeFrames(frames);
    expect(opt).toHaveLength(2);
    expect(opt[0]!.delayMs).toBe(200);
    expect(gifDisposalPlan(frames)).toEqual(['none', 'background', 'none']);
  });

  test('onion skin plan fades with distance', () => {
    const t: ImageTimeline = {
      ...structuredClone(DEFAULT_TIMELINE),
      onionSkin: { enabled: true, before: 2, after: 1, opacity: 0.6 },
      frames: [frame(100, {}), frame(100, {}), frame(100, {}), frame(100, {})],
    };
    const plan = onionSkinPlan(t, 2);
    expect(plan.map((p) => p.index)).toEqual([0, 1, 3]);
    expect(plan[0]!.opacity).toBeLessThan(plan[1]!.opacity);
  });

  test('keyframe hold/linear + navigation', () => {
    const c = clip({
      keyframes: [
        { id: 'k1', property: 'opacity', timeSec: 0, value: 0, interpolation: 'linear' },
        { id: 'k2', property: 'opacity', timeSec: 2, value: 1, interpolation: 'hold' },
        { id: 'k3', property: 'opacity', timeSec: 4, value: 0.5, interpolation: 'linear' },
      ],
    });
    expect(keyframeValueAt(c, 'opacity', 1, 1)).toBeCloseTo(0.5);
    expect(keyframeValueAt(c, 'opacity', 3, 1)).toBe(1);
    expect(keyframeValueAt(c, 'positionX', 1, 7)).toBe(7);
    expect(adjacentKeyframeTime(c, 0, 1)).toBe(2);
    expect(adjacentKeyframeTime(c, 2, -1)).toBe(0);
  });

  test('split / trim / lift / extract', () => {
    const c = clip({ interpretFps: 48 });
    const parts = splitClip(c, 1, makeId)!;
    expect(parts[0].durationSec).toBe(1);
    expect(parts[1].inSec).toBe(3);
    expect(splitClip(c, 99, makeId)).toBeNull();
    const trimmed = trimClip(clip(), 'head', 1);
    expect(trimmed.startSec).toBe(1);
    expect(trimmed.inSec).toBe(2);
    const clips = [clip(), clip({ id: 'c2', startSec: 4 })];
    expect(removeClip(clips, 'c1', 'lift')[0]!.startSec).toBe(4);
    expect(removeClip(clips, 'c1', 'extract')[0]!.startSec).toBe(0);
  });

  test('data-set CSV parse + validate', () => {
    const { variables, rows } = parseDataSetCsv(
      'name,headline,showBadge\n"Spring, sale","Hello, world",true\nWinter,Bye,maybe\n',
    );
    expect(variables).toEqual(['headline', 'showBadge']);
    expect(rows[0]!.name).toBe('Spring, sale');
    expect(rows[0]!.values.headline).toBe('Hello, world');
    const issues = validateDataSets(
      [
        { id: 'v1', name: 'headline', kind: 'text', layerId: 'l1' },
        { id: 'v2', name: 'showBadge', kind: 'visibility', layerId: 'l2' },
      ],
      rows,
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]!.issue).toContain('not boolean');
  });

  test('cinemagraph plan splits animated/frozen', () => {
    const t: ImageTimeline = {
      ...structuredClone(DEFAULT_TIMELINE),
      frames: [
        frame(100, { bg: { visible: true, opacity: 1 }, water: { visible: true, opacity: 0.5 } }),
        frame(100, { bg: { visible: true, opacity: 1 }, water: { visible: true, opacity: 0.9 } }),
      ],
    };
    expect(cinemagraphPlan(t)).toEqual({ animated: ['water'], frozen: ['bg'] });
  });
});
