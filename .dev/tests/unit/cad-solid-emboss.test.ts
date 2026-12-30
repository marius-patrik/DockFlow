import { describe, expect, test } from 'bun:test';
import {
  embossFeature,
  resolveEmboss,
  solidEmbossCatalogue,
} from '../../../packages/client/src/lib/cad/solid-emboss';

describe('cad emboss / deboss on a cylindrical face (row 39)', () => {
  test('catalogue names modes and defaults', () => {
    const catalogue = solidEmbossCatalogue();
    expect(catalogue.modes).toEqual(['emboss', 'deboss']);
    expect(catalogue.defaults).toEqual({
      mode: 'emboss',
      depth: 2,
      taperAngle: 0,
      radius: 10,
      angleDeg: 0,
    });
  });

  test('emboss resolves the raised annular shell and tangent frame', () => {
    const resolved = resolveEmboss({ radius: 10, depth: 2, angleDeg: 90 });
    expect(resolved.operation).toBe('join');
    expect(resolved.innerRadius).toBe(10);
    expect(resolved.outerRadius).toBe(12);
    expect(resolved.tangentPoint).toEqual([expect.closeTo(0), 10, 0]);
    expect(resolved.normal).toEqual([expect.closeTo(0), 1, 0]);
    expect(resolved.xAxis).toEqual([-1, expect.closeTo(0), 0]);
    expect(resolved.yAxis).toEqual([0, 0, 1]);
    expect(resolved.warnings).toEqual([]);
  });

  test('deboss resolves the engraved shell and cuts', () => {
    const resolved = resolveEmboss({ mode: 'deboss', radius: 10, depth: 3 });
    expect(resolved.operation).toBe('cut');
    expect(resolved.innerRadius).toBe(7);
    expect(resolved.outerRadius).toBe(10);
    expect(resolved.warnings).toEqual([]);
  });

  test('taper narrows the far face by depth·tan(taper) per side', () => {
    const resolved = resolveEmboss({
      radius: 10,
      depth: 2,
      taperAngle: 45,
      profileWidth: 8,
      profileHeight: 10,
    });
    expect(resolved.taperOffset).toBeCloseTo(2);
    expect(resolved.farWidth).toBeCloseTo(4);
    expect(resolved.farHeight).toBeCloseTo(6);
  });

  test('wrap angle measures the profile span on the face', () => {
    const resolved = resolveEmboss({ radius: 10, profileWidth: 20 });
    // Half-width 10 on radius 10 subtends 45° each side.
    expect(resolved.wrapAngleDeg).toBeCloseTo(90);
  });

  test('centre and angle normalisation place the tangent point', () => {
    const resolved = resolveEmboss({ centre: [5, -2], radius: 10, angleDeg: 450 });
    expect(resolved.angleDeg).toBe(90);
    expect(resolved.tangentPoint[0]).toBeCloseTo(5);
    expect(resolved.tangentPoint[1]).toBeCloseTo(8);
  });

  test('junk input resolves with named warnings', () => {
    const resolved = resolveEmboss({
      mode: 'deboss',
      radius: -1,
      depth: 0,
      taperAngle: 80,
      profileWidth: 1,
      profileHeight: 1,
    });
    expect(resolved.radius).toBe(10);
    expect(resolved.depth).toBe(2);
    expect(resolved.taperAngle).toBe(45);
    expect(resolved.warnings.length).toBeGreaterThanOrEqual(3);
    const deep = resolveEmboss({ mode: 'deboss', radius: 10, depth: 12 });
    expect(deep.warnings[0]).toContain('reaches the cylinder axis');
  });

  test('feature builder stores the resolved cylinder and operation', () => {
    const feature = embossFeature({
      id: 'e1',
      name: 'Logo',
      sketchId: 's1',
      mode: 'deboss',
      depth: 1.5,
      taperAngle: 10,
      centre: [1, 2],
      radius: 15,
      angleDeg: 30,
    });
    expect(feature).toEqual({
      id: 'e1',
      kind: 'emboss',
      name: 'Logo',
      sketchId: 's1',
      mode: 'deboss',
      depth: 1.5,
      taperAngle: 10,
      cylinder: { centre: [1, 2], radius: 15, angleDeg: 30 },
      operation: 'cut',
    });
  });
});
