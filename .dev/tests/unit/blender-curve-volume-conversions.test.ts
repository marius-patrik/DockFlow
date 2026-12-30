import { describe, expect, test } from 'bun:test';
import {
  curveToMesh,
  type EvaluatedCurve,
  type EvaluatedGrid,
  fillCurve,
  meshToVolume,
  setCurveNormal,
  volumeToMesh,
} from '@dockflow/plugin-3d/functions/curve-volume-conversions';
<<<<<<< HEAD
import { meshStatistics } from '@dockflow/plugin-3d/functions/mesh-operators';
import type { BlenderMesh, Vec3 } from '@dockflow/plugin-3d/functions/scene-types';
=======
import { meshStatistics } from '@dockflow/plugin-3d/functions/mesh-statistics';
import type { BlenderMesh } from '@dockflow/plugin-3d/functions/scene-types/object-types';
import type { Vec3 } from '../../../packages/client/src/lib/cad/surface';
>>>>>>> origin/agent/fix-final-devtools

const curve = (
  points: Vec3[],
  cyclic = false,
  radius?: number[],
  tilt?: number[],
): EvaluatedCurve => ({
  points,
  cyclic,
  radius: radius ?? points.map(() => 1),
  tilt: tilt ?? points.map(() => 0),
});

const square = curve(
  [
    [-1, -1, 0],
    [1, -1, 0],
    [1, 1, 0],
    [-1, 1, 0],
  ],
  true,
);

/** Closed cube mesh, side 2, centred on the origin. */
const cubeMesh = (): BlenderMesh => ({
  vertices: [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ],
  faces: [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [1, 2, 6, 5],
    [3, 0, 4, 7],
  ],
});

describe('fill curve', () => {
  test('square fills with two triangles of exact total area, or one n-gon', () => {
    const triangles = fillCurve(square);
    expect(triangles.ok).toBe(true);
    if (!triangles.ok) throw new Error('fill refused');
    expect(triangles.value.vertices).toHaveLength(4);
    expect(triangles.value.faces).toHaveLength(2);
    expect(meshStatistics(triangles.value).area).toBeCloseTo(4, 12);

    const ngon = fillCurve(square, 'ngons');
    expect(ngon.ok).toBe(true);
    if (!ngon.ok) throw new Error('fill refused');
    expect(ngon.value.faces).toEqual([[0, 1, 2, 3]]);
  });

  test('concave L outline fills exactly', () => {
    const ell = curve(
      [
        [0, 0, 0],
        [2, 0, 0],
        [2, 1, 0],
        [1, 1, 0],
        [1, 2, 0],
        [0, 2, 0],
      ],
      true,
    );
    const filled = fillCurve(ell);
    expect(filled.ok).toBe(true);
    if (!filled.ok) throw new Error('fill refused');
    expect(filled.value.faces).toHaveLength(4);
    expect(meshStatistics(filled.value).area).toBeCloseTo(3, 12);
  });

  test('regular polygons fill to their analytic area', () => {
    for (let sides = 3; sides <= 12; sides++) {
      const points: Vec3[] = Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * Math.PI * 2;
        return [Math.cos(angle), Math.sin(angle), 0] as Vec3;
      });
      const filled = fillCurve(curve(points, true));
      expect(filled.ok).toBe(true);
      if (!filled.ok) throw new Error('fill refused');
      expect(filled.value.faces).toHaveLength(sides - 2);
      expect(meshStatistics(filled.value).area).toBeCloseTo(
        (sides / 2) * Math.sin((2 * Math.PI) / sides),
        9,
      );
    }
  });

  test('open and self-intersecting outlines refuse by name', () => {
    const open = fillCurve(curve(square.points, false));
    expect(open.ok).toBe(false);
    if (open.ok) throw new Error('open fill accepted');
    expect(open.issues[0]?.code).toBe('curve-not-cyclic');

    const bowtie = fillCurve(
      curve(
        [
          [0, 0, 0],
          [2, 2, 0],
          [2, 0, 0],
          [0, 2, 0],
        ],
        true,
      ),
    );
    expect(bowtie.ok).toBe(false);
    if (bowtie.ok) throw new Error('bowtie fill accepted');
    expect(bowtie.issues[0]?.code).toBe('fill-failed');
  });
});

