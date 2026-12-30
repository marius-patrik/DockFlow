import { describe, expect, test } from 'bun:test';
import { resolveLoft, solidLoftCatalogue } from '../../../packages/client/src/lib/cad/solid-loft';

const sections = [
  { sketchId: 's1', z: 0, scale: 1 },
  { sketchId: 's1', z: 30, scale: 1 },
];

describe('cad solid loft guide rails / centreline / end conditions (row 39)', () => {
  test('catalogue names conditions and defaults', () => {
    const catalogue = solidLoftCatalogue();
    expect(catalogue.endConditions).toEqual(['free', 'tangent', 'smooth']);
    expect(catalogue.defaults.startCondition).toBe('free');
  });

  test('plain loft resolves to its sections unchanged', () => {
    const resolved = resolveLoft({ sections });
    expect(resolved.warnings).toEqual([]);
    expect(resolved.stations).toEqual([
      { sketchId: 's1', z: 0, scale: 1, offset: [0, 0], source: 'section' },
      { sketchId: 's1', z: 30, scale: 1, offset: [0, 0], source: 'section' },
    ]);
    expect(resolved.railFactors).toEqual([1, 1]);
  });

  test('guide rail vertex becomes a station scaled by rail distance', () => {
    const resolved = resolveLoft({
      sections,
      guideRails: [
        {
          points: [
            [10, 0, 0],
            [20, 0, 15],
            [10, 0, 30],
          ],
        },
      ],
    });
    expect(resolved.stations.map((s) => [s.z, s.scale, s.source])).toEqual([
      [0, 1, 'section'],
      [15, 2, 'guide'],
      [30, 1, 'section'],
    ]);
    expect(resolved.railSpread).toBe(0);
  });

  test('centreline carries the profile origin and rails measure from it', () => {
    const resolved = resolveLoft({
      sections,
      centreline: [
        [0, 0, 0],
        [10, 0, 15],
        [0, 0, 30],
      ],
      guideRails: [
        {
          points: [
            [10, 0, 0],
            [30, 0, 15],
            [10, 0, 30],
          ],
        },
      ],
    });
    const mid = resolved.stations[1];
    expect(mid?.offset).toEqual([10, 0]);
    // Rail is 20 from the centreline at mid-height vs 10 at the
    // first section, so the profile doubles there.
    expect(mid?.scale).toBe(2);
  });

  test('multiple rails average and report their spread', () => {
    const resolved = resolveLoft({
      sections,
      guideRails: [
        {
          points: [
            [10, 0, 0],
            [20, 0, 30],
          ],
        },
        {
          points: [
            [-10, 0, 0],
            [-30, 0, 30],
          ],
        },
      ],
    });
    expect(resolved.railFactors).toEqual([1, 2.5]);
    expect(resolved.railSpread).toBe(1);
    expect(resolved.stations[1]?.scale).toBe(2.5);
  });

  test('tangent end condition pins the derivative, magnitude scales it', () => {
    const taper = [
      { sketchId: 's1', z: 0, scale: 1 },
      { sketchId: 's1', z: 30, scale: 0.5 },
    ];
    const tangent = resolveLoft({ sections: taper, startCondition: 'tangent' });
    expect(tangent.stations[1]).toEqual({
      sketchId: 's1',
      z: 3,
      scale: 0.95,
      offset: [0, 0],
      source: 'start-ghost',
    });
    const stronger = resolveLoft({
      sections: taper,
      startCondition: 'tangent',
      startMagnitude: 2,
      endCondition: 'tangent',
    });
    expect(stronger.stations[1]?.scale).toBeCloseTo(0.9);
    expect(stronger.stations.at(-2)).toEqual({
      sketchId: 's1',
      z: 27,
      scale: 0.55,
      offset: [0, 0],
      source: 'end-ghost',
    });
    // The solid still ends exactly at the end sections.
    expect(stronger.stations[0]?.z).toBe(0);
    expect(stronger.stations.at(-1)?.z).toBe(30);
  });

  test('smooth end condition follows the quadratic through three sections', () => {
    const resolved = resolveLoft({
      sections: [
        { sketchId: 's1', z: 0, scale: 1 },
        { sketchId: 's1', z: 15, scale: 0.5 },
        { sketchId: 's1', z: 30, scale: 1 },
      ],
      startCondition: 'smooth',
      endCondition: 'smooth',
    });
    expect(resolved.stations.map((s) => [s.z, Number(s.scale.toFixed(4)), s.source])).toEqual([
      [0, 1, 'section'],
      [1.5, 0.905, 'start-ghost'],
      [3, 0.82, 'start-ghost'],
      [15, 0.5, 'section'],
      [27, 0.82, 'end-ghost'],
      [28.5, 0.905, 'end-ghost'],
      [30, 1, 'section'],
    ]);
  });

  test('junk is named and dropped, never thrown', () => {
    const resolved = resolveLoft({
      sections: [
        { sketchId: 's1', z: 0, scale: -2 },
        { sketchId: 's1', z: 30 },
      ],
      guideRails: [{ points: [[0, 0, 0]] }],
      centreline: [[0, 0, 0]],
      startCondition: 'bogus' as never,
      startMagnitude: 99,
    });
    expect(resolved.stations).toHaveLength(2);
    expect(resolved.stations[0]?.scale).toBe(1);
    expect(resolved.warnings.length).toBeGreaterThanOrEqual(4);
    expect(resolveLoft({ sections: [sections[0] as never] }).stations).toEqual([]);
    const smoothTwo = resolveLoft({ sections, startCondition: 'smooth' });
    expect(smoothTwo.warnings.some((w) => w.includes('resolved as tangent'))).toBe(true);
  });
});
