import type {
  BlenderMesh,
  BlenderVolume,
  BlenderVolumeGrid,
  Vec3,
  VolumeGridType,
} from './scene-types';

/** Volume evaluation (slice 13): dense voxel grids with named
 * float/vector/colour channels (the OpenVDB grid model), procedural
 * presets, grid operators, statistics, slice extraction and
 * threshold polygonisation (volume-to-mesh: exposed voxel faces).
 * Pure and deterministic — the server is the mutation path, the
 * viewport echoes the same evaluation. */

export const MAX_VOLUME_CELLS = 262_144;
export const MAX_VOLUME_GRIDS = 16;

export type VolumePreset = 'smoke' | 'fog' | 'cloud' | 'empty';

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

export const volumeCellCount = (resolution: [number, number, number]) =>
  resolution[0] * resolution[1] * resolution[2];

export const gridComponents = (type: VolumeGridType) => (type === 'float' ? 1 : 3);

/** Row-major voxel index: (z * resY + y) * resX + x. */
export const volumeIndex = (
  resolution: [number, number, number],
  x: number,
  y: number,
  z: number,
) => (z * resolution[1] + y) * resolution[0] + x;

/** World position of a voxel centre (domain centred on the origin). */
export function voxelCenter(volume: BlenderVolume, x: number, y: number, z: number): Vec3 {
  const [rx, ry, rz] = volume.resolution;
  return [
    ((x + 0.5) / rx - 0.5) * volume.size[0],
    ((y + 0.5) / ry - 0.5) * volume.size[1],
    ((z + 0.5) / rz - 0.5) * volume.size[2],
  ];
}

export const voxelSize = (volume: BlenderVolume): Vec3 => [
  volume.size[0] / volume.resolution[0],
  volume.size[1] / volume.resolution[1],
  volume.size[2] / volume.resolution[2],
];

function normalizeResolution(resolution: [number, number, number]): [number, number, number] {
  const res = resolution.map((axis) => Math.round(clamp(axis, 2, 64))) as [number, number, number];
  // Shrink the largest axis until the cell cap holds.
  while (volumeCellCount(res) > MAX_VOLUME_CELLS) {
    const axis = res.indexOf(Math.max(...res));
    if ((res[axis] as number) <= 2) break;
    res[axis] = (res[axis] as number) - 1;
  }
  return res;
}

function normalizeGrid(
  grid: BlenderVolumeGrid,
  cells: number,
  fallbackName: string,
): BlenderVolumeGrid {
  const type: VolumeGridType = ['float', 'vector', 'color'].includes(grid.type)
    ? grid.type
    : 'float';
  const expected = cells * gridComponents(type);
  const background = clamp(grid.background, -1e6, 1e6);
  const values = Array.from({ length: expected }, (_, i) => {
    const value = grid.values[i];
    return value === undefined ? background : clamp(value, -1e6, 1e6);
  });
  return {
    ...(grid.id ? { id: grid.id } : {}),
    name: (grid.name || fallbackName).slice(0, 100),
    type,
    background,
    values,
  };
}

/** Clamp/repair a volume: resolution + cell cap, domain size, grid
 * value lengths, unique grid names, a density grid always present,
 * shader/clipping/step-rate ranges. */
