import { describe, expect, test } from 'bun:test';
import {
  applyPaintOperator,
  applyPaintStroke,
  applyVertexGroupOperator,
  blendChannel,
  defaultPaintBrush,
  gradientPaletteColor,
  paintStatistics,
  samplePaint,
  weightToColor,
} from '../../../packages/client/src/lib/blender/paint';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import type { BlenderMesh, Vec3 } from '../../../packages/client/src/lib/blender/scene-types';
import {
  applySculptStroke,
  defaultSculptBrush,
} from '../../../packages/client/src/lib/blender/sculpt';

const colorAt = (mesh: BlenderMesh, index: number): Vec3 => mesh.sculpt?.colors[index] ?? [1, 1, 1];

const dabAt = (co: Vec3, delta?: Vec3) => ({
  co,
  normal: [0, 1, 0] as Vec3,
  pressure: 1,
  ...(delta ? { delta } : {}),
});

/** Flat 3x3 grid in XZ, spacing 1 — paint maths stays readable. */
function gridMesh(): BlenderMesh {
  const vertices: Vec3[] = [];
  for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) vertices.push([x, 0, z]);
  const faces: number[][] = [];
  for (let z = 0; z < 2; z++)
    for (let x = 0; x < 2; x++) {
      const a = z * 3 + x;
      faces.push([a, a + 3, a + 4, a + 1]);
    }
  return { vertices, faces };
}

describe('paint blend + ramp + palette', () => {
  test('blend modes', () => {
    expect(blendChannel(0.5, 0.5, 'mix', 1)).toBe(0.5);
    expect(blendChannel(0.5, 0.25, 'add', 1)).toBe(0.75);
    expect(blendChannel(0.5, 0.25, 'subtract', 1)).toBe(0.25);
    expect(blendChannel(0.5, 0.5, 'multiply', 1)).toBe(0.25);
    expect(blendChannel(0.5, 0.5, 'screen', 1)).toBe(0.75);
    expect(blendChannel(0.5, 0.2, 'darken', 1)).toBe(0.2);
    expect(blendChannel(0.5, 0.2, 'lighten', 1)).toBe(0.5);
    expect(blendChannel(0.5, 0.2, 'difference', 1)).toBeCloseTo(0.3);
    expect(blendChannel(0, 1, 'mix', 0.5)).toBe(0.5);
    expect(blendChannel(0.9, 0.9, 'add', 1)).toBe(1);
  });

  test('weight ramp endpoints and midpoint', () => {
    expect(weightToColor(0)).toEqual([0, 0, 1]);
    expect(weightToColor(0.5)).toEqual([0, 1, 0]);
    expect(weightToColor(1)).toEqual([1, 0, 0]);
    expect(weightToColor(0.75)).toEqual([1, 1, 0]);
  });

  test('gradient palette interpolation', () => {
    const stops: Vec3[] = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 1],
    ];
    expect(gradientPaletteColor(stops, 0)).toEqual([0, 0, 0]);
    expect(gradientPaletteColor(stops, 0.25)).toEqual([0.5, 0, 0]);
    expect(gradientPaletteColor(stops, 1)).toEqual([1, 1, 1]);
  });
});