describe('set curve normal', () => {
  test('z-up normals on an X-axis spline point along +Y', () => {
    const normals = setCurveNormal(
      curve([
        [0, 0, 0],
        [1, 0, 0],
        [2, 0, 0],
      ]),
      'zUp',
    );
    expect(normals.ok).toBe(true);
    if (!normals.ok) throw new Error('normals refused');
    for (const normal of normals.value) {
      expect(normal[0]).toBeCloseTo(0, 12);
      expect(normal[1]).toBeCloseTo(1, 12);
      expect(normal[2]).toBeCloseTo(0, 12);
    }
  });

  test('minimum-twist normals stay unit and perpendicular, tilt rotates them', () => {
    const bent = curve([
      [0, 0, 0],
      [1, 0, 0],
      [2, 1, 0],
      [2, 2, 1],
    ]);
    const normals = setCurveNormal(bent);
    expect(normals.ok).toBe(true);
    if (!normals.ok) throw new Error('normals refused');
    expect(normals.value).toHaveLength(4);
    for (const normal of normals.value)
      expect(Math.hypot(normal[0], normal[1], normal[2])).toBeCloseTo(1, 12);

    const tilted = setCurveNormal(
      curve(
        [
          [0, 0, 0],
          [2, 0, 0],
        ],
        false,
        [1, 1],
        [Math.PI / 2, Math.PI / 2],
      ),
      'zUp',
    );
    expect(tilted.ok).toBe(true);
    if (!tilted.ok) throw new Error('tilted normals refused');
    // +Y normal rotated a quarter turn about the +X tangent lands on +Z.
    expect(tilted.value[0]?.[1]).toBeCloseTo(0, 12);
    expect(tilted.value[0]?.[2]).toBeCloseTo(1, 12);
  });
});

describe('curve to mesh', () => {
  const profile = curve(
    [
      [-0.5, -0.5, 0],
      [0.5, -0.5, 0],
      [0.5, 0.5, 0],
      [-0.5, 0.5, 0],
    ],
    true,
  );
  const spine = curve([
    [0, 0, 0],
    [2, 0, 0],
  ]);

  test('without a profile the curve becomes its vertices', () => {
    const mesh = curveToMesh(spine);
    expect(mesh.ok).toBe(true);
    if (!mesh.ok) throw new Error('conversion refused');
    expect(mesh.value.vertices).toEqual(spine.points);
    expect(mesh.value.faces).toEqual([]);
  });

  test('cyclic profile sweeps a capped prism of exact volume', () => {
    const mesh = curveToMesh(spine, { profile });
    expect(mesh.ok).toBe(true);
    if (!mesh.ok) throw new Error('conversion refused');
    expect(mesh.value.vertices).toHaveLength(8);
    // 4 side quads + 2 cap triangles at each end.
    expect(mesh.value.faces).toHaveLength(8);
    const stats = meshStatistics(mesh.value);
    expect(stats.volume).toBeCloseTo(2, 12);
    expect(stats.nonManifoldEdges).toBe(0);

    const uncapped = curveToMesh(spine, { profile, fillCaps: false });
    expect(uncapped.ok).toBe(true);
    if (!uncapped.ok) throw new Error('conversion refused');
    expect(uncapped.value.faces).toHaveLength(4);
  });

  test('point radius scales the profile, open profile sweeps a ribbon', () => {
    const fat = curveToMesh(
      curve(
        [
          [0, 0, 0],
          [2, 0, 0],
        ],
        false,
        [2, 2],
      ),
      { profile },
    );
    expect(fat.ok).toBe(true);
    if (!fat.ok) throw new Error('conversion refused');
    expect(meshStatistics(fat.value).volume).toBeCloseTo(8, 12);

    const ribbon = curveToMesh(spine, {
      profile: curve([
        [-0.5, 0, 0],
        [0.5, 0, 0],
      ]),
    });
    expect(ribbon.ok).toBe(true);
    if (!ribbon.ok) throw new Error('conversion refused');
    expect(ribbon.value.vertices).toHaveLength(4);
    expect(ribbon.value.faces).toHaveLength(1);
    expect(meshStatistics(ribbon.value).area).toBeCloseTo(2, 12);
  });
});

