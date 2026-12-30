import { describe, expect, test } from 'bun:test';
import {
  cornerSeamCatalogue,
  planCornerSeams,
  resolveCornerSeam,
} from '../../../packages/client/src/lib/cad/corner-seam';

describe('cad corner seam / rip engine (§7)', () => {
  test('catalogue lists seam types, defaults and limits', () => {
    const catalogue = cornerSeamCatalogue();
    expect(catalogue.seamTypes).toEqual(['butt', 'miter', 'overlap', 'rip']);
    expect(catalogue.defaults.cornerAngleDeg).toBe(90);
    expect(catalogue.limits.maxCornersPerPlan).toBe(64);
  });

  test('butt at 90°: through wall untrimmed, butt wall stops one thickness + gap short', () => {
    const r = resolveCornerSeam({ seamType: 'butt', thickness: 2, gap: 0.2, heightA: 30 });
    expect(r.trimA).toBe(0);
    expect(r.trimB).toBeCloseTo(2.2);
    expect(r.seamFaceWidth).toBe(2);
    expect(r.seamLength).toBe(30 - 2 - 2);
    expect(r.weldLength).toBe(r.seamLength);
    expect(r.seamFaceArea).toBeCloseTo(2 * 26);
    expect(r.closedCorner).toBe(true);
    expect(r.warnings).toEqual([]);
  });

  test('butt at an acute corner stops further short (thickness / sin angle)', () => {
    const r = resolveCornerSeam({ seamType: 'butt', thickness: 2, gap: 0, cornerAngleDeg: 60 });
    expect(r.trimB).toBeCloseTo(2 / Math.sin(Math.PI / 3));
    expect(r.trimB).toBeGreaterThan(2);
  });

  test('miter at 90°: both walls trim half a thickness, face is the diagonal', () => {
    const r = resolveCornerSeam({ seamType: 'miter', thickness: 2, gap: 0, heightA: 30 });
    expect(r.trimA).toBeCloseTo(1);
    expect(r.trimB).toBeCloseTo(1);
    expect(r.miterAngleDeg).toBe(45);
    expect(r.seamFaceWidth).toBeCloseTo(2 * Math.SQRT2);
    expect(r.weldLength).toBe(r.seamLength);
  });

  test('miter trims stay symmetric and grow as the corner sharpens', () => {
    const square = resolveCornerSeam({ seamType: 'miter', thickness: 2, cornerAngleDeg: 90 });
    const sharp = resolveCornerSeam({ seamType: 'miter', thickness: 2, cornerAngleDeg: 45 });
    expect(sharp.trimA).toBe(sharp.trimB);
    expect(sharp.trimA).toBeGreaterThan(square.trimA);
    expect(sharp.miterAngleDeg).toBe(67.5);
  });

  test('overlap: lap wall extends past the corner, contact patch, fasteners, no weld', () => {
    const r = resolveCornerSeam({
      seamType: 'overlap',
      thickness: 2,
      overlapLength: 12,
      heightA: 52,
    });
    expect(r.trimA).toBe(0);
    expect(r.trimB).toBe(-12);
    expect(r.gap).toBe(0);
    expect(r.closedCorner).toBe(true);
    expect(r.weldLength).toBe(0);
    expect(r.seamLength).toBe(48);
    expect(r.seamFaceArea).toBe(12 * 48);
    expect(r.fastenerCount).toBe(2);
  });

  test('short overlap and thin gap warn', () => {
    const lap = resolveCornerSeam({ seamType: 'overlap', thickness: 2, overlapLength: 4 });
    expect(lap.warnings.some((w) => w.includes('weak lap'))).toBe(true);
    const tight = resolveCornerSeam({ seamType: 'butt', thickness: 2, gap: 0 });
    expect(tight.warnings.some((w) => w.includes('tear'))).toBe(true);
  });

  test('rip: no wall trim, slit past the bend tangent, projected folded gap', () => {
    const r = resolveCornerSeam({
      seamType: 'rip',
      thickness: 2,
      bendRadius: 3,
      gap: 0.2,
      ripWidth: 1,
      heightA: 30,
    });
    expect(r.trimA).toBe(0);
    expect(r.trimB).toBe(0);
    expect(r.ripLength).toBeCloseTo(5.2);
    expect(r.gap).toBeCloseTo(Math.sin(Math.PI / 4));
    expect(r.weldLength).toBe(0);
    expect(r.seamFaceArea).toBe(0);
    expect(r.notch.area).toBeCloseTo(5.2);
    expect(r.notch.polygon).toHaveLength(4);
  });

  test('flat notch spans bend tangent offset plus each wall trim', () => {
    const r = resolveCornerSeam({
      seamType: 'butt',
      thickness: 2,
      bendRadius: 2,
      gap: 0.2,
      heightA: 30,
    });
    expect(r.notch.widthA).toBeCloseTo(4);
    expect(r.notch.widthB).toBeCloseTo(6.2);
    expect(r.notch.area).toBeCloseTo(4 * 6.2);
  });

  test('seam length follows the shorter wall and reports top mismatch', () => {
    const r = resolveCornerSeam({ seamType: 'butt', thickness: 2, heightA: 40, heightB: 25 });
    expect(r.seamLength).toBe(21);
    expect(r.topMismatch).toBe(15);
  });

  test('junk input never throws: defaults, clamps and warnings', () => {
    const r = resolveCornerSeam({
      // biome-ignore lint/suspicious/noExplicitAny: junk-shape probe
      seamType: 'welded' as any,
      thickness: Number.NaN,
      cornerAngleDeg: 400,
      gap: -5,
    });
    expect(r.seamType).toBe('butt');
    expect(r.thickness).toBe(2);
    expect(r.cornerAngleDeg).toBe(175);
    expect(r.gap).toBe(0);
    expect(r.warnings.length).toBeGreaterThanOrEqual(2);
    expect(resolveCornerSeam().seamType).toBe('butt');
  });

  test('plan resolves a four-corner tray and totals weld / notch / closed', () => {
    const corner = { seamType: 'butt' as const, thickness: 2, gap: 0.2, heightA: 30 };
    const plan = planCornerSeams([corner, corner, corner, corner]);
    expect(plan.corners).toHaveLength(4);
    expect(plan.totalWeldLength).toBeCloseTo(4 * 26);
    expect(plan.closedCorners).toBe(4);
    expect(plan.totalFasteners).toBe(0);
    expect(plan.totalNotchArea).toBeGreaterThan(0);
    expect(plan.warnings).toEqual([]);
  });

  test('plan caps at 64 corners and prefixes per-corner warnings', () => {
    const plan = planCornerSeams(
      Array.from({ length: 70 }, () => ({ seamType: 'butt' as const, gap: 0 })),
    );
    expect(plan.corners).toHaveLength(64);
    expect(plan.warnings[0]).toContain('capped at 64');
    expect(plan.warnings.some((w) => w.startsWith('corner 1:'))).toBe(true);
    expect(planCornerSeams().corners).toEqual([]);
  });
});
