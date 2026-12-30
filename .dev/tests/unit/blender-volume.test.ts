import { describe, expect, test } from 'bun:test';
import { applyVolumeOperator } from '../../../packages/client/src/lib/blender/apply-volume-operator';
import { defaultVolume } from '../../../packages/client/src/lib/blender/default-volume';
import { evaluateVolumeMesh } from '../../../packages/client/src/lib/blender/evaluate-volume-mesh';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import { normalizeVolume } from '../../../packages/client/src/lib/blender/normalize-volume';
import { volumeSlice } from '../../../packages/client/src/lib/blender/volume-slice';
import { volumeStatistics } from '../../../packages/client/src/lib/blender/volume-statistics';

describe('volume objects', () => {
  test('fog preset thresholds to the exact domain box', () => {
    const volume = defaultVolume('fog');
    const mesh = evaluateVolumeMesh(volume);
    expect(mesh).not.toBeNull();
    const stats = meshStatistics(mesh as NonNullable<typeof mesh>);
    // 2x2x2 domain, uniform density 0.5 above the 0.25 threshold.
    expect(stats.volume).toBeCloseTo(8, 6);
    expect(stats.area).toBeCloseTo(24, 6);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(mesh?.faces.length).toBe(6 * 24 * 24);
  });

  test('smoke preset is a centred gaussian with temperature grid', () => {
    const volume = defaultVolume('smoke');
    expect(volume.grids.map((grid) => grid.name)).toEqual(['density', 'temperature']);
    const stats = volumeStatistics(volume);
    expect(stats.maxDensity).toBeGreaterThan(0.9);
    expect(stats.maxDensity).toBeLessThanOrEqual(1);
    expect(stats.centroid?.[0]).toBeCloseTo(0, 6);
    expect(stats.centroid?.[1]).toBeCloseTo(0, 6);
    expect(stats.centroid?.[2]).toBeCloseTo(0, 6);
    expect(stats.activeVoxels).toBeGreaterThan(0);
    expect(stats.activeVoxels).toBeLessThan(stats.cellCount);
    const mesh = evaluateVolumeMesh(volume);
    expect(meshStatistics(mesh as NonNullable<typeof mesh>).nonManifoldEdges).toBe(0);
  });

  test('empty preset has no active voxels and no mesh', () => {
    const volume = defaultVolume('empty');
    expect(volumeStatistics(volume).activeVoxels).toBe(0);
    expect(evaluateVolumeMesh(volume)).toBeNull();
  });

  test('clipping removes density outside the clip range', () => {
    const clipped = normalizeVolume({ ...defaultVolume('fog'), clipMin: 0.6 });
    expect(volumeStatistics(clipped).activeVoxels).toBe(0);
    const kept = normalizeVolume({ ...defaultVolume('fog'), clipMin: 0.4, clipMax: 0.6 });
    expect(volumeStatistics(kept).activeVoxels).toBe(24 * 24 * 24);
  });

  test('slice extraction reads the centre plane', () => {
    const slice = volumeSlice(defaultVolume('smoke'), 2, 0.5);
    expect(slice.width).toBe(24);
    expect(slice.height).toBe(24);
    expect(slice.max).toBeGreaterThan(0.9);
    const corner = slice.values[0] as number;
    expect(corner).toBeLessThan(0.01);
  });

  test('operators: paint, blur conserves mass, scale, invert, grids', () => {
    const painted = applyVolumeOperator(defaultVolume('empty'), {
      type: 'paintSphere',
      grid: 'density',
      centre: [0, 0, 0],
      radius: 0.5,
      value: 1,
      mode: 'add',
    });
    expect(volumeStatistics(painted).maxDensity).toBeGreaterThan(0.9);

    const before = volumeStatistics(defaultVolume('smoke')).totalDensity;
    const blurred = applyVolumeOperator(defaultVolume('smoke'), {
      type: 'blurGrid',
      grid: 'density',
      iterations: 2,
    });
    // Blur spreads density; boundary loss is small for a centred gaussian.
    expect(volumeStatistics(blurred).totalDensity).toBeGreaterThan(before * 0.9);
    expect(volumeStatistics(blurred).maxDensity).toBeLessThan(
      volumeStatistics(defaultVolume('smoke')).maxDensity,
    );

    const scaled = applyVolumeOperator(defaultVolume('fog'), {
      type: 'scaleGrid',
      grid: 'density',
      factor: 2,
    });
    expect(volumeStatistics(scaled).maxDensity).toBeCloseTo(1, 9);

    const inverted = applyVolumeOperator(defaultVolume('smoke'), {
      type: 'invertGrid',
      grid: 'density',
    });
    expect(volumeStatistics(inverted).activeVoxels).toBeGreaterThan(
      volumeStatistics(defaultVolume('smoke')).activeVoxels,
    );

    const withGrid = applyVolumeOperator(defaultVolume('fog'), {
      type: 'addGrid',
      name: 'velocity',
      gridType: 'vector',
      background: 0,
    });
    expect(withGrid.grids.map((grid) => grid.name)).toContain('velocity');
    const withoutDensity = applyVolumeOperator(withGrid, { type: 'deleteGrid', grid: 'density' });
    expect(withoutDensity.grids.map((grid) => grid.name)).toContain('density');
    const renamed = applyVolumeOperator(withGrid, {
      type: 'renameGrid',
      grid: 'velocity',
      name: 'vel',
    });
    expect(renamed.grids.map((grid) => grid.name)).toContain('vel');
  });

  test('setResolution resamples and preserves the field shape', () => {
    const coarse = applyVolumeOperator(defaultVolume('smoke'), {
      type: 'setResolution',
      resolution: [12, 12, 12],
    });
    expect(coarse.resolution).toEqual([12, 12, 12]);
    expect(coarse.grids[0]?.values.length).toBe(12 * 12 * 12);
    expect(volumeStatistics(coarse).maxDensity).toBeGreaterThan(0.8);
    const fine = applyVolumeOperator(coarse, {
      type: 'setResolution',
      resolution: [48, 48, 48],
    });
    expect(volumeStatistics(fine).centroid?.[0]).toBeCloseTo(0, 3);
  });

  test('normalize repairs caps, names and missing density', () => {
    const broken = normalizeVolume({
      ...defaultVolume('empty'),
      resolution: [64, 64, 64],
      grids: [
        { name: 'flame', type: 'float', background: 0, values: [1, 2] },
        { name: 'flame', type: 'float', background: 0, values: [] },
      ],
    });
    expect(broken.resolution[0] * broken.resolution[1] * broken.resolution[2]).toBeLessThanOrEqual(
      262_144,
    );
    expect(broken.grids[0]?.name).toBe('density');
    expect(new Set(broken.grids.map((grid) => grid.name)).size).toBe(broken.grids.length);
  });
});
