import type { PointCloudStatistics } from './evaluate-point-cloud';
import { normalizePointCloud } from './normalize-point-cloud';
import type { BlenderPointCloud, Vec3 } from './scene-types';

export function pointCloudStatistics(input: BlenderPointCloud): PointCloudStatistics {
  const cloud = normalizePointCloud(input);
  if (cloud.points.length === 0) {
    return {
      pointCount: 0,
      attributes: cloud.attributes.map(({ name, type }) => ({ name, type })),
      bounds: null,
      centroid: null,
      radius: { min: 0, max: 0, mean: 0 },
    };
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  const centroid: Vec3 = [0, 0, 0];
  let radiusMin = Infinity;
  let radiusMax = -Infinity;
  let radiusSum = 0;
  for (const point of cloud.points) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, point.co[axis] as number);
      max[axis] = Math.max(max[axis] as number, point.co[axis] as number);
      centroid[axis] = (centroid[axis] as number) + (point.co[axis] as number);
    }
    radiusMin = Math.min(radiusMin, point.radius);
    radiusMax = Math.max(radiusMax, point.radius);
    radiusSum += point.radius;
  }
  return {
    pointCount: cloud.points.length,
    attributes: cloud.attributes.map(({ name, type }) => ({ name, type })),
    bounds: { min, max },
    centroid: centroid.map((axis) => axis / cloud.points.length) as Vec3,
    radius: { min: radiusMin, max: radiusMax, mean: radiusSum / cloud.points.length },
  };
}