describe('mesh to volume', () => {
  test('cube voxelises to the exact interior cell count and volume', () => {
    const grid = meshToVolume(cubeMesh(), { voxelSize: 0.5 });
    expect(grid.ok).toBe(true);
    if (!grid.ok) throw new Error('voxelise refused');
    expect(grid.value.resolution).toEqual([6, 6, 6]);
    expect(grid.value.min).toEqual([-1.5, -1.5, -1.5]);
    const sum = grid.value.values.reduce((total, v) => total + v, 0);
    expect(sum).toBe(64);
    expect(sum * 0.5 ** 3).toBe(8);
    expect(Math.max(...grid.value.values)).toBe(1);
  });

  test('density scales and the band falls off outside the surface', () => {
    const grid = meshToVolume(cubeMesh(), {
      voxelSize: 0.5,
      density: 2,
      interiorBandWidth: 0.5,
    });
    expect(grid.ok).toBe(true);
    if (!grid.ok) throw new Error('voxelise refused');
    expect(Math.max(...grid.value.values)).toBe(2);
    const partial = grid.value.values.filter((v) => v > 0 && v < 2);
    expect(partial.length).toBeGreaterThan(0);
    const sum = grid.value.values.reduce((total, v) => total + v, 0);
    expect(sum).toBeGreaterThan(128);
  });

  test('open meshes and bad voxel sizes refuse by name', () => {
    const open = meshToVolume(
      {
        vertices: cubeMesh().vertices.slice(0, 4),
        faces: [[0, 1, 2, 3]],
      },
      { voxelSize: 0.5 },
    );
    expect(open.ok).toBe(false);
    if (open.ok) throw new Error('open mesh voxelised');
    expect(open.issues[0]?.code).toBe('mesh-not-closed');

    const badVoxel = meshToVolume(cubeMesh(), { voxelSize: 0 });
    expect(badVoxel.ok).toBe(false);
    if (badVoxel.ok) throw new Error('zero voxel accepted');
    expect(badVoxel.issues[0]?.code).toBe('voxel-size-invalid');
  });
});

describe('volume to mesh', () => {
  const grid = (resolution: [number, number, number], values: number[]): EvaluatedGrid => ({
    name: 'density',
    resolution,
    min: [0, 0, 0],
    voxelSize: 1,
    background: 0,
    values,
  });

  test('single cell polygonises to a welded cube of exact volume', () => {
    const mesh = volumeToMesh({ ...grid([1, 1, 1], [1]), voxelSize: 2 });
    expect(mesh.ok).toBe(true);
    if (!mesh.ok) throw new Error('polygonise refused');
    expect(mesh.value.vertices).toHaveLength(8);
    expect(mesh.value.faces).toHaveLength(6);
    const stats = meshStatistics(mesh.value);
    expect(stats.volume).toBeCloseTo(8, 12);
    expect(stats.nonManifoldEdges).toBe(0);
  });

  test('solid block exposes only its outer faces; empty selection is empty', () => {
    const block = volumeToMesh(grid([2, 2, 2], [1, 1, 1, 1, 1, 1, 1, 1]));
    expect(block.ok).toBe(true);
    if (!block.ok) throw new Error('polygonise refused');
    expect(block.value.faces).toHaveLength(24);
    expect(meshStatistics(block.value).volume).toBeCloseTo(8, 12);

    const empty = volumeToMesh(grid([2, 2, 2], [0, 0, 0, 0, 0, 0, 0, 0]));
    expect(empty.ok).toBe(true);
    if (!empty.ok) throw new Error('polygonise refused');
    expect(empty.value).toEqual({ vertices: [], faces: [] });
  });

  test('mesh to volume to mesh round-trips the cube volume', () => {
    const voxelised = meshToVolume(cubeMesh(), { voxelSize: 0.5 });
    expect(voxelised.ok).toBe(true);
    if (!voxelised.ok) throw new Error('voxelise refused');
    const mesh = volumeToMesh(voxelised.value);
    expect(mesh.ok).toBe(true);
    if (!mesh.ok) throw new Error('polygonise refused');
    expect(mesh.value.faces).toHaveLength(96);
    const stats = meshStatistics(mesh.value);
    expect(stats.volume).toBeCloseTo(8, 12);
    expect(stats.nonManifoldEdges).toBe(0);
  });

  test('malformed grids refuse by name', () => {
    const malformed = volumeToMesh(grid([2, 2, 2], [1, 1, 1]));
    expect(malformed.ok).toBe(false);
    if (malformed.ok) throw new Error('malformed grid polygonised');
    expect(malformed.issues[0]?.code).toBe('grid-invalid');
  });
});
