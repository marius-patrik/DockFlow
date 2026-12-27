import type {
  CadCamBounds,
  CadCamGeometry,
  CadCamMove,
  CadCamOperation,
  CadCamResult,
  CadCamSurface,
} from '../cad-types';
import { offsetPolygon } from './cam';
import { CamSurfaceModel, geometryBounds, pointInPolygon } from './cam-surface';

/**
 * CAM additive, cutting and inspection (Fusion parity §13, slice 13):
 * FFF/SLA/SLS/metal machine definitions, build-orientation
 * optimisation with support generation, slicing and 3MF export
 * (part + supports), laser/plasma/waterjet cutting toolpaths with
 * kerf compensation and sheet nesting (incl. sheet-metal flat
 * patterns), measured-point deviation inspection, and in-process
 * stock verification after each operation. Pure and deterministic;
 * the server zips the 3MF parts. Units: mm.
 */

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
type Pt = [number, number];
type Vec3 = [number, number, number];

export interface AdditiveMachine {
  id: string;
  name: string;
  process: 'fff' | 'sla' | 'sls' | 'metal';
  buildVolumeMm: Vec3;
  layerHeightMm: [number, number];
  defaultLayerHeightMm: number;
  materials: Array<{ id: string; name: string; densityGPerCm3: number }>;
  /** Volumetric build rate for time estimates, cm³/h. */
  buildRateCm3PerHour: number;
  supportsRequired: boolean;
}

export const ADDITIVE_MACHINES: AdditiveMachine[] = [
  {
    id: 'fff-generic',
    name: 'Generic FFF printer',
    process: 'fff',
    buildVolumeMm: [220, 220, 250],
    layerHeightMm: [0.08, 0.32],
    defaultLayerHeightMm: 0.2,
    materials: [
      { id: 'pla', name: 'PLA', densityGPerCm3: 1.24 },
      { id: 'petg', name: 'PETG', densityGPerCm3: 1.27 },
      { id: 'abs', name: 'ABS', densityGPerCm3: 1.04 },
      { id: 'nylon-cf', name: 'Nylon-CF', densityGPerCm3: 1.3 },
    ],
    buildRateCm3PerHour: 12,
    supportsRequired: true,
  },
  {
    id: 'sla-generic',
    name: 'Generic SLA resin printer',
    process: 'sla',
    buildVolumeMm: [145, 145, 175],
    layerHeightMm: [0.025, 0.1],
    defaultLayerHeightMm: 0.05,
    materials: [
      { id: 'standard-resin', name: 'Standard resin', densityGPerCm3: 1.1 },
      { id: 'tough-resin', name: 'Tough resin', densityGPerCm3: 1.12 },
    ],
    buildRateCm3PerHour: 35,
    supportsRequired: true,
  },
  {
    id: 'sls-generic',
    name: 'Generic SLS powder printer',
    process: 'sls',
    buildVolumeMm: [200, 200, 200],
    layerHeightMm: [0.08, 0.15],
    defaultLayerHeightMm: 0.1,
    materials: [{ id: 'pa12', name: 'PA12 nylon powder', densityGPerCm3: 1.01 }],
    buildRateCm3PerHour: 60,
    supportsRequired: false,
  },
  {
    id: 'metal-dmls',
    name: 'Metal DMLS / SLM printer',
    process: 'metal',
    buildVolumeMm: [250, 250, 325],
    layerHeightMm: [0.02, 0.06],
    defaultLayerHeightMm: 0.03,
    materials: [
      { id: 'ti6al4v', name: 'Ti6Al4V', densityGPerCm3: 4.43 },
      { id: '316l', name: '316L stainless', densityGPerCm3: 7.9 },
      { id: 'alsi10mg', name: 'AlSi10Mg', densityGPerCm3: 2.67 },
    ],
    buildRateCm3PerHour: 8,
    supportsRequired: true,
  },
];

export interface AdditiveShape {
  kind: 'box' | 'cylinder' | 'sphere' | 'heightfield';
  sizeMm: Vec3;
  surface?: CadCamSurface | undefined;
}