export function normalizeVolume(volume: BlenderVolume): BlenderVolume {
  const resolution = normalizeResolution(volume.resolution);
  const cells = volumeCellCount(resolution);
  const seen = new Set<string>();
  const grids: BlenderVolumeGrid[] = [];
  for (const grid of volume.grids.slice(0, MAX_VOLUME_GRIDS)) {
    const normalized = normalizeGrid(grid, cells, `grid.${grids.length + 1}`);
    let name = normalized.name;
    let suffix = 1;
    while (seen.has(name)) name = `${normalized.name}.${String(suffix++).padStart(3, '0')}`;
    seen.add(name);
    grids.push({ ...normalized, name });
  }
  if (!grids.some((grid) => grid.name === 'density' && grid.type === 'float')) {
    grids.unshift({
      name: 'density',
      type: 'float',
      background: 0,
      values: new Array(cells).fill(0),
    });
  }
  const shader = volume.shader;
  return {
    resolution,
    size: volume.size.map((axis) => clamp(axis, 0.01, 1000)) as Vec3,
    grids: grids.slice(0, MAX_VOLUME_GRIDS),
    stepRate: clamp(volume.stepRate, 0.01, 10),
    clipMin: clamp(volume.clipMin, 0, 1e6),
    clipMax: Math.max(clamp(volume.clipMin, 0, 1e6), clamp(volume.clipMax, 0, 1e6)),
    threshold: clamp(volume.threshold, 0, 1e6),
    display: ['mesh', 'wire', 'bounds', 'slice'].includes(volume.display) ? volume.display : 'mesh',
    sliceAxis: ([0, 1, 2].includes(volume.sliceAxis) ? volume.sliceAxis : 2) as 0 | 1 | 2,
    slicePosition: clamp(volume.slicePosition, 0, 1),
    shader: {
      densityAttribute: (shader.densityAttribute || 'density').slice(0, 100),
      densityScale: clamp(shader.densityScale, 0, 1000),
      color: /^#[0-9a-fA-F]{6}$/.test(shader.color) ? shader.color : '#ffffff',
      anisotropy: clamp(shader.anisotropy, -0.99, 0.99),
      absorptionColor: /^#[0-9a-fA-F]{6}$/.test(shader.absorptionColor)
        ? shader.absorptionColor
        : '#000000',
      emissionStrength: clamp(shader.emissionStrength, 0, 1000),
      emissionColor: /^#[0-9a-fA-F]{6}$/.test(shader.emissionColor)
        ? shader.emissionColor
        : '#000000',
      blackbodyIntensity: clamp(shader.blackbodyIntensity, 0, 1000),
      temperatureAttribute: (shader.temperatureAttribute || 'temperature').slice(0, 100),
    },
  };
}

export function defaultVolumeShader(): BlenderVolume['shader'] {
  return {
    densityAttribute: 'density',
    densityScale: 1,
    color: '#ffffff',
    anisotropy: 0,
    absorptionColor: '#000000',
    emissionStrength: 0,
    emissionColor: '#000000',
    blackbodyIntensity: 0,
    temperatureAttribute: 'temperature',
  };
}

/** Deterministic value noise for the cloud preset (hash of the
 * integer lattice, trilinear, 3 octaves). */
