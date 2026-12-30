import { describe, expect, test } from 'bun:test';
import {
  airbrushBuildUp,
  alignedSourcePoint,
  annulusStats,
  borderContinuityScore,
  boxBlurGrid,
  cafCandidateTransforms,
  cloneOverlay,
  cloneSourcePoint,
  contentAwareMove,
  createTexturePixel,
  despeckle,
  dodgeBurn,
  dodgeBurnRangeWeight,
  dustAndScratches,
  healingDiffusion,
  nextRemoveState,
  outputTargetPlan,
  patchAdapt,
  pickBestCandidate,
  proximityMatch,
  redEyeFix,
  redEyeScore,
  reduceNoise,
  retouchSummary,
  sampleLayers,
  searchRetouchCases,
  smudgeStep,
  sponge,
  unsharpGrid,
} from '@dockflow/plugin-image/functions/image-retouch';

const ring = [
  { r: 180, g: 140, b: 110 },
  { r: 200, g: 160, b: 130 },
  { r: 190, g: 150, b: 120 },
  { r: 190, g: 150, b: 120 },
];

describe('image retouching & repair verification (§51)', () => {
  test('catalogue search folds diacritics', () => {
    expect(retouchSummary().total).toBe(12);
    expect(searchRetouchCases('clone').some((entry) => entry.id === 'clone-stamp')).toBe(true);
    expect(searchRetouchCases('content-aware').length).toBeGreaterThanOrEqual(2);
  });

  test('spot healing proximity + texture + candidate scoring', () => {
    expect(proximityMatch(ring)).toEqual({ r: 190, g: 150, b: 120 });
    const textured = Array.from({ length: 128 }, (_, i) => createTexturePixel(ring, 7, i));
    expect(Math.abs(annulusStats(textured).mean.r - 190)).toBeLessThan(5);
    expect(createTexturePixel(ring, 7, 3)).toEqual(createTexturePixel(ring, 7, 3));
    expect(borderContinuityScore([{ r: 1, g: 2, b: 3 }], [{ r: 1, g: 2, b: 3 }])).toBe(0);
    expect(
      pickBestCandidate(
        [[{ r: 0, g: 0, b: 0 }], [{ r: 190, g: 150, b: 120 }]],
        [{ r: 190, g: 150, b: 120 }],
      ),
    ).toBe(1);
  });

  test('healing diffusion + aligned source tracking', () => {
    expect(
      healingDiffusion(
        { r: 160, g: 120, b: 90 },
        { r: 150, g: 115, b: 88 },
        { r: 200, g: 170, b: 140 },
      ),
    ).toEqual({ r: 210, g: 175, b: 142 });
    expect(alignedSourcePoint({ x: 10, y: 10 }, { x: 50, y: 50 }, { x: 70, y: 55 }, true)).toEqual({
      x: 30,
      y: 15,
    });
    expect(alignedSourcePoint({ x: 10, y: 10 }, { x: 50, y: 50 }, { x: 70, y: 55 }, false)).toEqual(
      {
        x: 10,
        y: 10,
      },
    );
  });

  test('patch transparent/adaptation weights', () => {
    const patch = { r: 160, g: 120, b: 90 };
    const patchBlur = { r: 150, g: 115, b: 88 };
    const destBlur = { r: 200, g: 170, b: 140 };
    expect(
      patchAdapt(patch, patchBlur, destBlur, { structure: 0, colour: 0, transparent: true }).r,
    ).toBe(210);
    expect(
      patchAdapt(patch, patchBlur, destBlur, { structure: 0, colour: 0, transparent: false }).r,
    ).toBe(160);
    expect(
      patchAdapt(patch, patchBlur, destBlur, { structure: 0, colour: 100, transparent: false }).r,
    ).toBe(210);
  });

  test('content-aware move vs extend + fill candidates + output plans', () => {
    const move = contentAwareMove(
      { r: 100, g: 100, b: 100 },
      { r: 180, g: 160, b: 140 },
      { r: 220, g: 60, b: 60 },
      { r: 120, g: 120, b: 120 },
      { mode: 'move', structure: 0, colour: 0 },
    );
    expect(move.hole.r).toBe(180);
    expect(move.placed.r).toBe(220);
    expect(
      cafCandidateTransforms({ rotationAdaptation: true, scale: true, mirror: true }),
    ).toHaveLength(24);
    expect(
      cafCandidateTransforms({ rotationAdaptation: false, scale: false, mirror: false }),
    ).toHaveLength(1);
    expect(outputTargetPlan('new-layer').createsLayer).toBe(true);
    expect(outputTargetPlan('current-layer').destructive).toBe(true);
  });

  test('clone source transform + sample modes + overlay', () => {
    const mapped = cloneSourcePoint(
      { x: 10, y: 0 },
      {
        offset: { x: 5, y: 5 },
        scale: 2,
        rotationDeg: 90,
        flipHorizontal: false,
        flipVertical: false,
      },
    );
    expect(mapped.x).toBeCloseTo(5);
    expect(mapped.y).toBeCloseTo(25);
    const layers = [
      { kind: 'pixel' as const, visible: true, opacity: 1, colour: { r: 100, g: 100, b: 100 } },
      { kind: 'adjustment' as const, visible: true, opacity: 1, colour: { r: 255, g: 0, b: 0 } },
      { kind: 'pixel' as const, visible: true, opacity: 0.5, colour: { r: 200, g: 200, b: 200 } },
    ];
    expect(sampleLayers(layers, 2, 'all', true).r).toBe(150);
    expect(sampleLayers(layers, 2, 'current', true).r).toBe(200);
    expect(sampleLayers(layers, 0, 'current-and-below', false).r).toBe(100);
    expect(
      cloneOverlay({ r: 100, g: 100, b: 100 }, { r: 200, g: 200, b: 200 }, 0.5, 'normal').r,
    ).toBe(150);
    expect(
      cloneOverlay({ r: 128, g: 128, b: 128 }, { r: 128, g: 128, b: 128 }, 1, 'multiply').r,
    ).toBeCloseTo(64.25, 1);
  });

  test('red eye detection + fix strength', () => {
    expect(redEyeScore({ r: 220, g: 40, b: 50 })).toBe(170);
    expect(redEyeFix({ r: 220, g: 40, b: 50 }, { pupilSize: 100, darkenAmount: 100 }).r).toBe(45);
    expect(redEyeFix({ r: 210, g: 160, b: 130 }, { pupilSize: 100, darkenAmount: 100 }).r).toBe(
      210,
    );
  });

  test('blur/sharpen/smudge', () => {
    const grid = Array.from({ length: 9 }, (_, i) =>
      i === 4 ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 },
    );
    expect(boxBlurGrid(grid, 3, 3, 1, 100)[4]!.r).toBeCloseTo(255 / 9);
    expect(boxBlurGrid(grid, 3, 3, 1, 0)[4]!.r).toBe(255);
    const row = [
      { r: 0, g: 0, b: 0 },
      { r: 100, g: 100, b: 100 },
      { r: 0, g: 0, b: 0 },
    ];
    expect(unsharpGrid(row, 3, 1, 100, 10)[1]!.r).toBeGreaterThan(100);
    expect(unsharpGrid(row, 3, 1, 100, 200)[1]!.r).toBe(100);
    const smudged = smudgeStep(
      { r: 200, g: 0, b: 0 },
      { r: 0, g: 0, b: 200 },
      { strength: 50, fingerPainting: false, foreground: { r: 0, g: 200, b: 0 } },
    );
    expect(smudged.pixel).toEqual({ r: 100, g: 0, b: 100 });
    expect(smudged.carried.g).toBe(0);
  });

  test('dodge/burn ranges, protect tones, airbrush', () => {
    expect(dodgeBurnRangeWeight(0, 'shadows')).toBe(1);
    expect(dodgeBurnRangeWeight(255, 'shadows')).toBe(0);
    expect(dodgeBurnRangeWeight(127.5, 'midtones')).toBeCloseTo(1);
    const mid = { r: 128, g: 128, b: 128 };
    expect(
      dodgeBurn(mid, { mode: 'dodge', range: 'midtones', exposure: 50, protectTones: false }).r,
    ).toBeGreaterThan(128);
    expect(
      dodgeBurn(mid, { mode: 'burn', range: 'midtones', exposure: 50, protectTones: false }).r,
    ).toBeLessThan(128);
    expect(airbrushBuildUp(0, 3, 0.5)).toBe(0.875);
  });

  test('sponge saturate/desaturate/vibrance weighting', () => {
    const muted = { r: 150, g: 120, b: 120 };
    const spread = (rgb: { r: number; g: number; b: number }) =>
      Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
    expect(spread(sponge(muted, { mode: 'saturate', flow: 100, vibrance: false }))).toBeGreaterThan(
      spread(muted),
    );
    expect(spread(sponge(muted, { mode: 'desaturate', flow: 100, vibrance: false }))).toBeLessThan(
      spread(muted),
    );
    expect(spread(sponge(muted, { mode: 'saturate', flow: 0, vibrance: true }))).toBe(
      spread(muted),
    );
  });

  test('dust/despeckle/reduce noise', () => {
    const flat = Array.from({ length: 25 }, (_, i) =>
      i === 12 ? { r: 255, g: 255, b: 255 } : { r: 120, g: 120, b: 120 },
    );
    expect(dustAndScratches(flat, 5, 5, 1, 10)[12]!.r).toBe(120);
    expect(dustAndScratches(flat, 5, 5, 1, 200)[12]!.r).toBe(255);
    const noisyFlat = Array.from({ length: 9 }, (_, i) =>
      i === 4 ? { r: 130, g: 130, b: 130 } : { r: 120, g: 120, b: 120 },
    );
    expect(despeckle(noisyFlat, 3, 3)[4]!.r).toBe(120);
    expect(
      reduceNoise(
        { r: 200, g: 200, b: 200 },
        { r: 100, g: 100, b: 100 },
        { strength: 100, detail: 0 },
      ).r,
    ).toBe(100);
    expect(
      reduceNoise(
        { r: 200, g: 200, b: 200 },
        { r: 100, g: 100, b: 100 },
        { strength: 100, detail: 100 },
      ).r,
    ).toBe(150);
  });

  test('remove-after-stroke state machine', () => {
    let state = { removeAfterEachStroke: false, pendingRemoval: false, strokesCompleted: 0 };
    state = nextRemoveState(state, 'stroke-end');
    expect(state.pendingRemoval).toBe(true);
    state = nextRemoveState(state, 'apply');
    expect(state.pendingRemoval).toBe(false);
    state = nextRemoveState(state, 'toggle');
    state = nextRemoveState(state, 'stroke-end');
    expect(state.pendingRemoval).toBe(false);
    expect(state.strokesCompleted).toBe(2);
  });
});