/** Sampled surface points with outward normals for orientation scoring. */
function shapeSamples(shape: AdditiveShape): Array<{ p: Vec3; n: Vec3 }> {
  const [sx, sy, sz] = shape.sizeMm;
  const samples: Array<{ p: Vec3; n: Vec3 }> = [];
  if (shape.kind === 'box') {
    const faces: Array<{ n: Vec3; at: (u: number, v: number) => Vec3 }> = [
      { n: [0, 0, 1], at: (u, v) => [u * sx, v * sy, sz] },
      { n: [0, 0, -1], at: (u, v) => [u * sx, v * sy, 0] },
      { n: [1, 0, 0], at: (u, v) => [sx, u * sy, v * sz] },
      { n: [-1, 0, 0], at: (u, v) => [0, u * sy, v * sz] },
      { n: [0, 1, 0], at: (u, v) => [u * sx, sy, v * sz] },
      { n: [0, -1, 0], at: (u, v) => [u * sx, 0, v * sz] },
    ];
    for (const face of faces)
      for (let i = 0; i <= 8; i++)
        for (let j = 0; j <= 8; j++) samples.push({ p: face.at(i / 8, j / 8), n: face.n });
    return samples;
  }
  if (shape.kind === 'cylinder' || shape.kind === 'sphere') {
    const r = sx / 2;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      if (shape.kind === 'cylinder') {
        for (let j = 0; j <= 8; j++)
          samples.push({
            p: [sx / 2 + Math.cos(a) * r, sy / 2 + Math.sin(a) * r, (j / 8) * sz],
            n: [Math.cos(a), Math.sin(a), 0],
          });
        samples.push({
          p: [sx / 2 + Math.cos(a) * r * 0.7, sy / 2 + Math.sin(a) * r * 0.7, sz],
          n: [0, 0, 1],
        });
        samples.push({
          p: [sx / 2 + Math.cos(a) * r * 0.7, sy / 2 + Math.sin(a) * r * 0.7, 0],
          n: [0, 0, -1],
        });
      } else {
        for (let j = 1; j < 12; j++) {
          const phi = (j / 12) * Math.PI;
          const n: Vec3 = [Math.sin(phi) * Math.cos(a), Math.sin(phi) * Math.sin(a), Math.cos(phi)];
          samples.push({
            p: [sx / 2 + n[0] * r, sy / 2 + n[1] * (sy / 2), sz / 2 + n[2] * (sz / 2)],
            n,
          });
        }
      }
    }
    return samples;
  }
  // Heightfield solid: top surface samples + flat base.
  const model = heightfieldModel(shape);
  const steps = 24;
  for (let j = 0; j <= steps; j++)
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * sx;
      const y = (j / steps) * sy;
      samples.push({ p: [x, y, model.height(x, y)], n: model.normal(x, y) });
      samples.push({ p: [x, y, 0], n: [0, 0, -1] });
    }
  return samples;
}

function heightfieldModel(shape: AdditiveShape): CamSurfaceModel {
  const op = {
    id: 'additive',
    name: 'additive',
    kind: 'parallel-finishing',
    toolId: '',
    geometry: { kind: 'rect', x: 0, y: 0, width: shape.sizeMm[0], height: shape.sizeMm[1] },
    depthMm: shape.sizeMm[2],
    surface: shape.surface ?? { kind: 'dome', amplitudeMm: shape.sizeMm[2], baseZMm: 0 },
  } as CadCamOperation;
  return new CamSurfaceModel(op, {
    setup: {} as never,
    stock: { min: [0, 0, 0], max: shape.sizeMm },
    machineAxes: 3,
    tool: {} as never,
    topZ: shape.sizeMm[2],
    depth: shape.sizeMm[2],
    stepover: 1,
    stepdown: 1,
    feed: 1,
    plungeFeed: 1,
    safeZ: shape.sizeMm[2] + 5,
    leave: 0,
  });
}

function rotate(v: Vec3, rxDeg: number, ryDeg: number): Vec3 {
  const rx = (rxDeg * Math.PI) / 180;
  const ry = (ryDeg * Math.PI) / 180;
  const y1 = v[1] * Math.cos(rx) - v[2] * Math.sin(rx);
  const z1 = v[1] * Math.sin(rx) + v[2] * Math.cos(rx);
  return [v[0] * Math.cos(ry) + z1 * Math.sin(ry), y1, -v[0] * Math.sin(ry) + z1 * Math.cos(ry)];
}

export interface OrientationCandidate {
  id: string;
  label: string;
  rotateXDeg: number;
  rotateYDeg: number;
  fitsBuildVolume: boolean;
  buildHeightMm: number;
  footprintMm: [number, number];
  supportAreaMm2: number;
  supportVolumeMm3: number;
  score: number;
}

export function additiveOrientationCandidates(input: {
  machine: AdditiveMachine;
  shape: AdditiveShape;
  supportAngleDeg?: number | undefined;
}): OrientationCandidate[] {
  const samples = shapeSamples(input.shape);
  const centre: Vec3 = [
    input.shape.sizeMm[0] / 2,
    input.shape.sizeMm[1] / 2,
    input.shape.sizeMm[2] / 2,
  ];
  const supportCos = Math.cos(((input.supportAngleDeg ?? 45) * Math.PI) / 180);
  const definitions: Array<[string, string, number, number]> = [
    ['as-modelled', 'As modelled (Z up)', 0, 0],
    ['flip-x', 'Flipped (top down)', 180, 0],
    ['side-x', 'On side (X up)', 90, 0],
    ['side-y', 'On side (Y up)', 0, 90],
    ['tilt-30', 'Tilted 30°', 30, 0],
    ['tilt-45', 'Tilted 45°', 45, 45],
  ];
  const totalAreaApprox =
    2 *
    (input.shape.sizeMm[0] * input.shape.sizeMm[1] +
      input.shape.sizeMm[0] * input.shape.sizeMm[2] +
      input.shape.sizeMm[1] * input.shape.sizeMm[2]);
  const areaPerSample = totalAreaApprox / Math.max(samples.length, 1);
  return definitions
    .map(([id, label, rx, ry]) => {
      const rotated = samples.map((sample) => ({
        p: rotate(
          [sample.p[0] - centre[0], sample.p[1] - centre[1], sample.p[2] - centre[2]],
          rx,
          ry,
        ),
        n: rotate(sample.n, rx, ry),
      }));
      // Bounds from the shape corners (surface samples miss poles).
      const corners: Vec3[] = [];
      for (const cx of [0, input.shape.sizeMm[0]])
        for (const cy of [0, input.shape.sizeMm[1]])
          for (const cz of [0, input.shape.sizeMm[2]])
            corners.push(rotate([cx - centre[0], cy - centre[1], cz - centre[2]], rx, ry));
      const min: Vec3 = [
        Math.min(...corners.map((c) => c[0])),
        Math.min(...corners.map((c) => c[1])),
        Math.min(...corners.map((c) => c[2])),
      ];
      const max: Vec3 = [
        Math.max(...corners.map((c) => c[0])),
        Math.max(...corners.map((c) => c[1])),
        Math.max(...corners.map((c) => c[2])),
      ];
      const size: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
      let supportArea = 0;
      let supportVolume = 0;
      if (input.machine.supportsRequired)
        for (const sample of rotated) {
          const heightAbovePlate = sample.p[2] - min[2];
          if (sample.n[2] < -supportCos && heightAbovePlate > 0.5) {
            supportArea += areaPerSample;
            supportVolume += areaPerSample * heightAbovePlate * 0.15;
          }
        }
      const fits =
        size[0] <= input.machine.buildVolumeMm[0] &&
        size[1] <= input.machine.buildVolumeMm[1] &&
        size[2] <= input.machine.buildVolumeMm[2];
      return {
        id,
        label,
        rotateXDeg: rx,
        rotateYDeg: ry,
        fitsBuildVolume: fits,
        buildHeightMm: size[2],
        footprintMm: [size[0], size[1]] as [number, number],
        supportAreaMm2: supportArea,
        supportVolumeMm3: supportVolume,
        // Lower is better: support material dominates, then height
        // (layer count / time), then footprint.
        score: (fits ? 0 : 1e9) + supportVolume * 2 + size[2] * 20 + size[0] * size[1] * 0.01,
      };
    })
    .sort((a, b) => a.score - b.score);
}

