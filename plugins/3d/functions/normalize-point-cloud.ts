import { MAX_CLOUD_POINTS, MAX_POINT_ATTRIBUTES } from './evaluate-point-cloud';
import { clamp } from './evaluate-point-cloud-clamp';
import { hex } from './evaluate-point-cloud-hex';
import { normalizeAttributeValue } from './evaluate-point-cloud-normalize-attribute-value';
import type {
  BlenderPointAttribute,
  BlenderPointCloud,
  PointAttributeType,
  Vec3,
} from './scene-types';

/** Clamp/repair a point cloud: point cap, finite positions, radius
 * range, attribute columns padded/truncated to the point count with
 * unique names. */
export function normalizePointCloud(cloud: BlenderPointCloud): BlenderPointCloud {
  const points = cloud.points.slice(0, MAX_CLOUD_POINTS).map((point) => ({
    ...(point.id ? { id: point.id } : {}),
    co: point.co.map((axis) => clamp(axis, -1e6, 1e6)) as Vec3,
    radius: clamp(point.radius, 0.001, 100),
    color: hex(point.color, '#ffffff'),
  }));
  const seen = new Set<string>();
  const attributes: BlenderPointAttribute[] = [];
  for (const attribute of cloud.attributes.slice(0, MAX_POINT_ATTRIBUTES)) {
    const type: PointAttributeType = ['float', 'int', 'bool', 'vector', 'color'].includes(
      attribute.type,
    )
      ? attribute.type
      : 'float';
    let name = (attribute.name || `attribute.${attributes.length + 1}`).slice(0, 100);
    let suffix = 1;
    while (seen.has(name)) name = `${attribute.name}.${String(suffix++).padStart(3, '0')}`;
    seen.add(name);
    attributes.push({
      ...(attribute.id ? { id: attribute.id } : {}),
      name,
      type,
      values: points.map((_, i) => normalizeAttributeValue(type, attribute.values[i])),
    });
  }
  return {
    points,
    attributes,
    displaySize: clamp(cloud.displaySize, 0.1, 10),
    showRadius: cloud.showRadius === true,
  };
}