function hashNoise(x: number, y: number, z: number): number {
  let hash = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  hash = Math.imul(hash ^ (hash >> 13), 1274126177);
  return ((hash ^ (hash >> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fade = (t: number) => t * t * (3 - 2 * t);
  const fx = fade(x - xi);
  const fy = fade(y - yi);
  const fz = fade(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(
    lerp(
      lerp(hashNoise(xi, yi, zi), hashNoise(xi + 1, yi, zi), fx),
      lerp(hashNoise(xi, yi + 1, zi), hashNoise(xi + 1, yi + 1, zi), fx),
      fy,
    ),
    lerp(
      lerp(hashNoise(xi, yi, zi + 1), hashNoise(xi + 1, yi, zi + 1), fx),
      lerp(hashNoise(xi, yi + 1, zi + 1), hashNoise(xi + 1, yi + 1, zi + 1), fx),
      fy,
    ),
    fz,
  );
}

function presetDensity(preset: VolumePreset, u: number, v: number, w: number): number {
  // u/v/w are normalised domain coordinates in [-1, 1].
  const radius = Math.hypot(u, v, w);
  switch (preset) {
    case 'fog':
      return 0.5;
    case 'smoke':
      return Math.exp(-radius * radius * 3);
    case 'cloud': {
      const falloff = Math.max(0, 1 - radius * radius);
      const fbm =
        valueNoise(u * 2 + 7, v * 2 + 3, w * 2 + 5) * 0.6 +
        valueNoise(u * 4 + 13, v * 4 + 11, w * 4 + 17) * 0.3 +
        valueNoise(u * 8 + 23, v * 8 + 19, w * 8 + 29) * 0.1;
      return Math.max(0, fbm - 0.35) * falloff * 2.5;
    }
    default:
      return 0;
  }
}

/** A fresh volume: 24^3 domain of 2 units, density (+ temperature
 * for smoke/cloud, mirroring a fluid sim's grid set). */
export function defaultVolume(preset: VolumePreset = 'smoke'): BlenderVolume {
  const resolution: [number, number, number] = [24, 24, 24];
  const cells = volumeCellCount(resolution);
  const density = new Array<number>(cells).fill(0);
  const temperature = new Array<number>(cells).fill(0);
  for (let z = 0; z < resolution[2]; z++) {
    for (let y = 0; y < resolution[1]; y++) {
      for (let x = 0; x < resolution[0]; x++) {
        const u = ((x + 0.5) / resolution[0]) * 2 - 1;
        const v = ((y + 0.5) / resolution[1]) * 2 - 1;
        const w = ((z + 0.5) / resolution[2]) * 2 - 1;
        const index = volumeIndex(resolution, x, y, z);
        density[index] = presetDensity(preset, u, v, w);
        temperature[index] = (density[index] as number) * 1000;
      }
    }
  }
  const grids: BlenderVolumeGrid[] = [
    { name: 'density', type: 'float', background: 0, values: density },
  ];
  if (preset === 'smoke' || preset === 'cloud') {
    grids.push({ name: 'temperature', type: 'float', background: 0, values: temperature });
  }
  return normalizeVolume({
    resolution,
    size: [2, 2, 2],
    grids,
    stepRate: 1,
    clipMin: 0,
    clipMax: 1e6,
    threshold: 0.25,
    display: 'mesh',
    sliceAxis: 2,
    slicePosition: 0.5,
    shader: defaultVolumeShader(),
  });
}

export const densityGrid = (volume: BlenderVolume): BlenderVolumeGrid =>
  volume.grids.find((grid) => grid.name === volume.shader.densityAttribute) ??
  volume.grids.find((grid) => grid.name === 'density') ??
  (volume.grids[0] as BlenderVolumeGrid);

/** Density at a voxel with clipping applied (0 outside the domain). */
export function clippedDensity(volume: BlenderVolume, x: number, y: number, z: number): number {
  const [rx, ry, rz] = volume.resolution;
  if (x < 0 || y < 0 || z < 0 || x >= rx || y >= ry || z >= rz) return 0;
  const value = densityGrid(volume).values[volumeIndex(volume.resolution, x, y, z)] ?? 0;
  return value < volume.clipMin || value > volume.clipMax ? 0 : value;
}

export interface VolumeStatistics {
  resolution: [number, number, number];
  cellCount: number;
  grids: Array<{ name: string; type: VolumeGridType; min: number; max: number; mean: number }>;
  /** Voxels at/above the threshold (after clipping). */
  activeVoxels: number;
  /** Sum of clipped density x voxel volume (mass proxy). */
  totalDensity: number;
  maxDensity: number;
  meanDensity: number;
  /** Density-weighted centroid of active voxels, or null. */
  centroid: Vec3 | null;
  /** Bounds of active voxels in world units, or null. */
  bounds: { min: Vec3; max: Vec3 } | null;
  voxelSize: Vec3;
}

export function volumeStatistics(input: BlenderVolume): VolumeStatistics {
  const volume = normalizeVolume(input);
  const [rx, ry, rz] = volume.resolution;
  const size = voxelSize(volume);
  const voxelVolume = size[0] * size[1] * size[2];
  let activeVoxels = 0;
  let activeWeight = 0;
  let total = 0;
  let maxDensity = 0;
  const centroid: Vec3 = [0, 0, 0];
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let z = 0; z < rz; z++) {
    for (let y = 0; y < ry; y++) {
      for (let x = 0; x < rx; x++) {
        const value = clippedDensity(volume, x, y, z);
        total += value;
        maxDensity = Math.max(maxDensity, value);
        if (value >= volume.threshold && value > 0) {
          activeVoxels++;
          activeWeight += value;
          const centre = voxelCenter(volume, x, y, z);
          for (let axis = 0; axis < 3; axis++) {
            centroid[axis] = (centroid[axis] as number) + (centre[axis] as number) * value;
            min[axis] = Math.min(
              min[axis] as number,
              (centre[axis] as number) - (size[axis] as number) / 2,
            );
            max[axis] = Math.max(
              max[axis] as number,
              (centre[axis] as number) + (size[axis] as number) / 2,
            );
          }
        }
      }
    }
  }
  return {
    resolution: volume.resolution,
    cellCount: volumeCellCount(volume.resolution),
    grids: volume.grids.map((grid) => {
      let gridMin = Infinity;
      let gridMax = -Infinity;
      let sum = 0;
      for (const value of grid.values) {
        gridMin = Math.min(gridMin, value);
        gridMax = Math.max(gridMax, value);
        sum += value;
      }
      return {
        name: grid.name,
        type: grid.type,
        min: grid.values.length ? gridMin : 0,
        max: grid.values.length ? gridMax : 0,
        mean: grid.values.length ? sum / grid.values.length : 0,
      };
    }),
    activeVoxels,
    totalDensity: total * voxelVolume,
    maxDensity,
    meanDensity: total / volumeCellCount(volume.resolution),
    centroid: activeWeight > 0 ? (centroid.map((axis) => axis / activeWeight) as Vec3) : null,
    bounds: activeVoxels > 0 ? { min, max } : null,
    voxelSize: size,
  };
}

/** One 2D slice of a grid (density by default) as row-major values,
 * for slice display and agent inspection. */
export function volumeSlice(
  input: BlenderVolume,
  axis: 0 | 1 | 2,
  position: number,
  gridName?: string,
): { width: number; height: number; values: number[]; min: number; max: number } {
  const volume = normalizeVolume(input);
  const grid = volume.grids.find((candidate) => candidate.name === gridName) ?? densityGrid(volume);
  const [rx, ry, rz] = volume.resolution;
  const dims = [rx, ry, rz];
  const fixed = Math.min(
    (dims[axis] as number) - 1,
    Math.max(0, Math.floor(clamp(position, 0, 1) * (dims[axis] as number))),
  );
  const [widthAxis, heightAxis] = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
  const width = dims[widthAxis as number] as number;
  const height = dims[heightAxis as number] as number;
  const values: number[] = [];
  let min = Infinity;
  let max = -Infinity;
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const coord = [0, 0, 0];
      coord[axis] = fixed;
      coord[widthAxis as number] = col;
      coord[heightAxis as number] = row;
      const value =
        grid.values[
          volumeIndex(
            volume.resolution,
            coord[0] as number,
            coord[1] as number,
            coord[2] as number,
          ) * gridComponents(grid.type)
        ] ?? grid.background;
      values.push(value);
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  return { width, height, values, min: values.length ? min : 0, max: values.length ? max : 0 };
}

const FACE_CORNERS: Array<{ offset: Vec3; corners: Vec3[] }> = [
  // +X, -X, +Y, -Y, +Z, -Z exposed faces of a unit voxel centred at 0,
  // wound outward.
  {
    offset: [1, 0, 0],
    corners: [
      [0.5, -0.5, 0.5],
      [0.5, -0.5, -0.5],
      [0.5, 0.5, -0.5],
      [0.5, 0.5, 0.5],
    ],
  },
  {
    offset: [-1, 0, 0],
    corners: [
      [-0.5, -0.5, -0.5],
      [-0.5, -0.5, 0.5],
      [-0.5, 0.5, 0.5],
      [-0.5, 0.5, -0.5],
    ],
  },
  {
    offset: [0, 1, 0],
    corners: [
      [-0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5],
      [0.5, 0.5, -0.5],
      [-0.5, 0.5, -0.5],
    ],
  },
  {
    offset: [0, -1, 0],
    corners: [
      [-0.5, -0.5, -0.5],
      [0.5, -0.5, -0.5],
      [0.5, -0.5, 0.5],
      [-0.5, -0.5, 0.5],
    ],
  },
  {
    offset: [0, 0, 1],
    corners: [
      [-0.5, -0.5, 0.5],
      [0.5, -0.5, 0.5],
      [0.5, 0.5, 0.5],
      [-0.5, 0.5, 0.5],
    ],
  },
  {
    offset: [0, 0, -1],
    corners: [
      [0.5, -0.5, -0.5],
      [-0.5, -0.5, -0.5],
      [-0.5, 0.5, -0.5],
      [0.5, 0.5, -0.5],
    ],
  },
];

/** Volume-to-mesh: exposed faces of voxels at/above the threshold
 * (after clipping), vertices welded by position. Null when nothing
 * is active. A uniform fog volume thresholds to its exact domain box. */
export function evaluateVolumeMesh(input: BlenderVolume): BlenderMesh | null {
  const volume = normalizeVolume(input);
  const [rx, ry, rz] = volume.resolution;
  const size = voxelSize(volume);
  const active = (x: number, y: number, z: number) => {
    const value = clippedDensity(volume, x, y, z);
    return value >= volume.threshold && value > 0;
  };
  const vertices: Vec3[] = [];
  const vertexIndex = new Map<string, number>();
  const faces: number[][] = [];
  const weld = (point: Vec3) => {
    const key = point.map((axis) => axis.toFixed(6)).join(',');
    let index = vertexIndex.get(key);
    if (index === undefined) {
      index = vertices.length;
      vertexIndex.set(key, index);
      vertices.push(point);
    }
    return index;
  };
  for (let z = 0; z < rz; z++) {
    for (let y = 0; y < ry; y++) {
      for (let x = 0; x < rx; x++) {
        if (!active(x, y, z)) continue;
        const centre = voxelCenter(volume, x, y, z);
        for (const face of FACE_CORNERS) {
          if (active(x + face.offset[0], y + face.offset[1], z + face.offset[2])) continue;
          faces.push(
            face.corners.map((corner) =>
              weld([
                centre[0] + corner[0] * size[0],
                centre[1] + corner[1] * size[1],
                centre[2] + corner[2] * size[2],
              ]),
            ),
          );
        }
      }
    }
  }
  return faces.length > 0 ? { vertices, faces } : null;
}

export type VolumeOperator =
  | { type: 'fillPreset'; preset: VolumePreset }
  | { type: 'clearGrid'; grid: string }
  | { type: 'scaleGrid'; grid: string; factor: number }
  | { type: 'invertGrid'; grid: string }
  | { type: 'blurGrid'; grid: string; iterations: number }
  | { type: 'addGrid'; name: string; gridType: VolumeGridType; background: number }
  | { type: 'deleteGrid'; grid: string }
  | { type: 'renameGrid'; grid: string; name: string }
  | { type: 'setResolution'; resolution: [number, number, number] }
  | {
      type: 'paintSphere';
      grid: string;
      centre: Vec3;
      radius: number;
      value: number;
      mode: 'add' | 'set' | 'subtract';
    };

function resampleGrid(
  grid: BlenderVolumeGrid,
  from: [number, number, number],
  to: [number, number, number],
): BlenderVolumeGrid {
  const components = gridComponents(grid.type);
  const values = new Array<number>(volumeCellCount(to) * components).fill(grid.background);
  const sample = (u: number, v: number, w: number, component: number) => {
    // Trilinear sample at normalised coordinates.
    const coords = [u * from[0] - 0.5, v * from[1] - 0.5, w * from[2] - 0.5];
    const base = coords.map((coord) => Math.floor(coord));
    const frac = coords.map((coord, axis) => coord - (base[axis] as number));
    let result = 0;
    for (let dz = 0; dz <= 1; dz++)
      for (let dy = 0; dy <= 1; dy++)
        for (let dx = 0; dx <= 1; dx++) {
          const x = Math.min(from[0] - 1, Math.max(0, (base[0] as number) + dx));
          const y = Math.min(from[1] - 1, Math.max(0, (base[1] as number) + dy));
          const z = Math.min(from[2] - 1, Math.max(0, (base[2] as number) + dz));
          const weight =
            (dx ? (frac[0] as number) : 1 - (frac[0] as number)) *
            (dy ? (frac[1] as number) : 1 - (frac[1] as number)) *
            (dz ? (frac[2] as number) : 1 - (frac[2] as number));
          result +=
            weight *
            (grid.values[volumeIndex(from, x, y, z) * components + component] ?? grid.background);
        }
    return result;
  };
  for (let z = 0; z < to[2]; z++)
    for (let y = 0; y < to[1]; y++)
      for (let x = 0; x < to[0]; x++)
        for (let component = 0; component < components; component++) {
          values[volumeIndex(to, x, y, z) * components + component] = sample(
            (x + 0.5) / to[0],
            (y + 0.5) / to[1],
            (z + 0.5) / to[2],
            component,
          );
        }
  return { ...grid, values };
}

/** Apply a volume operator, returning a new normalised volume.
 * Unknown grids and deleting the density grid are no-ops (the
 * server validates names for agent calls). */
export function applyVolumeOperator(input: BlenderVolume, operator: VolumeOperator): BlenderVolume {
  const volume = normalizeVolume(structuredClone(input));
  const gridOf = (name: string) => volume.grids.find((grid) => grid.name === name);
  switch (operator.type) {
    case 'fillPreset': {
      const fresh = defaultVolume(operator.preset);
      volume.grids = resampleAll(fresh, volume.resolution);
      break;
    }
    case 'clearGrid': {
      const grid = gridOf(operator.grid);
      if (grid) grid.values = grid.values.map(() => grid.background);
      break;
    }
    case 'scaleGrid': {
      const grid = gridOf(operator.grid);
      if (grid) grid.values = grid.values.map((value) => value * clamp(operator.factor, -100, 100));
      break;
    }
    case 'invertGrid': {
      const grid = gridOf(operator.grid);
      if (grid) {
        const max = Math.max(...grid.values, 0);
        grid.values = grid.values.map((value) => max - value);
      }
      break;
    }
    case 'blurGrid': {
      const grid = gridOf(operator.grid);
      if (grid) {
        const iterations = Math.round(clamp(operator.iterations, 1, 20));
        for (let i = 0; i < iterations; i++) grid.values = blurValues(volume, grid);
      }
      break;
    }
    case 'addGrid': {
      if (volume.grids.length < MAX_VOLUME_GRIDS && !gridOf(operator.name)) {
        volume.grids.push({
          name: operator.name.slice(0, 100) || 'grid',
          type: operator.gridType,
          background: clamp(operator.background, -1e6, 1e6),
          values: new Array(
            volumeCellCount(volume.resolution) * gridComponents(operator.gridType),
          ).fill(clamp(operator.background, -1e6, 1e6)),
        });
      }
      break;
    }
    case 'deleteGrid': {
      if (operator.grid !== 'density') {
        volume.grids = volume.grids.filter((grid) => grid.name !== operator.grid);
      }
      break;
    }
    case 'renameGrid': {
      const grid = gridOf(operator.grid);
      if (grid && operator.grid !== 'density' && !gridOf(operator.name)) {
        grid.name = operator.name.slice(0, 100) || grid.name;
      }
      break;
    }
    case 'setResolution': {
      const resolution = normalizeResolution(operator.resolution);
      volume.grids = volume.grids.map((grid) => resampleGrid(grid, volume.resolution, resolution));
      volume.resolution = resolution;
      break;
    }
    case 'paintSphere': {
      const grid = gridOf(operator.grid);
      if (grid && grid.type === 'float') {
        const [rx, ry, rz] = volume.resolution;
        const radius = clamp(operator.radius, 0.001, 1000);
        for (let z = 0; z < rz; z++)
          for (let y = 0; y < ry; y++)
            for (let x = 0; x < rx; x++) {
              const centre = voxelCenter(volume, x, y, z);
              const distance = Math.hypot(
                centre[0] - operator.centre[0],
                centre[1] - operator.centre[1],
                centre[2] - operator.centre[2],
              );
              if (distance > radius) continue;
              const falloff = 0.5 + 0.5 * Math.cos((distance / radius) * Math.PI);
              const index = volumeIndex(volume.resolution, x, y, z);
              const current = grid.values[index] ?? 0;
              grid.values[index] =
                operator.mode === 'set'
                  ? current + (operator.value - current) * falloff
                  : operator.mode === 'add'
                    ? current + operator.value * falloff
                    : Math.max(0, current - operator.value * falloff);
            }
      }
      break;
    }
  }
  return normalizeVolume(volume);
}

function resampleAll(source: BlenderVolume, resolution: [number, number, number]) {
  return source.grids.map((grid) => resampleGrid(grid, source.resolution, resolution));
}

function blurValues(volume: BlenderVolume, grid: BlenderVolumeGrid): number[] {
  const [rx, ry, rz] = volume.resolution;
  const components = gridComponents(grid.type);
  const next = [...grid.values];
  for (let z = 0; z < rz; z++)
    for (let y = 0; y < ry; y++)
      for (let x = 0; x < rx; x++)
        for (let component = 0; component < components; component++) {
          let sum = 0;
          let count = 0;
          for (let dz = -1; dz <= 1; dz++)
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx;
                const ny = y + dy;
                const nz = z + dz;
                if (nx < 0 || ny < 0 || nz < 0 || nx >= rx || ny >= ry || nz >= rz) continue;
                sum +=
                  grid.values[
                    volumeIndex(volume.resolution, nx, ny, nz) * components + component
                  ] ?? grid.background;
                count++;
              }
          next[volumeIndex(volume.resolution, x, y, z) * components + component] = sum / count;
        }
  return next;
}
