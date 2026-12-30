import { describe, expect, test } from 'bun:test';
import {
  buildUpAlpha,
  colourDynamics,
  controlFactor,
  dabPositions,
  floodCoverage,
  gradientColour,
  gradientT,
  mixerStep,
  paintingSummary,
  patternCoord,
  pulledString,
  scatterDabs,
  searchPaintingCases,
  seededRng,
  shapeDynamics,
  symmetryTransforms,
  textureAlpha,
  tipAlpha,
  transferAlpha,
} from '@dockflow/plugin-image/functions/image-painting';

describe('image painting & brush verification (§49)', () => {
  test('catalogue search folds diacritics', () => {
    expect(paintingSummary().total).toBe(12);
    expect(searchPaintingCases('symmetry').length).toBeGreaterThan(0);
    expect(searchPaintingCases('zzz-no-match')).toEqual([]);
  });

  test('tip profile falloff, roundness, pencil, wet edges', () => {
    expect(tipAlpha({ dx: 0, dy: 0, size: 40, hardness: 0.5 })).toBe(1);
    expect(tipAlpha({ dx: 15, dy: 0, size: 40, hardness: 0.5 })).toBe(0.5);
    expect(tipAlpha({ dx: 21, dy: 0, size: 40, hardness: 0.5 })).toBe(0);
    expect(tipAlpha({ dx: 0, dy: 11, size: 40, hardness: 1, roundness: 0.5 })).toBe(0);
    expect(tipAlpha({ dx: 19, dy: 0, size: 40, hardness: 0, pencil: true })).toBe(1);
    expect(tipAlpha({ dx: 17, dy: 0, size: 40, hardness: 0.5, wetEdges: true })).toBeGreaterThan(
      tipAlpha({ dx: 17, dy: 0, size: 40, hardness: 0.5 }),
    );
  });

  test('dab spacing arc-length with corner carry', () => {
    const line = dabPositions(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      20,
      25,
    );
    expect(line.length).toBe(21);
    expect(line[1]!.x).toBe(5);
    const corner = dabPositions(
      [
        { x: 0, y: 0 },
        { x: 12, y: 0 },
        { x: 12, y: 12 },
      ],
      20,
      50,
    );
    expect(corner.length).toBe(3);
    expect(corner[2]!.y).toBe(8);
  });

  test('shape dynamics seeded, floors, control factors', () => {
    const run = () => {
      const rng = seededRng(7);
      return Array.from({ length: 50 }, () =>
        shapeDynamics(
          {
            size: 40,
            sizeJitter: 1,
            roundnessJitter: 1,
            minDiameterPercent: 25,
            minRoundnessPercent: 10,
          },
          rng,
        ),
      );
    };
    expect(run()).toEqual(run());
    expect(run().every((dab) => dab.size >= 10 && dab.roundness >= 0.1)).toBe(true);
    expect(controlFactor('fade', { fadeIndex: 25, fadeSteps: 25 })).toBe(0);
    expect(controlFactor('pressure', { pressure: 0.5 })).toBe(0.5);
    expect(controlFactor('off', {})).toBe(1);
  });

  test('scattering bounds + count', () => {
    const dabs = scatterDabs(
      { x: 100, y: 100 },
      { size: 20, scatterPercent: 100, bothAxes: true, count: 8 },
      seededRng(11),
    );
    expect(dabs.length).toBe(8);
    expect(dabs.every((dab) => Math.abs(dab.x - 100) <= 20)).toBe(true);
  });

  test('texture modes exact values', () => {
    expect(textureAlpha(0.8, 0.5, { mode: 'multiply', depth: 1 })).toBe(0.4);
    expect(textureAlpha(0.8, 0, { mode: 'subtract', depth: 0.5 })).toBeCloseTo(0.3);
    expect(textureAlpha(0.8, 0.5, { mode: 'hard-mix', depth: 1 })).toBe(1);
    expect(textureAlpha(0.8, 0, { mode: 'multiply', depth: 0, minDepth: 0.5 })).toBe(0.4);
  });

  test('colour dynamics zero jitter is foreground, seeded replays', () => {
    expect(
      colourDynamics({ r: 200, g: 40, b: 60 }, { r: 20, g: 80, b: 220 }, {}, seededRng(5)),
    ).toEqual({ r: 200, g: 40, b: 60 });
    const jitter = { fgBgJitter: 1, hueJitter: 0.2 };
    expect(
      colourDynamics({ r: 200, g: 40, b: 60 }, { r: 20, g: 80, b: 220 }, jitter, seededRng(5)),
    ).toEqual(
      colourDynamics({ r: 200, g: 40, b: 60 }, { r: 20, g: 80, b: 220 }, jitter, seededRng(5)),
    );
  });

  test('transfer + build-up cap', () => {
    expect(transferAlpha({ opacity: 0.8, flow: 0.5 }, seededRng(2)).dabAlpha).toBe(0.5);
    expect(buildUpAlpha(0.5, 2, 1)).toBe(0.75);
    expect(buildUpAlpha(0.5, 20, 0.8)).toBe(0.8);
  });

  test('pulled string, catch-up, zoom', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ];
    expect(pulledString(points, 15)[2]!.x).toBe(5);
    expect(pulledString(points, 15, { catchUp: true }).at(-1)!.x).toBe(20);
    expect(pulledString(points, 15, { zoom: 2 })[1]!.x).toBe(2.5);
  });

  test('symmetry transforms counts + mirrors', () => {
    const canvas = { width: 200, height: 100 };
    expect(symmetryTransforms({ x: 30, y: 40 }, canvas, 'vertical')[1]).toEqual({ x: 170, y: 40 });
    expect(symmetryTransforms({ x: 30, y: 40 }, canvas, 'dual-axis').length).toBe(4);
    expect(symmetryTransforms({ x: 130, y: 50 }, canvas, 'radial', { segments: 6 }).length).toBe(6);
    expect(symmetryTransforms({ x: 130, y: 50 }, canvas, 'mandala', { segments: 6 }).length).toBe(
      12,
    );
    expect(symmetryTransforms({ x: 130, y: 50 }, canvas, 'parallel', { segments: 3 }).length).toBe(
      3,
    );
  });

  test('mixer reservoir depletion + pickup', () => {
    const dry = mixerStep(
      { load: 1, colour: { r: 200, g: 0, b: 0 } },
      { r: 0, g: 0, b: 200 },
      { wet: 0, mix: 0, flow: 1 },
    );
    expect(dry.state.load).toBe(0.8);
    expect(dry.state.colour.r).toBe(200);
    const wet = mixerStep(
      { load: 1, colour: { r: 200, g: 0, b: 0 } },
      { r: 0, g: 0, b: 200 },
      { wet: 1, mix: 1, flow: 1 },
    );
    expect(wet.state.colour).toEqual({ r: 0, g: 0, b: 200 });
  });

  test('flood coverage contiguous vs global', () => {
    const grid = [
      [100, 100, 200, 100],
      [100, 200, 200, 100],
      [100, 100, 200, 100],
    ];
    expect(floodCoverage(grid, { x: 0, y: 0 }, 10, true)).toBe(5);
    expect(floodCoverage(grid, { x: 0, y: 0 }, 10, false)).toBe(8);
  });

  test('gradient types, stops, pattern wrap', () => {
    expect(gradientT('linear', { x: 25, y: 9 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(0.25);
    expect(gradientT('reflected', { x: 25, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(0.5);
    expect(gradientT('diamond', { x: 30, y: 40 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(0.7);
    const mid = gradientColour(
      [
        { pos: 0, colour: { r: 0, g: 0, b: 0 }, opacity: 0 },
        { pos: 1, colour: { r: 255, g: 255, b: 255 }, opacity: 1 },
      ],
      0.5,
    );
    expect(mid.colour.r).toBe(128);
    expect(patternCoord({ x: 130, y: -10 }, { tileWidth: 64, tileHeight: 64 })).toEqual({
      x: 2,
      y: 54,
    });
  });
});
