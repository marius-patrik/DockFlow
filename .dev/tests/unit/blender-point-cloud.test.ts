import { describe, expect, test } from 'bun:test';
import { applyPointCloudOperator } from '../../../packages/client/src/lib/blender/apply-point-cloud-operator';
import { defaultPointCloud } from '../../../packages/client/src/lib/blender/default-point-cloud';
import { evaluatePointCloudMesh } from '../../../packages/client/src/lib/blender/evaluate-point-cloud-mesh';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import { normalizePointCloud } from '../../../packages/client/src/lib/blender/normalize-point-cloud';
import { pointCloudStatistics } from '../../../packages/client/src/lib/blender/point-cloud-statistics';

describe('point cloud objects', () => {
  test('sphere preset is a unit Fibonacci shell with attributes', () => {
    const cloud = defaultPointCloud('sphere');
    expect(cloud.points.length).toBe(500);
    for (const point of cloud.points) {
      expect(Math.hypot(...point.co)).toBeCloseTo(1, 9);
    }
    expect(cloud.attributes.map((attribute) => attribute.name)).toEqual(['age', 'velocity']);
    expect(cloud.attributes[0]?.values.length).toBe(500);
    const stats = pointCloudStatistics(cloud);
    expect(stats.centroid?.[0]).toBeCloseTo(0, 2);
    expect(stats.bounds?.max[1]).toBeCloseTo(1, 9);
  });

  test('grid and helix presets are exact', () => {
    const grid = defaultPointCloud('grid');
    expect(grid.points.length).toBe(512);
    for (const axis of pointCloudStatistics(grid).centroid ?? []) expect(axis).toBeCloseTo(0, 12);
    const helix = defaultPointCloud('helix');
    expect(helix.points.length).toBe(400);
    for (const point of helix.points) {
      expect(Math.hypot(point.co[0], point.co[2])).toBeCloseTo(0.5, 9);
    }
  });

  test('box preset is seeded and reproducible', () => {
    expect(defaultPointCloud('box')).toEqual(defaultPointCloud('box'));
    const scattered = applyPointCloudOperator(defaultPointCloud('grid'), {
      type: 'scatter',
      preset: 'sphere',
      count: 100,
      seed: 3,
    });
    expect(scattered.points.length).toBe(612);
    for (const point of scattered.points.slice(512)) {
      expect(Math.hypot(...point.co)).toBeCloseTo(1, 9);
    }
    // Attribute columns stay aligned through scatter.
    expect(scattered.attributes[0]?.values.length).toBe(612);
  });

  test('convert to mesh: octahedron per point, analytic volume', () => {
    const cloud = applyPointCloudOperator(defaultPointCloud('grid'), { type: 'clear' });
    const single = applyPointCloudOperator(cloud, {
      type: 'addPoint',
      co: [0, 0, 0],
      radius: 0.5,
      color: '#ff0000',
    });
    const mesh = evaluatePointCloudMesh(single);
    expect(mesh?.vertices.length).toBe(6);
    expect(mesh?.faces.length).toBe(8);
    const stats = meshStatistics(mesh as NonNullable<typeof mesh>);
    // Octahedron volume = 4/3 r^3.
    expect(stats.volume).toBeCloseTo((4 / 3) * 0.125, 9);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(evaluatePointCloudMesh(cloud)).toBeNull();
  });

  test('operators keep attributes aligned', () => {
    let cloud = defaultPointCloud('grid');
    cloud = applyPointCloudOperator(cloud, {
      type: 'setAttributeValue',
      name: 'age',
      index: 0,
      value: 42,
    });
    cloud = applyPointCloudOperator(cloud, {
      type: 'duplicatePoint',
      index: 0,
      offset: [1, 0, 0],
    });
    expect(cloud.points.length).toBe(513);
    expect(cloud.attributes[0]?.values[512]).toBe(42);
    cloud = applyPointCloudOperator(cloud, { type: 'deletePoint', index: 0 });
    expect(cloud.points.length).toBe(512);
    expect(cloud.attributes[0]?.values.length).toBe(512);
    cloud = applyPointCloudOperator(cloud, { type: 'translate', offset: [1, 2, 3] });
    expect(pointCloudStatistics(cloud).centroid?.[1]).toBeCloseTo(2, 6);
    cloud = applyPointCloudOperator(cloud, { type: 'scale', factor: 2 });
    expect(pointCloudStatistics(cloud).radius.mean).toBeCloseTo(0.06, 9);
  });

  test('attribute lifecycle with typed defaults', () => {
    let cloud = defaultPointCloud('helix');
    cloud = applyPointCloudOperator(cloud, {
      type: 'addAttribute',
      name: 'mask',
      attributeType: 'bool',
    });
    expect(cloud.attributes.at(-1)?.values.every((value) => value === false)).toBe(true);
    cloud = applyPointCloudOperator(cloud, { type: 'fillAttribute', name: 'mask', value: true });
    expect(cloud.attributes.at(-1)?.values.every((value) => value === true)).toBe(true);
    cloud = applyPointCloudOperator(cloud, {
      type: 'renameAttribute',
      name: 'mask',
      newName: 'selected',
    });
    expect(cloud.attributes.map((attribute) => attribute.name)).toContain('selected');
    const keptNames = cloud.attributes.map((a) => a.name).filter((n) => n !== 'selected');
    cloud = applyPointCloudOperator(cloud, { type: 'deleteAttribute', name: 'selected' });
    expect(cloud.attributes.map((attribute) => attribute.name)).toEqual(keptNames);
  });

  test('normalize pads attributes and repairs values', () => {
    const cloud = normalizePointCloud({
      points: [{ co: [0, 0, 0], radius: -1, color: 'red' }],
      attributes: [{ name: 'age', type: 'float', values: [] }],
      displaySize: 99,
      showRadius: false,
    });
    expect(cloud.points[0]?.radius).toBe(0.001);
    expect(cloud.points[0]?.color).toBe('#ffffff');
    expect(cloud.attributes[0]?.values).toEqual([0]);
    expect(cloud.displaySize).toBe(10);
  });
});
