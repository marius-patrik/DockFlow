import type {
  BlenderCloudPoint,
  BlenderMesh,
  BlenderPointAttribute,
  BlenderPointCloud,
  PointAttributeType,
  PointAttributeValue,
  Vec3,
} from './scene-types';

/** Point cloud evaluation (slice 13): points with radius + colour
 * and typed per-point attribute columns (the geometry-nodes
 * attribute model), distribution presets, operators, statistics and
 * convert-to-mesh (octahedron per point). Pure and deterministic —
 * seeded scatter, no Math.random. */

export const MAX_CLOUD_POINTS = 200_000;
export const MAX_POINT_ATTRIBUTES = 32;

export type PointCloudPreset = 'grid' | 'sphere' | 'box' | 'helix';

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

const hex = (value: string, fallback: string) =>
  /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;

function defaultAttributeValue(type: PointAttributeType): PointAttributeValue {
  switch (type) {
    case 'bool':
      return false;
    case 'vector':
      return [0, 0, 0];
    case 'color':
      return '#ffffff';
    default:
      return 0;
  }
}

function normalizeAttributeValue(
  type: PointAttributeType,
  value: PointAttributeValue | undefined,
): PointAttributeValue {
  if (value === undefined) return defaultAttributeValue(type);
  switch (type) {
    case 'float':
      return typeof value === 'number' ? clamp(value, -1e9, 1e9) : 0;
    case 'int':
      return typeof value === 'number' ? Math.round(clamp(value, -1e9, 1e9)) : 0;
    case 'bool':
      return value === true;
    case 'vector':
      return Array.isArray(value)
        ? (value.map((axis) => clamp(axis, -1e9, 1e9)) as Vec3)
        : [0, 0, 0];
    case 'color':
      return typeof value === 'string' ? hex(value, '#ffffff') : '#ffffff';
  }
}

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

/** Deterministic seeded PRNG (mulberry32) for box scatter. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = ['#e06c5b', '#e8b34b', '#7fb069', '#4b9fd8', '#9b7fd4', '#d86ba8'];

/** Distribution presets. Every preset carries `age` (float) and
 * `velocity` (vector) attribute columns so the attribute system is
 * exercised from creation, as a simulation cache would. */
export function defaultPointCloud(preset: PointCloudPreset = 'sphere'): BlenderPointCloud {
  const points: BlenderCloudPoint[] = [];
  if (preset === 'grid') {
    const side = 8;
    for (let z = 0; z < side; z++)
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          points.push({
            co: [x / (side - 1) - 0.5, y / (side - 1) - 0.5, z / (side - 1) - 0.5],
            radius: 0.03,
            color: PALETTE[(x + y + z) % PALETTE.length] as string,
          });
        }
  } else if (preset === 'box') {
    const random = seededRandom(42);
    for (let i = 0; i < 1000; i++) {
      points.push({
        co: [random() - 0.5, random() - 0.5, random() - 0.5],
        radius: 0.02,
        color: PALETTE[i % PALETTE.length] as string,
      });
    }
  } else if (preset === 'helix') {
    const count = 400;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const angle = t * Math.PI * 8;
      points.push({
        co: [Math.cos(angle) * 0.5, t - 0.5, Math.sin(angle) * 0.5],
        radius: 0.025,
        color: PALETTE[Math.floor(t * PALETTE.length) % PALETTE.length] as string,
      });
    }
  } else {
    // Fibonacci sphere shell: near-uniform points on radius 1.
    const count = 500;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      points.push({
        co: [Math.cos(theta) * ring, y, Math.sin(theta) * ring],
        radius: 0.03,
        color: PALETTE[i % PALETTE.length] as string,
      });
    }
  }
  return normalizePointCloud({
    points,
    attributes: [
      {
        name: 'age',
        type: 'float',
        values: points.map((_, i) => i / Math.max(1, points.length - 1)),
      },
      {
        name: 'velocity',
        type: 'vector',
        values: points.map((point) => {
          const length = Math.hypot(...point.co) || 1;
          return point.co.map((axis) => axis / length) as Vec3;
        }),
      },
    ],
    displaySize: 1,
    showRadius: false,
  });
}

export interface PointCloudStatistics {
  pointCount: number;
  attributes: Array<{ name: string; type: PointAttributeType }>;
  bounds: { min: Vec3; max: Vec3 } | null;
  centroid: Vec3 | null;
  radius: { min: number; max: number; mean: number };
}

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

/** Convert to mesh: one octahedron per point scaled by its radius
 * (6 vertices, 8 faces). Null for an empty cloud. */
export function evaluatePointCloudMesh(input: BlenderPointCloud): BlenderMesh | null {
  const cloud = normalizePointCloud(input);
  if (cloud.points.length === 0) return null;
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (const point of cloud.points) {
    const base = vertices.length;
    const r = point.radius;
    const [x, y, z] = point.co;
    vertices.push(
      [x + r, y, z],
      [x - r, y, z],
      [x, y + r, z],
      [x, y - r, z],
      [x, y, z + r],
      [x, y, z - r],
    );
    // Outward-wound octahedron faces (top/bottom pyramids).
    faces.push(
      [base + 2, base + 4, base + 0],
      [base + 2, base + 0, base + 5],
      [base + 2, base + 5, base + 1],
      [base + 2, base + 1, base + 4],
      [base + 3, base + 0, base + 4],
      [base + 3, base + 5, base + 0],
      [base + 3, base + 1, base + 5],
      [base + 3, base + 4, base + 1],
    );
  }
  return { vertices, faces };
}

export type PointCloudOperator =
  | { type: 'fillPreset'; preset: PointCloudPreset }
  | { type: 'addPoint'; co: Vec3; radius: number; color: string }
  | { type: 'deletePoint'; index: number }
  | { type: 'duplicatePoint'; index: number; offset: Vec3 }
  | { type: 'movePoint'; index: number; co: Vec3 }
  | { type: 'setRadius'; radius: number; index?: number | undefined }
  | { type: 'setColor'; color: string; index?: number | undefined }
  | { type: 'translate'; offset: Vec3 }
  | { type: 'scale'; factor: number }
  | { type: 'scatter'; preset: PointCloudPreset; count: number; seed: number }
  | { type: 'clear' }
  | { type: 'addAttribute'; name: string; attributeType: PointAttributeType }
  | { type: 'deleteAttribute'; name: string }
  | { type: 'renameAttribute'; name: string; newName: string }
  | { type: 'setAttributeValue'; name: string; index: number; value: PointAttributeValue }
  | { type: 'fillAttribute'; name: string; value: PointAttributeValue };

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
