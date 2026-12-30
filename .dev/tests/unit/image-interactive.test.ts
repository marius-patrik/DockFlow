import { describe, expect, test } from 'bun:test';
import {
  adaptationMatrix,
  announce,
  applyAdaptation,
  axisKeyframes,
  brushHudDrag,
  clampAxisValues,
  cleanBrush,
  exportJobProgress,
  filterComments,
  focusOrderPlan,
  followReducer,
  INTERACTIVE_CASES,
  interactiveSummary,
  interpolateInstance,
  KEYBOARD_TASK_SCRIPT,
  loadBrush,
  mixerStep,
  mixerStrokeSimulate,
  planAutosave,
  presenceSnapshot,
  progressiveTileOrder,
  REGISTERED_AXES,
  recoveryPlan,
  resolveColourGlyph,
  samplingMaskGrid,
  samplingWeightAt,
  searchInteractiveCases,
  validateKeyboardScript,
  variationSettings,
  versionRestorePlan,
} from '@dockflow/plugin-image/functions/image-interactive';

describe('image interactive catalogue', () => {
  test('14 cases, search folds diacritics', () => {
    expect(INTERACTIVE_CASES.length).toBe(14);
    expect(interactiveSummary()).toEqual({ cases: 14, handled: 10, partial: 4 });
    expect(searchInteractiveCases('mixer').map((c) => c.id)).toEqual(['mixer-brush']);
    expect(searchInteractiveCases('').length).toBe(14);
  });
});

describe('variable and colour fonts', () => {
  test('axis clamp, defaults, unknown dropped', () => {
    const values = clampAxisValues(REGISTERED_AXES, { wght: 2000, wdth: 10, nope: 3 });
    expect(values.wght).toBe(900);
    expect(values.wdth).toBe(50);
    expect(values.ital).toBe(0);
    expect('nope' in values).toBe(false);
  });
  test('variation settings sorted, instance interpolation, keyframes eased', () => {
    expect(variationSettings({ wght: 700, wdth: 100 })).toBe('"wdth" 100, "wght" 700');
    expect(interpolateInstance(REGISTERED_AXES, { wght: 100 }, { wght: 900 }, 0.25).wght).toBe(300);
    const frames = axisKeyframes(REGISTERED_AXES, { wght: 100 }, { wght: 900 }, 5);
    expect(frames[0]!.wght).toBe(100);
    expect(frames[2]!.wght).toBe(500);
    expect(frames[4]!.wght).toBe(900);
  });
  test('colour glyph palette + foreground fallback', () => {
    const resolved = resolveColourGlyph(
      [
        { glyphId: 1, paletteIndex: 1 },
        { glyphId: 2, paletteIndex: 0xffff },
      ],
      [
        { r: 1, g: 2, b: 3 },
        { r: 9, g: 8, b: 7 },
      ],
      { r: 0, g: 0, b: 0 },
    );
    expect(resolved[0]!.colour).toEqual({ r: 9, g: 8, b: 7 });
    expect(resolved[1]!.usesForeground).toBe(true);
  });
});

describe('mixer brush', () => {
  test('deposits reservoir colour, picks canvas colour up, depletes', () => {
    const step = mixerStep(
      loadBrush({ r: 255, g: 0, b: 0 }, 1),
      { r: 0, g: 0, b: 255 },
      {
        wet: 1,
        mix: 0.5,
        flow: 1,
      },
    );
    expect(step.deposited.r).toBeGreaterThan(100);
    expect(step.deposited.b).toBeGreaterThan(100);
    expect(step.reservoir.colour.b).toBeGreaterThan(0);
    const dry = mixerStrokeSimulate(
      loadBrush({ r: 255, g: 0, b: 0 }, 1),
      Array.from({ length: 30 }, () => ({ r: 0, g: 0, b: 0 })),
      { wet: 0, mix: 1, flow: 1 },
    );
    expect(dry.reservoir.load).toBeLessThan(0.5);
    expect(cleanBrush()).toEqual({ colour: { r: 0, g: 0, b: 0 }, load: 0 });
  });
});

