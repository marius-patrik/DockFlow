import { describe, expect, test } from 'bun:test';
import {
  pressPullCatalogue,
  resolvePressPull,
} from '../../../packages/client/src/lib/cad/press-pull';

describe('cad press-pull direct edit (row 39)', () => {
  test('catalogue lists targets and the hole drag rule', () => {
    const catalogue = pressPullCatalogue();
    expect(catalogue.targets).toEqual(['face', 'fillet', 'hole']);
    expect(catalogue.holeDragDoublesDiameter).toBe(true);
    expect(catalogue.patchKinds).toEqual(['offsetFace', 'fillet', 'hole']);
  });

  test('face drag resolves an offsetFace patch, inward limited by thickness', () => {
    const out = resolvePressPull({ target: 'face', current: 10, drag: 2.5, face: 'bottom' });
    expect(out.ok).toBe(true);
    expect(out.value).toBe(12.5);
    expect(out.patch).toEqual({ kind: 'offsetFace', face: 'bottom', distance: 2.5 });
    const through = resolvePressPull({ target: 'face', current: 10, drag: -10, thickness: 10 });
    expect(through.ok).toBe(false);
    expect(through.patch).toBeNull();
    expect(through.limits.min).toBe(0);
    expect(through.refusals[0]).toContain('opposite face');
    const inside = resolvePressPull({ target: 'face', current: 10, value: 4, thickness: 10 });
    expect(inside.ok).toBe(true);
    expect(inside.drag).toBe(-6);
  });

  test('fillet radius drag/value, adjacent-face limit, removal refused by name', () => {
    const out = resolvePressPull({
      target: 'fillet',
      current: 3,
      drag: 1.5,
      adjacentWidths: [8, 5],
    });
    expect(out.ok).toBe(true);
    expect(out.patch).toEqual({ kind: 'fillet', radius: 4.5 });
    expect(out.limits.max).toBe(5);
    const tooBig = resolvePressPull({
      target: 'fillet',
      current: 3,
      value: 6,
      adjacentWidths: [5],
    });
    expect(tooBig.ok).toBe(false);
    expect(tooBig.refusals[0]).toContain('narrowest adjacent face');
    const removed = resolvePressPull({ target: 'fillet', current: 3, drag: -3 });
    expect(removed.ok).toBe(false);
    expect(removed.refusals[0]).toContain('delete the fillet feature');
  });

  test('hole wall drag doubles into diameter; edge and counterbore limits refuse', () => {
    const out = resolvePressPull({ target: 'hole', current: 6, drag: 0.5, minEdgeDistance: 10 });
    expect(out.ok).toBe(true);
    expect(out.value).toBe(7);
    expect(out.delta).toBe(1);
    expect(out.drag).toBe(0.5);
    expect(out.patch).toEqual({ kind: 'hole', diameter: 7 });
    expect(out.limits.max).toBe(20);
    const breakthrough = resolvePressPull({
      target: 'hole',
      current: 6,
      value: 20,
      minEdgeDistance: 10,
    });
    expect(breakthrough.ok).toBe(false);
    expect(breakthrough.refusals[0]).toContain('breaks through');
    const counterbore = resolvePressPull({
      target: 'hole',
      current: 6,
      value: 10,
      counterboreDiameter: 10,
    });
    expect(counterbore.ok).toBe(false);
    expect(counterbore.refusals[0]).toContain('counterbore');
  });

  test('fit-derived diameter warns on override, snap rounds the value', () => {
    const fit = resolvePressPull({ target: 'hole', current: 6.8, value: 7.2, fit: 'tapped' });
    expect(fit.ok).toBe(true);
    expect(fit.warnings[0]).toContain('tapped fit');
    const snapped = resolvePressPull({ target: 'fillet', current: 3, drag: 0.3, snap: 0.5 });
    expect(snapped.value).toBe(3.5);
    expect(snapped.warnings[0]).toContain('snapped');
    const unchanged = resolvePressPull({ target: 'face', current: 10, drag: 0 });
    expect(unchanged.ok).toBe(true);
    expect(unchanged.warnings[0]).toContain('does not change');
  });

  test('junk and ambiguity refuse by name, never clamp', () => {
    expect(resolvePressPull({ target: 'face', current: 10 }).refusals[0]).toContain(
      'drag or an absolute value',
    );
    expect(
      resolvePressPull({ target: 'face', current: 10, drag: 1, value: 11 }).refusals[0],
    ).toContain('not both');
    expect(resolvePressPull({ target: 'hole', current: Number.NaN, drag: 1 }).ok).toBe(false);
    expect(resolvePressPull({ target: 'fillet', current: -1, drag: 1 }).refusals[0]).toContain(
      'must be positive',
    );
    expect(
      resolvePressPull({ target: 'fillet', current: 3, drag: 1, adjacentWidths: [0] }).ok,
    ).toBe(false);
    expect(
      resolvePressPull({ target: 'hole', current: 6, drag: 1, snap: 0 }).refusals[0],
    ).toContain('snap');
  });
});