function shapeVolumeMm3(shape: AdditiveShape): number {
  const [sx, sy, sz] = shape.sizeMm;
  if (shape.kind === 'box') return sx * sy * sz;
  if (shape.kind === 'cylinder') return Math.PI * (sx / 2) ** 2 * sz;
  if (shape.kind === 'sphere') return (4 / 3) * Math.PI * (sx / 2) * (sy / 2) * (sz / 2);
  const model = heightfieldModel(shape);
  const steps = 40;
  let volume = 0;
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < steps; i++)
      volume +=
        model.height(((i + 0.5) / steps) * sx, ((j + 0.5) / steps) * sy) *
        (sx / steps) *
        (sy / steps);
  return volume;
}

/** Triangulated part mesh (box/cylinder/sphere/heightfield) for 3MF. */
function shapeMesh(shape: AdditiveShape): {
  vertices: Vec3[];
  triangles: Array<[number, number, number]>;
} {
  const [sx, sy, sz] = shape.sizeMm;
  const vertices: Vec3[] = [];
  const triangles: Array<[number, number, number]> = [];
  const addQuad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    const base = vertices.length;
    vertices.push(a, b, c, d);
    triangles.push([base, base + 1, base + 2], [base, base + 2, base + 3]);
  };
  if (shape.kind === 'box') {
    addQuad([0, 0, sz], [sx, 0, sz], [sx, sy, sz], [0, sy, sz]);
    addQuad([0, sy, 0], [sx, sy, 0], [sx, 0, 0], [0, 0, 0]);
    addQuad([sx, 0, 0], [sx, sy, 0], [sx, sy, sz], [sx, 0, sz]);
    addQuad([0, sy, 0], [0, 0, 0], [0, 0, sz], [0, sy, sz]);
    addQuad([sx, sy, 0], [0, sy, 0], [0, sy, sz], [sx, sy, sz]);
    addQuad([0, 0, 0], [sx, 0, 0], [sx, 0, sz], [0, 0, sz]);
    return { vertices, triangles };
  }
  if (shape.kind === 'cylinder' || shape.kind === 'sphere') {
    const segments = 48;
    const rings = shape.kind === 'sphere' ? 24 : 1;
    const ringPoints: Vec3[][] = [];
    for (let j = 0; j <= rings; j++) {
      const ring: Vec3[] = [];
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        if (shape.kind === 'cylinder')
          ring.push([
            sx / 2 + Math.cos(a) * (sx / 2),
            sy / 2 + Math.sin(a) * (sy / 2),
            (j / rings) * sz,
          ]);
        else {
          const phi = (j / rings) * Math.PI;
          ring.push([
            sx / 2 + Math.sin(phi) * Math.cos(a) * (sx / 2),
            sy / 2 + Math.sin(phi) * Math.sin(a) * (sy / 2),
            sz / 2 + Math.cos(phi) * (sz / 2),
          ]);
        }
      }
      ringPoints.push(ring);
    }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        addQuad(
          ringPoints[j][i],
          ringPoints[j][next],
          ringPoints[j + 1][next],
          ringPoints[j + 1][i],
        );
      }
    if (shape.kind === 'cylinder') {
      const topCentre = vertices.length;
      vertices.push([sx / 2, sy / 2, sz], [sx / 2, sy / 2, 0]);
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        const a = vertices.length;
        vertices.push(ringPoints[1][i], ringPoints[1][next], ringPoints[0][next], ringPoints[0][i]);
        triangles.push([topCentre, a + 1, a], [topCentre + 1, a + 2, a + 3]);
      }
    }
    return { vertices, triangles };
  }
  const model = heightfieldModel(shape);
  const steps = 32;
  const grid: Vec3[][] = [];
  for (let j = 0; j <= steps; j++) {
    const row: Vec3[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * sx;
      const y = (j / steps) * sy;
      row.push([x, y, model.height(x, y)]);
    }
    grid.push(row);
  }
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < steps; i++)
      addQuad(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]);
  addQuad([0, sy, 0], [sx, sy, 0], [sx, 0, 0], [0, 0, 0]);
  return { vertices, triangles };
}

