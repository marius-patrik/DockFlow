import { defaultPointCloud } from './default-point-cloud';
import {
  MAX_POINT_ATTRIBUTES,
  PALETTE,
  type PointCloudOperator,
  type PointCloudPreset,
} from './evaluate-point-cloud';
import { clamp } from './evaluate-point-cloud-clamp';
import { defaultAttributeValue } from './evaluate-point-cloud-default-attribute-value';
import { hex } from './evaluate-point-cloud-hex';
import { normalizeAttributeValue } from './evaluate-point-cloud-normalize-attribute-value';
import { seededRandom } from './evaluate-point-cloud-seeded-random';
import { normalizePointCloud } from './normalize-point-cloud';
import type { BlenderCloudPoint, BlenderPointCloud, Vec3 } from './scene-types';

function scatterPoints(preset: PointCloudPreset, count: number, seed: number): BlenderCloudPoint[] {
  const random = seededRandom(seed);
  const points: BlenderCloudPoint[] = [];
  for (let i = 0; i < count; i++) {
    let co: Vec3;
    if (preset === 'sphere') {
      // Uniform direction (Marsaglia), radius 1 shell.
      const u = random() * 2 - 1;
      const theta = random() * Math.PI * 2;
      const ring = Math.sqrt(Math.max(0, 1 - u * u));
      co = [Math.cos(theta) * ring, u, Math.sin(theta) * ring];
    } else if (preset === 'helix') {
      const t = random();
      const angle = t * Math.PI * 8;
      co = [Math.cos(angle) * 0.5, t - 0.5, Math.sin(angle) * 0.5];
    } else {
      co = [random() - 0.5, random() - 0.5, random() - 0.5];
    }
    points.push({ co, radius: 0.03, color: PALETTE[i % PALETTE.length] as string });
  }
  return points;
}

/** Apply a point-cloud operator, returning a new normalised cloud.
 * Attribute columns stay aligned with the point list through every
 * point-adding/removing operator. */
export function applyPointCloudOperator(
  input: BlenderPointCloud,
  operator: PointCloudOperator,
): BlenderPointCloud {
  const cloud = normalizePointCloud(structuredClone(input));
  const validIndex = (index: number) =>
    Number.isInteger(index) && index >= 0 && index < cloud.points.length;
  const appendPoints = (points: BlenderCloudPoint[]) => {
    cloud.points.push(...points);
    for (const attribute of cloud.attributes) {
      for (let i = 0; i < points.length; i++) {
        attribute.values.push(defaultAttributeValue(attribute.type));
      }
    }
  };
  switch (operator.type) {
    case 'fillPreset':
      return defaultPointCloud(operator.preset);
    case 'addPoint':
      appendPoints([
        { co: operator.co, radius: operator.radius, color: hex(operator.color, '#ffffff') },
      ]);
      break;
    case 'deletePoint':
      if (validIndex(operator.index)) {
        cloud.points.splice(operator.index, 1);
        for (const attribute of cloud.attributes) attribute.values.splice(operator.index, 1);
      }
      break;
    case 'duplicatePoint':
      if (validIndex(operator.index)) {
        const source = cloud.points[operator.index] as BlenderCloudPoint;
        appendPoints([
          {
            co: source.co.map((axis, i) => axis + (operator.offset[i] as number)) as Vec3,
            radius: source.radius,
            color: source.color,
          },
        ]);
        for (const attribute of cloud.attributes) {
          attribute.values[attribute.values.length - 1] =
            attribute.values[operator.index] ?? defaultAttributeValue(attribute.type);
        }
      }
      break;
    case 'movePoint':
      if (validIndex(operator.index)) {
        (cloud.points[operator.index] as BlenderCloudPoint).co = operator.co;
      }
      break;
    case 'setRadius':
      for (const [i, point] of cloud.points.entries()) {
        if (operator.index === undefined || operator.index === i) point.radius = operator.radius;
      }
      break;
    case 'setColor':
      for (const [i, point] of cloud.points.entries()) {
        if (operator.index === undefined || operator.index === i) {
          point.color = hex(operator.color, point.color);
        }
      }
      break;
    case 'translate':
      for (const point of cloud.points) {
        point.co = point.co.map((axis, i) => axis + (operator.offset[i] as number)) as Vec3;
      }
      break;
    case 'scale': {
      const factor = clamp(operator.factor, -100, 100);
      for (const point of cloud.points) {
        point.co = point.co.map((axis) => axis * factor) as Vec3;
        point.radius *= Math.abs(factor);
      }
      break;
    }
    case 'scatter':
      appendPoints(
        scatterPoints(
          operator.preset,
          Math.round(clamp(operator.count, 1, 50_000)),
          Math.round(operator.seed) || 1,
        ),
      );
      break;
    case 'clear':
      cloud.points = [];
      for (const attribute of cloud.attributes) attribute.values = [];
      break;
    case 'addAttribute':
      if (
        cloud.attributes.length < MAX_POINT_ATTRIBUTES &&
        !cloud.attributes.some((attribute) => attribute.name === operator.name)
      ) {
        cloud.attributes.push({
          name: operator.name.slice(0, 100) || 'attribute',
          type: operator.attributeType,
          values: cloud.points.map(() => defaultAttributeValue(operator.attributeType)),
        });
      }
      break;
    case 'deleteAttribute':
      cloud.attributes = cloud.attributes.filter((attribute) => attribute.name !== operator.name);
      break;
    case 'renameAttribute': {
      const attribute = cloud.attributes.find((candidate) => candidate.name === operator.name);
      if (attribute && !cloud.attributes.some((c) => c.name === operator.newName)) {
        attribute.name = operator.newName.slice(0, 100) || attribute.name;
      }
      break;
    }
    case 'setAttributeValue': {
      const attribute = cloud.attributes.find((candidate) => candidate.name === operator.name);
      if (attribute && validIndex(operator.index)) {
        attribute.values[operator.index] = normalizeAttributeValue(attribute.type, operator.value);
      }
      break;
    }
    case 'fillAttribute': {
      const attribute = cloud.attributes.find((candidate) => candidate.name === operator.name);
      if (attribute) {
        attribute.values = cloud.points.map(() =>
          normalizeAttributeValue(attribute.type, structuredClone(operator.value)),
        );
      }
      break;
    }
  }
  return normalizePointCloud(cloud);
}
