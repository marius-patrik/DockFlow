import { describe, expect, test } from 'bun:test';
import { holeThreadCatalogue } from '../../../packages/client/src/lib/cad/hole-thread-catalogue';
import { resolveHolePlan } from '../../../packages/client/src/lib/cad/resolve-hole-plan';
import { resolveThread } from '../../../packages/client/src/lib/cad/resolve-thread';
import { threadCallout } from '../../../packages/client/src/lib/cad/thread-callout';

describe('cad hole-thread engine (slice 28)', () => {
  test('ISO metric resolution: M6 tap drill, minor, clearance', () => {
    const r = resolveThread({ standard: 'iso-metric', size: 'M6', class: '6H' });
    expect(r.nominal).toBe(6);
    expect(r.pitch).toBe(1);
    expect(r.tapDrill).toBe(5);
    expect(r.minor).toBeCloseTo(4.918, 3);
    expect(r.clearance).toEqual({ close: 6.4, normal: 6.6, free: 7 });
    expect(r.warnings).toEqual([]);
  });

  test('inch and pipe standards resolve with taper flag', () => {
    const unc = resolveThread({ standard: 'unc', size: '1/4-20' });
    expect(unc.nominal).toBeCloseTo(6.35, 3);
    expect(unc.pitch).toBeCloseTo(1.27, 3);
    expect(unc.tapered).toBe(false);
    const npt = resolveThread({ standard: 'npt', size: '1/4 NPT' });
    expect(npt.tapered).toBe(true);
    expect(resolveThread({ standard: 'bsp', size: 'G1/4' }).nominal).toBeCloseTo(13.157, 3);
  });

  test('junk spec falls back with warnings, never throws', () => {
    const r = resolveThread({ standard: 'iso-metric', size: 'M99', class: '9Z' });
    expect(r.spec.size).toBe('M2');
    expect(r.warnings.length).toBe(2);
    expect(resolveThread(undefined).spec.size).toBe('M2');
  });

  test('callouts per standard with handedness and depth', () => {
    expect(threadCallout({ standard: 'iso-metric', size: 'M6' }, { depth: 10 })).toBe(
      'M6×1.0-6H ↧10',
    );
    expect(threadCallout({ standard: 'unc', size: '1/4-20', handedness: 'left' })).toBe(
      '1/4-20 UNC-2B LH',
    );
    expect(threadCallout({ standard: 'bsp', size: 'G1/4' })).toBe('G1/4');
    expect(threadCallout({ standard: 'npt', size: '1/4 NPT' })).toBe('1/4 NPT');
  });

  test('hole plan fits derive cut diameter', () => {
    const base = { position: [0, 0] as [number, number], diameter: 6, depth: 10 };
    const thread = { standard: 'iso-metric' as const, size: 'M6' };
    expect(resolveHolePlan({ ...base, fit: 'tapped', thread }).diameter).toBe(5);
    expect(resolveHolePlan({ ...base, fit: 'clearance', thread }).diameter).toBe(6.6);
    expect(
      resolveHolePlan({ ...base, fit: 'clearance', clearanceGrade: 'free', thread }).diameter,
    ).toBe(7);
    expect(resolveHolePlan({ ...base, fit: 'threaded', thread }).diameter).toBeCloseTo(4.918, 3);
    expect(resolveHolePlan(base).diameter).toBe(6);
  });

  test('placements and concentric centres', () => {
    const sketch = resolveHolePlan({
      position: [0, 0],
      diameter: 5,
      depth: 10,
      placements: [
        [10, 0],
        [-10, 0],
      ],
    });
    expect(sketch.centres).toEqual([
      [0, 0],
      [10, 0],
      [-10, 0],
    ]);
    const conc = resolveHolePlan({
      position: [0, 0],
      diameter: 5,
      depth: 10,
      concentric: { centre: [0, 0], radius: 15, count: 4 },
    });
    expect(conc.centres).toEqual([
      [15, 0],
      [0, 15],
      [-15, 0],
      [0, -15],
    ]);
  });

  test('depth types: legacy throughAll and to-object guard', () => {
    const base = { position: [0, 0] as [number, number], diameter: 5, depth: 10 };
    expect(resolveHolePlan({ ...base, throughAll: true }).depthType).toBe('through-all');
    expect(resolveHolePlan({ ...base, depthType: 'to-object', targetZ: 2 }).depthType).toBe(
      'to-object',
    );
    const guarded = resolveHolePlan({ ...base, depthType: 'to-object' });
    expect(guarded.depthType).toBe('distance');
    expect(guarded.warnings.length).toBe(1);
  });

  test('catalogue covers five standards with status notes', () => {
    const cat = holeThreadCatalogue();
    expect(cat.standards.map((s) => s.standard)).toEqual([
      'iso-metric',
      'unc',
      'unf',
      'bsp',
      'npt',
    ]);
    expect(cat.status.length).toBe(3);
  });
});