export interface AdditiveBuildResult {
  machine: AdditiveMachine;
  orientation: OrientationCandidate;
  candidates: OrientationCandidate[];
  layerHeightMm: number;
  layerCount: number;
  layers: Array<{ zMm: number; contourCount: number; areaMm2: number }>;
  supportPillars: Array<{ x: number; y: number; heightMm: number }>;
  partVolumeMm3: number;
  supportVolumeMm3: number;
  materialId: string;
  massGrams: number;
  estimatedHours: number;
  warnings: string[];
  /** 3MF package parts for the server to zip. */
  threeMfParts: Record<string, string>;
}

const xmlEscape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function meshObjectXml(
  id: number,
  name: string,
  mesh: { vertices: Vec3[]; triangles: Array<[number, number, number]> },
): string {
  const vertices = mesh.vertices
    .map((v) => `<vertex x="${v[0].toFixed(3)}" y="${v[1].toFixed(3)}" z="${v[2].toFixed(3)}"/>`)
    .join('');
  const triangles = mesh.triangles
    .map((t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`)
    .join('');
  return `<object id="${id}" name="${xmlEscape(name)}" type="model"><mesh><vertices>${vertices}</vertices><triangles>${triangles}</triangles></mesh></object>`;
}

export function additiveBuild(input: {
  machineId: string;
  shape: AdditiveShape;
  materialId?: string | undefined;
  layerHeightMm?: number | undefined;
  orientationId?: string | undefined;
  supportAngleDeg?: number | undefined;
}): AdditiveBuildResult {
  const machine =
    ADDITIVE_MACHINES.find((entry) => entry.id === input.machineId) ?? ADDITIVE_MACHINES[0];
  const warnings: string[] = [];
  const candidates = additiveOrientationCandidates({
    machine,
    shape: input.shape,
    supportAngleDeg: input.supportAngleDeg,
  });
  const orientation = candidates.find((entry) => entry.id === input.orientationId) ?? candidates[0];
  if (!orientation.fitsBuildVolume)
    warnings.push(
      `part does not fit the ${machine.name} build volume in any candidate orientation`,
    );
  const layerHeight = clamp(
    input.layerHeightMm ?? machine.defaultLayerHeightMm,
    machine.layerHeightMm[0],
    machine.layerHeightMm[1],
  );
  const layerCount = Math.max(1, Math.ceil(orientation.buildHeightMm / layerHeight));
  const partVolume = shapeVolumeMm3(input.shape);
  const supportVolume = machine.supportsRequired ? orientation.supportVolumeMm3 : 0;

  // Slice summary: cross-section area per layer for the shape kind.
  const [sx, sy, sz] = input.shape.sizeMm;
  const layers: AdditiveBuildResult['layers'] = [];
  const layerStride = Math.max(1, Math.floor(layerCount / 200));
  for (let layer = 0; layer < layerCount; layer += layerStride) {
    const z = (layer + 0.5) * layerHeight;
    const t = clamp(z / Math.max(orientation.buildHeightMm, 1e-6), 0, 1);
    let area = sx * sy;
    if (input.shape.kind === 'cylinder') area = Math.PI * (sx / 2) * (sy / 2);
    else if (input.shape.kind === 'sphere')
      area = Math.PI * (sx / 2) * (sy / 2) * (1 - (2 * t - 1) ** 2);
    else if (input.shape.kind === 'heightfield') {
      const model = heightfieldModel(input.shape);
      const steps = 24;
      let inside = 0;
      for (let j = 0; j < steps; j++)
        for (let i = 0; i < steps; i++)
          if (
            model.height(((i + 0.5) / steps) * sx, ((j + 0.5) / steps) * sy) >=
            z * (sz / Math.max(orientation.buildHeightMm, 1e-6))
          )
            inside++;
      area = (inside / (steps * steps)) * sx * sy;
    }
    layers.push({ zMm: z, contourCount: area > 0 ? 1 : 0, areaMm2: area });
  }

  // Support pillars under overhanging samples (grid-snapped, capped).
  const supportPillars: AdditiveBuildResult['supportPillars'] = [];
  if (machine.supportsRequired && supportVolume > 0) {
    const samples = shapeSamples(input.shape);
    const centre: Vec3 = [sx / 2, sy / 2, sz / 2];
    const supportCos = Math.cos(((input.supportAngleDeg ?? 45) * Math.PI) / 180);
    const rotated = samples.map((sample) => ({
      p: rotate(
        [sample.p[0] - centre[0], sample.p[1] - centre[1], sample.p[2] - centre[2]],
        orientation.rotateXDeg,
        orientation.rotateYDeg,
      ),
      n: rotate(sample.n, orientation.rotateXDeg, orientation.rotateYDeg),
    }));
    const minZ = Math.min(...rotated.map((s) => s.p[2]));
    const seen = new Set<string>();
    for (const sample of rotated) {
      if (sample.n[2] >= -supportCos || sample.p[2] - minZ <= 0.5) continue;
      const key = `${Math.round(sample.p[0] / 4)},${Math.round(sample.p[1] / 4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      supportPillars.push({ x: sample.p[0], y: sample.p[1], heightMm: sample.p[2] - minZ });
      if (supportPillars.length >= 500) break;
    }
  }

  const material =
    machine.materials.find((entry) => entry.id === input.materialId) ?? machine.materials[0];
  const massGrams = ((partVolume + supportVolume) / 1000) * material.densityGPerCm3;
  const estimatedHours =
    (partVolume + supportVolume) / 1000 / machine.buildRateCm3PerHour +
    (machine.process === 'fff' ? 0 : layerCount * 0.004);

  const partMesh = shapeMesh(input.shape);
  const supportMesh = { vertices: [] as Vec3[], triangles: [] as Array<[number, number, number]> };
  for (const pillar of supportPillars.slice(0, 200)) {
    const half = 0.8;
    const base = supportMesh.vertices.length;
    const corners: Vec3[] = [
      [pillar.x - half, pillar.y - half, 0],
      [pillar.x + half, pillar.y - half, 0],
      [pillar.x + half, pillar.y + half, 0],
      [pillar.x - half, pillar.y + half, 0],
      [pillar.x - half, pillar.y - half, pillar.heightMm],
      [pillar.x + half, pillar.y - half, pillar.heightMm],
      [pillar.x + half, pillar.y + half, pillar.heightMm],
      [pillar.x - half, pillar.y + half, pillar.heightMm],
    ];
    supportMesh.vertices.push(...corners);
    const faces: Array<[number, number, number]> = [
      [0, 1, 2],
      [0, 2, 3],
      [4, 6, 5],
      [4, 7, 6],
      [0, 4, 5],
      [0, 5, 1],
      [1, 5, 6],
      [1, 6, 2],
      [2, 6, 7],
      [2, 7, 3],
      [3, 7, 4],
      [3, 4, 0],
    ];
    for (const face of faces)
      supportMesh.triangles.push([base + face[0], base + face[1], base + face[2]]);
  }
  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">Dockflow additive build</metadata>
<metadata name="Machine">${xmlEscape(machine.name)}</metadata>
<metadata name="Material">${xmlEscape(material.name)}</metadata>
<metadata name="LayerHeight">${layerHeight}</metadata>
<resources>
${meshObjectXml(1, 'part', partMesh)}
${supportMesh.triangles.length > 0 ? meshObjectXml(2, 'supports', supportMesh) : ''}
</resources>
<build><item objectid="1"/>${supportMesh.triangles.length > 0 ? '<item objectid="2"/>' : ''}</build>
</model>`;
  const threeMfParts: Record<string, string> = {
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    '3D/3dmodel.model': modelXml,
  };

  return {
    machine,
    orientation,
    candidates,
    layerHeightMm: layerHeight,
    layerCount,
    layers,
    supportPillars,
    partVolumeMm3: partVolume,
    supportVolumeMm3: supportVolume,
    materialId: material.id,
    massGrams,
    estimatedHours,
    warnings,
    threeMfParts,
  };
}

// --- cutting ---------------------------------------------------------------

export type CuttingProcess = 'laser' | 'plasma' | 'waterjet';

export const CUTTING_PROCESSES: Record<
  CuttingProcess,
  { name: string; kerfMm: number; pierceSeconds: number; powerLabel: string }
> = {
  laser: { name: 'Laser', kerfMm: 0.15, pierceSeconds: 0.4, powerLabel: 'power %' },
  plasma: { name: 'Plasma', kerfMm: 1.2, pierceSeconds: 1.2, powerLabel: 'amps' },
  waterjet: { name: 'Waterjet', kerfMm: 0.8, pierceSeconds: 3, powerLabel: 'pressure bar' },
};

/** Cut speed (mm/min) + power setting by process/material/thickness. */
export function cuttingParameters(
  process: CuttingProcess,
  materialId: string,
  thicknessMm: number,
): { speedMmMin: number; power: number; kerfMm: number; pierceSeconds: number } {
  const t = clamp(thicknessMm, 0.1, 100);
  const id = materialId.toLowerCase();
  const materialFactor =
    id.includes('aluminium') || id.includes('aluminum')
      ? 0.8
      : id.includes('stainless')
        ? 0.65
        : id.includes('wood') || id.includes('mdf') || id.includes('acrylic') || id.includes('abs')
          ? 1.6
          : 1;
  const base = CUTTING_PROCESSES[process];
  if (process === 'laser')
    return {
      speedMmMin: Math.round((9000 / (t + 1)) * materialFactor),
      power: Math.round(clamp(30 + t * 9, 10, 100)),
      kerfMm: base.kerfMm + t * 0.01,
      pierceSeconds: base.pierceSeconds + t * 0.15,
    };
  if (process === 'plasma')
    return {
      speedMmMin: Math.round((5200 / (t + 2)) * materialFactor),
      power: Math.round(clamp(25 + t * 7, 20, 200)),
      kerfMm: base.kerfMm + t * 0.04,
      pierceSeconds: base.pierceSeconds + t * 0.2,
    };
  return {
    speedMmMin: Math.round((1400 / (t + 2)) * materialFactor),
    power: Math.round(clamp(2500 + t * 60, 1000, 6200)),
    kerfMm: base.kerfMm + t * 0.01,
    pierceSeconds: base.pierceSeconds + t * 0.8,
  };
}

export interface CuttingResult {
  process: CuttingProcess;
  speedMmMin: number;
  power: number;
  kerfMm: number;
  moves: CadCamMove[];
  piercePoints: Pt[];
  cutLengthMm: number;
  timeSeconds: number;
  gcode: string;
  warnings: string[];
}

export function cuttingToolpath(input: {
  process: CuttingProcess;
  materialId: string;
  thicknessMm: number;
  profiles: Array<{ geometry: CadCamGeometry; hole?: boolean | undefined }>;
}): CuttingResult {
  const params = cuttingParameters(input.process, input.materialId, input.thicknessMm);
  const warnings: string[] = [];
  const contours: Pt[][] = [];
  for (const profile of input.profiles) {
    const bounds = geometryBounds(profile.geometry, { min: [0, 0, 0], max: [100, 100, 1] });
    let polygon: Pt[];
    if (profile.geometry.kind === 'polygon') polygon = profile.geometry.points;
    else if (profile.geometry.kind === 'circle') {
      polygon = Array.from({ length: 72 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        return [
          (profile.geometry as { cx: number }).cx +
            Math.cos(a) * (profile.geometry as { radius: number }).radius,
          (profile.geometry as { cy: number }).cy +
            Math.sin(a) * (profile.geometry as { radius: number }).radius,
        ] as Pt;
      });
    } else if (profile.geometry.kind === 'polyline') polygon = profile.geometry.points;
    else
      polygon = [
        [bounds.minX, bounds.minY],
        [bounds.maxX, bounds.minY],
        [bounds.maxX, bounds.maxY],
        [bounds.minX, bounds.maxY],
      ];
    // Kerf compensation: outer profiles grow by kerf/2, holes shrink.
    const compensated =
      profile.geometry.kind === 'polyline'
        ? polygon
        : offsetPolygon(polygon, (profile.hole ? -1 : 1) * (params.kerfMm / 2));
    if (!compensated) {
      warnings.push('kerf compensation collapsed a profile (smaller than the kerf)');
      continue;
    }
    contours.push(compensated);
  }
  // Nearest-neighbour cut order from the origin; holes before outers
  // is the caller's ordering choice, preserved within equal distance.
  const ordered: Pt[][] = [];
  const remaining = [...contours];
  let cursor: Pt = [0, 0];
  while (remaining.length > 0) {
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    remaining.forEach((contour, i) => {
      const d = Math.hypot(contour[0][0] - cursor[0], contour[0][1] - cursor[1]);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    const [contour] = remaining.splice(best, 1);
    ordered.push(contour);
    cursor = contour[0];
  }

  const moves: CadCamMove[] = [];
  const piercePoints: Pt[] = [];
  let cutLength = 0;
  const lines: string[] = [
    `; ${CUTTING_PROCESSES[input.process].name} cut, kerf ${params.kerfMm.toFixed(2)}mm, ${params.speedMmMin} mm/min`,
    'G21 G90',
  ];
  for (const contour of ordered) {
    const [sx, sy] = contour[0];
    // Lead-in from a pierce point offset toward the centroid.
    const cx = contour.reduce((sum, p) => sum + p[0], 0) / contour.length;
    const cy = contour.reduce((sum, p) => sum + p[1], 0) / contour.length;
    const lead = Math.min(3, Math.hypot(cx - sx, cy - sy) / 2);
    const dirLen = Math.hypot(cx - sx, cy - sy) || 1;
    const pierce: Pt = [sx + ((cx - sx) / dirLen) * lead, sy + ((cy - sy) / dirLen) * lead];
    piercePoints.push(pierce);
    moves.push({ type: 'rapid', x: pierce[0], y: pierce[1], z: 5 });
    moves.push({ type: 'plunge', x: pierce[0], y: pierce[1], z: 0, feedMmMin: params.speedMmMin });
    lines.push(`G0 X${pierce[0].toFixed(3)} Y${pierce[1].toFixed(3)}`);
    lines.push(`M3 S${params.power} ; pierce ${CUTTING_PROCESSES[input.process].pierceSeconds}s`);
    let previous: Pt = pierce;
    for (const point of [...contour, contour[0]]) {
      cutLength += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      moves.push({ type: 'feed', x: point[0], y: point[1], z: 0, feedMmMin: params.speedMmMin });
      lines.push(`G1 X${point[0].toFixed(3)} Y${point[1].toFixed(3)} F${params.speedMmMin}`);
      previous = point;
    }
    lines.push('M5');
    moves.push({ type: 'rapid', x: contour[0][0], y: contour[0][1], z: 5 });
  }
  lines.push('M2');
  const timeSeconds =
    (cutLength / params.speedMmMin) * 60 +
    piercePoints.length *
      (CUTTING_PROCESSES[input.process].pierceSeconds + input.thicknessMm * 0.2);
  return {
    process: input.process,
    speedMmMin: params.speedMmMin,
    power: params.power,
    kerfMm: params.kerfMm,
    moves,
    piercePoints,
    cutLengthMm: cutLength,
    timeSeconds,
    gcode: `${lines.join('\n')}\n`,
    warnings,
  };
}

export interface NestingPart {
  id: string;
  name?: string | undefined;
  widthMm: number;
  heightMm: number;
  quantity?: number | undefined;
  allowRotate?: boolean | undefined;
}

export interface NestingResult {
  sheetWidthMm: number;
  sheetHeightMm: number;
  placements: Array<{
    partId: string;
    sheet: number;
    x: number;
    y: number;
    widthMm: number;
    heightMm: number;
    rotated: boolean;
  }>;
  sheetsUsed: number;
  utilisation: number;
  unplaced: string[];
}

/** Shelf nesting for flat patterns / cutting blanks (multi-sheet). */
export function nestParts(input: {
  parts: NestingPart[];
  sheetWidthMm: number;
  sheetHeightMm: number;
  spacingMm?: number | undefined;
  marginMm?: number | undefined;
}): NestingResult {
  const spacing = clamp(input.spacingMm ?? 3, 0, 100);
  const margin = clamp(input.marginMm ?? 5, 0, 100);
  const usableW = input.sheetWidthMm - margin * 2;
  const usableH = input.sheetHeightMm - margin * 2;
  const expanded = input.parts.flatMap((part) =>
    Array.from({ length: Math.max(1, Math.round(part.quantity ?? 1)) }, () => part),
  );
  const sorted = [...expanded].sort(
    (a, b) => Math.max(b.widthMm, b.heightMm) - Math.max(a.widthMm, a.heightMm),
  );
  const placements: NestingResult['placements'] = [];
  const unplaced: string[] = [];
  let sheet = 0;
  let shelfY = margin;
  let shelfHeight = 0;
  let cursorX = margin;
  for (const part of sorted) {
    const orientations = [{ w: part.widthMm, h: part.heightMm, rotated: false }];
    if (part.allowRotate !== false && part.widthMm !== part.heightMm)
      orientations.push({ w: part.heightMm, h: part.widthMm, rotated: true });
    let placed = false;
    for (let attempt = 0; attempt < 3 && !placed; attempt++) {
      for (const orientation of orientations) {
        if (orientation.w > usableW || orientation.h > usableH) continue;
        if (cursorX + orientation.w > margin + usableW + 1e-9) continue;
        if (shelfY + Math.max(shelfHeight, orientation.h) > margin + usableH + 1e-9) continue;
        placements.push({
          partId: part.id,
          sheet,
          x: cursorX,
          y: shelfY,
          widthMm: orientation.w,
          heightMm: orientation.h,
          rotated: orientation.rotated,
        });
        cursorX += orientation.w + spacing;
        shelfHeight = Math.max(shelfHeight, orientation.h);
        placed = true;
        break;
      }
      if (placed) break;
      if (attempt === 0) {
        // New shelf on the same sheet.
        shelfY += shelfHeight + spacing;
        shelfHeight = 0;
        cursorX = margin;
      } else if (attempt === 1) {
        sheet++;
        shelfY = margin;
        shelfHeight = 0;
        cursorX = margin;
      }
    }
    if (!placed) unplaced.push(part.id);
  }
  const sheetsUsed = placements.length > 0 ? Math.max(...placements.map((p) => p.sheet)) + 1 : 0;
  const placedArea = placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0);
  return {
    sheetWidthMm: input.sheetWidthMm,
    sheetHeightMm: input.sheetHeightMm,
    placements,
    sheetsUsed,
    utilisation:
      sheetsUsed > 0 ? placedArea / (sheetsUsed * input.sheetWidthMm * input.sheetHeightMm) : 0,
    unplaced,
  };
}

// --- inspection ------------------------------------------------------------

export interface InspectionResult {
  pointCount: number;
  meanDeviationMm: number;
  rmsDeviationMm: number;
  maxDeviationMm: number;
  withinToleranceFraction: number;
  pass: boolean;
  worst: Array<{ point: Vec3; deviationMm: number }>;
}

export function inspectionDeviation(input: {
  surface: CadCamSurface;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  baseZMm: number;
  measuredPoints: Vec3[];
  toleranceMm?: number | undefined;
}): InspectionResult {
  const tolerance = clamp(input.toleranceMm ?? 0.1, 0.001, 10);
  const op = {
    id: 'inspection',
    name: 'inspection',
    kind: 'parallel-finishing',
    toolId: '',
    geometry: {
      kind: 'rect',
      x: input.bounds.minX,
      y: input.bounds.minY,
      width: input.bounds.maxX - input.bounds.minX,
      height: input.bounds.maxY - input.bounds.minY,
    },
    depthMm: 1,
    surface: { ...input.surface, baseZMm: input.baseZMm },
  } as CadCamOperation;
  const model = new CamSurfaceModel(op, {
    setup: {} as never,
    stock: {
      min: [input.bounds.minX, input.bounds.minY, input.baseZMm],
      max: [input.bounds.maxX, input.bounds.maxY, input.baseZMm + 10],
    },
    machineAxes: 3,
    tool: {} as never,
    topZ: input.baseZMm + 1,
    depth: 1,
    stepover: 1,
    stepdown: 1,
    feed: 1,
    plungeFeed: 1,
    safeZ: input.baseZMm + 5,
    leave: 0,
  });
  const deviations = input.measuredPoints.map((point) => ({
    point,
    deviationMm: point[2] - model.height(point[0], point[1]),
  }));
  const count = deviations.length;
  const mean = count ? deviations.reduce((sum, d) => sum + d.deviationMm, 0) / count : 0;
  const rms = count
    ? Math.sqrt(deviations.reduce((sum, d) => sum + d.deviationMm ** 2, 0) / count)
    : 0;
  const within = deviations.filter((d) => Math.abs(d.deviationMm) <= tolerance).length;
  return {
    pointCount: count,
    meanDeviationMm: mean,
    rmsDeviationMm: rms,
    maxDeviationMm: count ? Math.max(...deviations.map((d) => Math.abs(d.deviationMm))) : 0,
    withinToleranceFraction: count ? within / count : 0,
    pass: count > 0 && within === count,
    worst: [...deviations]
      .sort((a, b) => Math.abs(b.deviationMm) - Math.abs(a.deviationMm))
      .slice(0, 10),
  };
}

/**
 * In-process stock verification: replay each operation's moves into a
 * heightmap and report remaining/gouge volume against the target
 * surface after every operation.
 */
export function stockVerification(input: {
  result: CadCamResult;
  stockBounds: CadCamBounds;
  surface: CadCamSurface;
  toolDiameterMm?: number | undefined;
}): Array<{
  operationId: string;
  name: string;
  remainingVolumeMm3: number;
  gougeVolumeMm3: number;
  completeFraction: number;
}> {
  const stock = input.stockBounds;
  const sizeX = Math.max(stock.max[0] - stock.min[0], 0.1);
  const sizeY = Math.max(stock.max[1] - stock.min[1], 0.1);
  const cell = clamp(Math.max(sizeX, sizeY) / 60, 0.25, 5);
  const gridX = Math.max(1, Math.ceil(sizeX / cell));
  const gridY = Math.max(1, Math.ceil(sizeY / cell));
  const heights = new Float64Array(gridX * gridY).fill(stock.max[2]);
  const op = {
    id: 'verify',
    name: 'verify',
    kind: 'parallel-finishing',
    toolId: '',
    geometry: { kind: 'rect', x: stock.min[0], y: stock.min[1], width: sizeX, height: sizeY },
    depthMm: stock.max[2] - stock.min[2],
    surface: input.surface,
  } as CadCamOperation;
  const model = new CamSurfaceModel(op, {
    setup: {} as never,
    stock,
    machineAxes: 3,
    tool: {} as never,
    topZ: stock.max[2],
    depth: stock.max[2] - stock.min[2],
    stepover: cell,
    stepdown: cell,
    feed: 1,
    plungeFeed: 1,
    safeZ: stock.max[2] + 5,
    leave: 0,
  });
  const radius = (input.toolDiameterMm ?? 6) / 2;
  const initialRemaining = () => {
    let volume = 0;
    for (let gy = 0; gy < gridY; gy++)
      for (let gx = 0; gx < gridX; gx++) {
        const x = stock.min[0] + (gx + 0.5) * cell;
        const y = stock.min[1] + (gy + 0.5) * cell;
        volume += Math.max(0, stock.max[2] - model.height(x, y)) * cell * cell;
      }
    return volume;
  };
  const initial = Math.max(initialRemaining(), 1e-9);
  const report: ReturnType<typeof stockVerification> = [];
  for (const operation of input.result.operations) {
    for (let i = 1; i < operation.moves.length; i++) {
      const a = operation.moves[i - 1];
      const b = operation.moves[i];
      if (b.type === 'rapid') continue;
      const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const steps = Math.max(1, Math.ceil(dist / (cell / 2)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        const z = a.z + (b.z - a.z) * t;
        const gx0 = Math.max(0, Math.floor((x - radius - stock.min[0]) / cell));
        const gx1 = Math.min(gridX - 1, Math.floor((x + radius - stock.min[0]) / cell));
        const gy0 = Math.max(0, Math.floor((y - radius - stock.min[1]) / cell));
        const gy1 = Math.min(gridY - 1, Math.floor((y + radius - stock.min[1]) / cell));
        for (let gy = gy0; gy <= gy1; gy++)
          for (let gx = gx0; gx <= gx1; gx++) {
            const cx = stock.min[0] + (gx + 0.5) * cell;
            const cy = stock.min[1] + (gy + 0.5) * cell;
            if (Math.hypot(cx - x, cy - y) <= radius) {
              const idx = gy * gridX + gx;
              if (z < heights[idx]) heights[idx] = z;
            }
          }
      }
    }
    let remaining = 0;
    let gouge = 0;
    for (let gy = 0; gy < gridY; gy++)
      for (let gx = 0; gx < gridX; gx++) {
        const x = stock.min[0] + (gx + 0.5) * cell;
        const y = stock.min[1] + (gy + 0.5) * cell;
        const target = model.height(x, y);
        const height = heights[gy * gridX + gx];
        remaining += Math.max(0, height - target) * cell * cell;
        gouge += Math.max(0, target - height) * cell * cell;
      }
    report.push({
      operationId: operation.operationId,
      name: operation.name,
      remainingVolumeMm3: remaining,
      gougeVolumeMm3: gouge,
      completeFraction: clamp(1 - remaining / initial, 0, 1),
    });
  }
  return report;
}

export { pointInPolygon };
