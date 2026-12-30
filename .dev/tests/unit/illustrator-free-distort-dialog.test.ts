import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  defaultFreeDistortCorners,
  freeDistortDialogFields,
  freeDistortDialogState,
  freeDistortEffect,
  freeDistortPreviewPoint,
  freeDistortResultBounds,
  identityFreeDistortCorners,
  isIdentityFreeDistort,
  normalizeFreeDistortCorners,
  setFreeDistortCorner,
  setFreeDistortCornerPercent,
  validateFreeDistortCorners,
} from '../../../plugins/vector/functions/illustrator/free-distort-dialog';
describe('free distort dialog engine (PLAN row 40)', () => {
  test('identity corners validate, area 1, no moved corners', () => {
    const state = freeDistortDialogState(identityFreeDistortCorners());
    expect(state.validation).toMatchObject({ ok: true, signedArea: 1, concave: false });
    expect(state.identity).toBe(true);
    expect(state.movedCorners).toBe(0);
    expect(state.status).toContain('identity');
  });

  test('catalog default trapezoid is valid and moves two corners', () => {
    const state = freeDistortDialogState(defaultFreeDistortCorners());
    expect(state.validation.ok).toBe(true);
    expect(state.movedCorners).toBe(2);
    expect(isIdentityFreeDistort(defaultFreeDistortCorners())).toBe(false);
  });

  test('normalise clamps to dialog range and repairs junk', () => {
    const corners = normalizeFreeDistortCorners([
      { x: -5, y: Number.NaN },
      { x: 9, y: 0 },
    ]);
    expect(corners[0]).toEqual({ x: 0, y: 0 }); // non-finite -> identity corner
    expect(corners[1]).toEqual({ x: 2, y: 0 });
    expect(corners[2]).toEqual({ x: 1, y: 1 }); // missing -> identity
    expect(corners[3]).toEqual({ x: 0, y: 1 });
  });

  test('bow-tie quad is a named refusal and cannot become an effect', () => {
    const bowtie = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ];
    const validation = validateFreeDistortCorners(bowtie);
    expect(validation.ok).toBe(false);
    expect(validation.selfIntersecting).toBe(true);
    expect(validation.refusal).toContain('bow-tie');
    expect(() => freeDistortEffect(bowtie, 'fx1')).toThrow('bow-tie');
    expect(freeDistortDialogState(bowtie).status).toContain('bow-tie');
  });

  test('degenerate quad (collapsed edge) refuses by name', () => {
    const flat = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    const validation = validateFreeDistortCorners(flat);
    expect(validation.ok).toBe(false);
    expect(validation.refusal).toContain('degenerate');
  });

  test('concave quad is legal and flagged', () => {
    const concave = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0.4, y: 0.4 },
      { x: 0, y: 1 },
    ];
    const validation = validateFreeDistortCorners(concave);
    expect(validation.ok).toBe(true);
    expect(validation.concave).toBe(true);
    expect(freeDistortDialogState(concave).status).toContain('concave');
  });

  test('fields carry percent, points with bounds, and moved flags', () => {
    const fields = freeDistortDialogFields(defaultFreeDistortCorners(), {
      x: 100,
      y: 50,
      width: 200,
      height: 100,
    });
    expect(fields.map((f) => f.id)).toEqual([
      'top-left',
      'top-right',
      'bottom-right',
      'bottom-left',
    ]);
    expect(fields[0]).toMatchObject({ xPercent: 10, yPercent: 0, xPt: 120, yPt: 50, moved: true });
    expect(fields[2]).toMatchObject({ xPercent: 100, xPt: 300, yPt: 150, moved: false });
    expect(freeDistortDialogFields(identityFreeDistortCorners())[0]?.xPt).toBeNull();
  });

  test('corner edits by drag point and by percent agree', () => {
    const byDrag = setFreeDistortCorner(identityFreeDistortCorners(), 'top-left', {
      x: 0.25,
      y: -0.1,
    });
    const byPercent = setFreeDistortCornerPercent(
      identityFreeDistortCorners(),
      'top-left',
      25,
      -10,
    );
    expect(byDrag).toEqual(byPercent);
    expect(byDrag[0]).toEqual({ x: 0.25, y: -0.1 });
    // original untouched
    expect(identityFreeDistortCorners()[0]).toEqual({ x: 0, y: 0 });
  });

  test('preview point matches bilinear evaluation corners and centre', () => {
    const corners = defaultFreeDistortCorners();
    expect(freeDistortPreviewPoint(corners, 0, 0)).toEqual(corners[0]);
    expect(freeDistortPreviewPoint(corners, 1, 1)).toEqual(corners[2]);
    expect(freeDistortPreviewPoint(corners, 0.5, 0.5)).toEqual({ x: 0.5, y: 0.5 });
    expect(freeDistortPreviewPoint(identityFreeDistortCorners(), 0.3, 0.7)).toEqual({
      x: 0.3,
      y: 0.7,
    });
  });

  test('result bounds span the distorted quad in points', () => {
    expect(
      freeDistortResultBounds(
        [
          { x: -0.1, y: 0 },
          { x: 1.2, y: 0 },
          { x: 1, y: 1.5 },
          { x: 0, y: 1 },
        ],
        { x: 100, y: 100, width: 200, height: 100 },
      ),
    ).toEqual({ x: 80, y: 100, width: 260, height: 150 });
  });

  test('effect payload carries normalised corners', () => {
    const effect = freeDistortEffect(defaultFreeDistortCorners(), 'fx9');
    expect(effect).toMatchObject({ id: 'fx9', visible: true, kind: 'free-distort' });
    expect(effect.corners).toEqual(defaultFreeDistortCorners());
  });
});