describe('content-aware sampling', () => {
  test('include base, exclude hole, mask grid, adaptation', () => {
    const strokes = [
      { x: 50, y: 50, radius: 30, mode: 'include' as const },
      { x: 50, y: 50, radius: 10, mode: 'exclude' as const },
    ];
    expect(samplingWeightAt(strokes, 0, 0)).toBe(0);
    expect(samplingWeightAt(strokes, 50, 50)).toBe(0);
    expect(samplingWeightAt(strokes, 70, 50)).toBeGreaterThan(0);
    expect(samplingWeightAt([], 5, 5)).toBe(1);
    expect(samplingMaskGrid(strokes, 4, 3).length).toBe(12);
    const rotated = applyAdaptation({ x: 1, y: 0 }, { rotationDeg: 90, scale: 2, mirror: false });
    expect(rotated.x).toBeCloseTo(0);
    expect(rotated.y).toBeCloseTo(2);
    expect(adaptationMatrix({ rotationDeg: 0, scale: 1, mirror: true })[0]).toBe(-1);
  });
  test('brush HUD drag clamps', () => {
    expect(brushHudDrag({ size: 50, hardness: 0.5 }, { x: 30, y: -40 })).toEqual({
      size: 80,
      hardness: 0.7,
    });
    expect(brushHudDrag({ size: 5, hardness: 0 }, { x: -100, y: 500 }).size).toBe(1);
  });
});

describe('collaboration', () => {
  test('presence locks expire, follow detaches and rejoins', () => {
    const snapshot = presenceSnapshot(
      [
        { id: 'a', name: 'Ann', colour: '#f00', lockLayerId: 'l1', lockExpiresAt: 2000 },
        { id: 'b', name: 'Bob', colour: '#00f', lockLayerId: 'l2', lockExpiresAt: 500 },
      ],
      1000,
    );
    expect(snapshot.locks).toEqual({ l1: 'Ann' });
    let state = followReducer({ mode: 'off' }, { kind: 'follow', peerId: 'a' });
    state = followReducer(state, { kind: 'local-edit' });
    expect(state.mode).toBe('detached');
    state = followReducer(state, { kind: 'rejoin' });
    expect(state.mode).toBe('following');
    state = followReducer(state, { kind: 'peer-left', peerId: 'a' });
    expect(state.mode).toBe('off');
  });
  test('comment filters and version restore appends', () => {
    const { visible, counts } = filterComments(
      [
        { id: '1', author: 'me', resolved: false, mentions: [] },
        { id: '2', author: 'ann', resolved: true, mentions: ['me'] },
      ],
      'unresolved',
      'me',
    );
    expect(visible.map((c) => c.id)).toEqual(['1']);
    expect(counts.mentions).toBe(1);
    expect(versionRestorePlan(['v1', 'v2'], 'v1')).toMatchObject({ ok: true, newVersionIndex: 2 });
    expect(versionRestorePlan(['v1'], 'nope').ok).toBe(false);
  });
});

describe('accessibility', () => {
  test('announcements in three locales', () => {
    expect(announce('tool', { name: 'Brush' }, 'en')).toContain('Brush');
    expect(announce('tool', { name: 'Brush' }, 'cs')).toContain('Nástroj');
    expect(announce('slider', { name: 'Opacity', value: 50 }, 'sk')).toContain('50');
  });
  test('keyboard script and focus order', () => {
    expect(validateKeyboardScript(KEYBOARD_TASK_SCRIPT).ok).toBe(true);
    expect(validateKeyboardScript([{ id: 'x', label: 'X', keys: '', pointerOnly: true }]).ok).toBe(
      false,
    );
    const plan = focusOrderPlan([{ id: 'a' }, { id: 'b', disabled: true }, { id: 'c' }]);
    expect(plan.order).toEqual(['a', 'c']);
    expect(plan.initial).toBe('a');
  });
});

describe('session', () => {
  test('autosave coalesces burst, export progress monotonic', () => {
    const plan = planAutosave([0, 100, 200, 300, 400, 5000], 1000, 2000);
    expect(plan.savesAtMs).toEqual([1000, 6000]);
    expect(plan.coalescedEdits).toBe(4);
    expect(exportJobProgress(0, 1000, 250).percent).toBe(25);
    expect(exportJobProgress(0, 1000, 2000)).toMatchObject({ state: 'done', percent: 100 });
  });
  test('recovery backoff capped, tiles centre-out', () => {
    expect(recoveryPlan(['a'], 100).backoffMs).toBe(30_000);
    const tiles = progressiveTileOrder(3, 3, { x: 1, y: 1 });
    expect(tiles.tiles[0]).toMatchObject({ x: 1, y: 1 });
    expect(tiles.tiles.at(-1)!.distance).toBeCloseTo(Math.SQRT2);
  });
});