describe('vertex paint strokes', () => {
  test('draw paints inside radius, mask protects', () => {
    const brush = { ...defaultPaintBrush(), radius: 1.1, strength: 1, color: [1, 0, 0] as Vec3 };
    const painted = applyPaintStroke(gridMesh(), brush, [dabAt([0, 0, 0])]);
    const centre = painted.sculpt?.colors[4] as Vec3;
    expect(centre[0]).toBeCloseTo(1);
    expect(centre[1]).toBeLessThan(0.2);
    // Corner is outside the radius: untouched white.
    expect(painted.sculpt?.colors[0]).toEqual([1, 1, 1]);

    const masked = gridMesh();
    masked.sculpt = {
      mask: masked.vertices.map(() => 1),
      faceSets: masked.faces.map(() => 0),
      colors: masked.vertices.map(() => [1, 1, 1] as Vec3),
    };
    const protectedMesh = applyPaintStroke(masked, brush, [dabAt([0, 0, 0])]);
    expect(protectedMesh.sculpt?.colors[4]).toEqual([1, 1, 1]);
  });

  test('fill ignores falloff, gradient maps bounds', () => {
    const filled = applyPaintStroke(
      gridMesh(),
      { ...defaultPaintBrush(), tool: 'fill', radius: 1.5, strength: 1, color: [0, 0, 1] },
      [dabAt([0, 0, 0])],
    );
    // Edge vertex at distance 1 gets full fill despite falloff.
    expect(filled.sculpt?.colors[1]).toEqual([0, 0, 1]);

    const gradient = applyPaintStroke(
      gridMesh(),
      {
        ...defaultPaintBrush(),
        tool: 'gradient',
        radius: 10,
        strength: 1,
        falloff: 'constant',
        color: [0, 0, 0],
        color2: [1, 1, 1],
        gradientAxis: 0,
      },
      [dabAt([0, 0, 0])],
    );
    expect(colorAt(gradient, 0)[0]).toBeCloseTo(0);
    expect(colorAt(gradient, 4)[0]).toBeCloseTo(0.5);
    expect(colorAt(gradient, 8)[0]).toBeCloseTo(1);
  });

  test('blur mixes toward neighbours, smear drags colour', () => {
    const mesh = gridMesh();
    mesh.sculpt = {
      mask: mesh.vertices.map(() => 0),
      faceSets: mesh.faces.map(() => 0),
      colors: mesh.vertices.map((_, i) => (i === 4 ? [1, 0, 0] : [1, 1, 1]) as Vec3),
    };
    const blurred = applyPaintStroke(
      mesh,
      { ...defaultPaintBrush(), tool: 'blur', radius: 0.6, strength: 1, falloff: 'constant' },
      [dabAt([0, 0, 0])],
    );
    const centre = blurred.sculpt?.colors[4] as Vec3;
    expect(centre[1]).toBeGreaterThan(0.4);

    const smeared = applyPaintStroke(
      mesh,
      { ...defaultPaintBrush(), tool: 'smear', radius: 0.6, strength: 1, falloff: 'constant' },
      [dabAt([1, 0, 0], [1, 0, 0])],
    );
    // Vertex at x=1 samples colour from x=0 (the red centre).
    expect(colorAt(smeared, 5)[1]).toBeLessThan(0.1);
  });

  test('symmetry mirrors paint', () => {
    const painted = applyPaintStroke(
      gridMesh(),
      {
        ...defaultPaintBrush(),
        radius: 0.6,
        strength: 1,
        falloff: 'constant',
        color: [1, 0, 0],
        symmetry: [true, false, false],
      },
      [dabAt([1, 0, 0])],
    );
    expect(colorAt(painted, 5)[1]).toBeLessThan(0.1);
    expect(colorAt(painted, 3)[1]).toBeLessThan(0.1);
  });
});

describe('weight paint + groups', () => {
  test('weight stroke creates group, auto-normalize sums to 1', () => {
    let mesh = applyPaintOperator(gridMesh(), 'assignWeight', { group: 'B', weight: 0.5 });
    mesh = applyPaintStroke(
      mesh,
      {
        ...defaultPaintBrush(),
        mode: 'weight',
        group: 'A',
        weight: 1,
        radius: 10,
        strength: 1,
        falloff: 'constant',
        autoNormalize: true,
      },
      [dabAt([0, 0, 0])],
    );
    const a = mesh.paint?.vertexGroups.find((g) => g.name === 'A');
    const b = mesh.paint?.vertexGroups.find((g) => g.name === 'B');
    expect(a?.weights[4]).toBeCloseTo(2 / 3);
    expect(b?.weights[4]).toBeCloseTo(1 / 3);
    expect(mesh.paint?.activeGroup).toBe('A');
  });

  test('locked group refuses paint and normalize', () => {
    let mesh = applyPaintOperator(gridMesh(), 'assignWeight', { group: 'A', weight: 0.25 });
    mesh = applyVertexGroupOperator(mesh, 'lock', { name: 'A' });
    const painted = applyPaintStroke(
      mesh,
      { ...defaultPaintBrush(), mode: 'weight', group: 'A', weight: 1, radius: 10, strength: 1 },
      [dabAt([0, 0, 0])],
    );
    expect(painted.paint?.vertexGroups[0]?.weights[4]).toBe(0.25);
  });

  test('group lifecycle with unique naming', () => {
    let mesh = applyVertexGroupOperator(gridMesh(), 'add', { name: 'Arm' });
    mesh = applyVertexGroupOperator(mesh, 'add', { name: 'Arm' });
    expect(mesh.paint?.vertexGroups.map((g) => g.name)).toEqual(['Arm', 'Arm.001']);
    mesh = applyVertexGroupOperator(mesh, 'duplicate', { name: 'Arm' });
    expect(mesh.paint?.vertexGroups.at(-1)?.name).toBe('Arm copy');
    mesh = applyVertexGroupOperator(mesh, 'rename', { name: 'Arm copy', newName: 'Leg' });
    expect(mesh.paint?.activeGroup).toBe('Leg');
    mesh = applyVertexGroupOperator(mesh, 'remove', { name: 'Leg' });
    expect(mesh.paint?.vertexGroups.map((g) => g.name)).toEqual(['Arm', 'Arm.001']);
  });

  test('weight operators: invert, clean, limit, mirror .L to .R', () => {
    let mesh = applyPaintOperator(gridMesh(), 'assignWeight', { group: 'Arm.L', weight: 0 });
    mesh = applyPaintStroke(
      mesh,
      {
        ...defaultPaintBrush(),
        mode: 'weight',
        group: 'Arm.L',
        weight: 1,
        radius: 0.6,
        strength: 1,
        falloff: 'constant',
      },
      [dabAt([-1, 0, 0])],
    );
    const mirrored = applyPaintOperator(mesh, 'mirrorWeights', { group: 'Arm.L' });
    const right = mirrored.paint?.vertexGroups.find((g) => g.name === 'Arm.R');
    expect(right?.weights[5]).toBe(1);
    expect(right?.weights[3]).toBe(0);

    const inverted = applyPaintOperator(mesh, 'invertWeights', { group: 'Arm.L' });
    expect(inverted.paint?.vertexGroups[0]?.weights[3]).toBe(0);
    expect(inverted.paint?.vertexGroups[0]?.weights[4]).toBe(1);

    let limited = applyPaintOperator(gridMesh(), 'assignWeight', { group: 'A', weight: 0.9 });
    limited = applyPaintOperator(limited, 'assignWeight', { group: 'B', weight: 0.005 });
    limited = applyPaintOperator(limited, 'cleanWeights', { threshold: 0.01 });
    expect(limited.paint?.vertexGroups.find((g) => g.name === 'B')?.weights[0]).toBe(0);
    limited = applyPaintOperator(limited, 'assignWeight', { group: 'B', weight: 0.5 });
    limited = applyPaintOperator(limited, 'limitTotalWeights', { limit: 1 });
    expect(limited.paint?.vertexGroups.find((g) => g.name === 'B')?.weights[0]).toBe(0);
    expect(limited.paint?.vertexGroups.find((g) => g.name === 'A')?.weights[0]).toBe(0.9);
  });
});

describe('paint operators + sample + statistics', () => {
  test('dirty vertex colours darken cavity, material fill, invert, clear', () => {
    // 7x7 grid, centre vertex sunk below neighbours = cavity.
    const vertices: Vec3[] = [];
    for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) vertices.push([x, 0, z]);
    const faces: number[][] = [];
    for (let z = 0; z < 6; z++)
      for (let x = 0; x < 6; x++) {
        const a = z * 7 + x;
        faces.push([a, a + 7, a + 8, a + 1]);
      }
    (vertices[24] as Vec3)[1] = -0.4;
    const dirty = applyPaintOperator({ vertices, faces }, 'dirtyVertexColors', {
      iterations: 1,
    });
    expect(colorAt(dirty, 24)[0]).toBeLessThan(0.85);
    expect(colorAt(dirty, 0)[0]).toBeGreaterThan(0.95);

    const filled = applyPaintOperator(gridMesh(), 'vertexColorFromMaterial', {
      color: [0.2, 0.4, 0.6],
    });
    expect(filled.sculpt?.colors[0]).toEqual([0.2, 0.4, 0.6]);
    const inverted = applyPaintOperator(filled, 'invertVertexColors');
    expect(colorAt(inverted, 0)[0]).toBeCloseTo(0.8);
    const cleared = applyPaintOperator(inverted, 'clearVertexColors');
    expect(cleared.sculpt?.colors[0]).toEqual([1, 1, 1]);
  });

  test('sample + statistics', () => {
    let mesh = applyPaintOperator(gridMesh(), 'assignWeight', { group: 'A', weight: 0.7 });
    mesh = applyPaintOperator(mesh, 'vertexColorFromMaterial', { color: [1, 0, 0] });
    const sample = samplePaint(mesh, [0.1, 0, -0.1]);
    expect(sample.vertex).toBe(4);
    expect(sample.color).toEqual([1, 0, 0]);
    expect(sample.weights).toEqual([{ group: 'A', weight: 0.7 }]);
    const stats = paintStatistics(mesh);
    expect(stats.paintedVertices).toBe(9);
    expect(stats.groups[0]?.maxWeight).toBe(0.7);
    expect(stats.activeGroup).toBe('A');
  });

  test('paint data survives sculpt strokes', () => {
    let mesh = applyPaintOperator(primitiveMesh('cube'), 'assignWeight', {
      group: 'A',
      weight: 0.5,
    });
    mesh = applySculptStroke(mesh, defaultSculptBrush(), [dabAt([0, 1, 0])]);
    expect(mesh.paint?.vertexGroups[0]?.weights).toHaveLength(mesh.vertices.length);
    expect(mesh.paint?.vertexGroups[0]?.weights[0]).toBe(0.5);
  });
});
