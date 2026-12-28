/** Part 1 of 2 — split from ../simulation.ts; entry re-exports all parts. */
import type {
  CadPhysicalMaterial,
  CadSimulationSelector,
  CadSimulationStudy,
} from '../../cad-types';

export const SIMULATION_STUDY_TYPES = [
  'static',
  'nonlinear',
  'modal',
  'thermal',
  'thermal-transient',
  'thermal-stress',
  'buckling',
  'fatigue',
  'shape-optimisation',
] as const;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

export function normalizeStudy(study: CadSimulationStudy): CadSimulationStudy {
  return {
    ...study,
    divisions: Math.round(clamp(study.divisions ?? 8, 2, 14)),
    loads: (study.loads ?? []).slice(0, 100),
    constraints: (study.constraints ?? []).slice(0, 100),
    contacts: (study.contacts ?? []).slice(0, 50),
    connectors: (study.connectors ?? []).slice(0, 50),
    ambientC: clamp(study.ambientC ?? 20, -273, 2000),
    timeSteps: Math.round(clamp(study.timeSteps ?? 10, 1, 100)),
    durationS: clamp(study.durationS ?? 60, 0.001, 1e7),
    cycles: clamp(study.cycles ?? 1e6, 1, 1e12),
    massTargetFraction: clamp(study.massTargetFraction ?? 0.7, 0.05, 1),
  };
}

/** Point-in-closed-triangle-mesh by +X ray parity. */
export function pointInMesh(
  point: [number, number, number],
  positions: number[],
  indices: number[],
): boolean {
  // Deterministic jitter so rays through shared triangle edges/diagonals
  // do not double- or zero-count (symmetric element centres hit them).
  const py = point[1] + 1e-7 * (1 + Math.abs(point[1]));
  const pz = point[2] + 3e-7 * (1 + Math.abs(point[2]));
  let crossings = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = (indices[t] ?? 0) * 3;
    const b = (indices[t + 1] ?? 0) * 3;
    const c = (indices[t + 2] ?? 0) * 3;
    const ay = positions[a + 1] ?? 0;
    const az = positions[a + 2] ?? 0;
    const by = positions[b + 1] ?? 0;
    const bz = positions[b + 2] ?? 0;
    const cy = positions[c + 1] ?? 0;
    const cz = positions[c + 2] ?? 0;
    const det = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
    if (Math.abs(det) < 1e-14) continue;
    const u = ((py - ay) * (cz - az) - (cy - ay) * (pz - az)) / det;
    const v = ((by - ay) * (pz - az) - (py - ay) * (bz - az)) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const x =
      (positions[a] ?? 0) +
      u * ((positions[b] ?? 0) - (positions[a] ?? 0)) +
      v * ((positions[c] ?? 0) - (positions[a] ?? 0));
    if (x > point[0]) crossings++;
  }
  return crossings % 2 === 1;
}

export interface Grid {
  nx: number;
  ny: number;
  nz: number;
  min: [number, number, number];
  size: [number, number, number];
  elements: number[][]; // 8 node ids each
  nodePos: Float64Array; // active nodes only, xyz
  nodeId: Int32Array; // grid index -> active id or -1
  elementCentres: Array<[number, number, number]>;
}

export function buildGrid(
  mesh: { positions: number[]; indices: number[] },
  divisions: number,
): Grid {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a] ?? 0, mesh.positions[i + a] ?? 0);
      max[a] = Math.max(max[a] ?? 0, mesh.positions[i + a] ?? 0);
    }
  }
  const extent = max.map((v, a) => Math.max(v - (min[a] ?? 0), 1e-6)) as [number, number, number];
  const longest = Math.max(...extent);
  const counts = extent.map((e) => Math.max(2, Math.round((divisions * e) / longest))) as [
    number,
    number,
    number,
  ];
  const [nx, ny, nz] = counts;
  const size: [number, number, number] = [extent[0] / nx, extent[1] / ny, extent[2] / nz];
  const nodeId = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1);
  const gridIndex = (i: number, j: number, k: number) => i + (nx + 1) * (j + (ny + 1) * k);
  const elements: number[][] = [];
  const elementCentres: Array<[number, number, number]> = [];
  const positions: number[] = [];
  const ensureNode = (i: number, j: number, k: number) => {
    const g = gridIndex(i, j, k);
    if ((nodeId[g] ?? 0) < 0) {
      nodeId[g] = positions.length / 3;
      positions.push(min[0] + i * size[0], min[1] + j * size[1], min[2] + k * size[2]);
    }
    return nodeId[g] ?? 0;
  };
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const centre: [number, number, number] = [
          min[0] + (i + 0.5) * size[0],
          min[1] + (j + 0.5) * size[1],
          min[2] + (k + 0.5) * size[2],
        ];
        if (!pointInMesh(centre, mesh.positions, mesh.indices)) continue;
        const nodes: number[] = [];
        for (const [di, dj, dk] of CORNERS) nodes.push(ensureNode(i + di, j + dj, k + dk));
        elements.push(nodes);
        elementCentres.push(centre);
      }
  if (elements.length === 0)
    throw new Error('simulation mesh is empty: no element centre inside the body');
  return {
    nx,
    ny,
    nz,
    min,
    size,
    elements,
    elementCentres,
    nodePos: Float64Array.from(positions),
    nodeId,
  };
}

export const CORNERS: Array<[number, number, number]> = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];
export const SIGNS: Array<[number, number, number]> = CORNERS.map(([i, j, k]) => [
  i ? 1 : -1,
  j ? 1 : -1,
  k ? 1 : -1,
]);

/** Hex-8 element stiffness (24×24) for a rectangular element, 2×2×2 Gauss. */
export function elementStiffness(
  size: [number, number, number],
  eMpa: number,
  nu: number,
): Float64Array {
  const lambda = (eMpa * nu) / ((1 + nu) * (1 - 2 * nu));
  const mu = eMpa / (2 * (1 + nu));
  const D = new Float64Array(36);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) D[i * 6 + j] = lambda + (i === j ? 2 * mu : 0);
  for (let i = 3; i < 6; i++) D[i * 6 + i] = mu;
  const ke = new Float64Array(24 * 24);
  const g = 1 / Math.sqrt(3);
  for (const gx of [-g, g])
    for (const gy of [-g, g])
      for (const gz of [-g, g]) {
        const B = strainMatrix([gx, gy, gz], size);
        const detJ = (size[0] * size[1] * size[2]) / 8;
        // ke += B^T D B detJ
        const Db = new Float64Array(6 * 24);
        for (let r = 0; r < 6; r++)
          for (let c = 0; c < 24; c++) {
            let s = 0;
            for (let m = 0; m < 6; m++) s += (D[r * 6 + m] ?? 0) * (B[m * 24 + c] ?? 0);
            Db[r * 24 + c] = s;
          }
        for (let r = 0; r < 24; r++)
          for (let c = 0; c < 24; c++) {
            let s = 0;
            for (let m = 0; m < 6; m++) s += (B[m * 24 + r] ?? 0) * (Db[m * 24 + c] ?? 0);
            ke[r * 24 + c] = (ke[r * 24 + c] ?? 0) + s * detJ;
          }
      }
  return ke;
}

export function shapeDerivatives(
  xi: number[],
  size: [number, number, number],
): Array<[number, number, number]> {
  // dN/dx per node: [8][3]
  return SIGNS.map(([sx, sy, sz]) => [
    (sx * (1 + sy * (xi[1] ?? 0)) * (1 + sz * (xi[2] ?? 0))) / 4 / size[0],
    ((1 + sx * (xi[0] ?? 0)) * sy * (1 + sz * (xi[2] ?? 0))) / 4 / size[1],
    ((1 + sx * (xi[0] ?? 0)) * (1 + sy * (xi[1] ?? 0)) * sz) / 4 / size[2],
  ]);
}

export function strainMatrix(xi: number[], size: [number, number, number]): Float64Array {
  const dN = shapeDerivatives(xi, size);
  const B = new Float64Array(6 * 24);
  for (let n = 0; n < 8; n++) {
    const [dx, dy, dz] = dN[n]!;
    const c = n * 3;
    B[0 * 24 + c] = dx;
    B[1 * 24 + c + 1] = dy;
    B[2 * 24 + c + 2] = dz;
    B[3 * 24 + c] = dy;
    B[3 * 24 + c + 1] = dx;
    B[4 * 24 + c + 1] = dz;
    B[4 * 24 + c + 2] = dy;
    B[5 * 24 + c] = dz;
    B[5 * 24 + c + 2] = dx;
  }
  return B;
}

export interface LinearSystem {
  matvec: (x: Float64Array, out: Float64Array) => void;
  diag: Float64Array;
  size: number;
}

export function makeSystem(
  grid: Grid,
  ke: Float64Array,
  elementScale: Float64Array,
  springs: Array<{ a: number; b: number; axis: number; stiffness: number }>,
): LinearSystem {
  const dofs = (grid.nodePos.length / 3) * 3;
  const diag = new Float64Array(dofs);
  for (let e = 0; e < grid.elements.length; e++) {
    const nodes = grid.elements[e]!;
    for (let n = 0; n < 8; n++)
      for (let a = 0; a < 3; a++)
        diag[(nodes[n] ?? 0) * 3 + a] =
          (diag[(nodes[n] ?? 0) * 3 + a] ?? 0) +
          (elementScale[e] ?? 0) * (ke[(n * 3 + a) * 24 + n * 3 + a] ?? 0);
  }
  for (const s of springs) {
    diag[s.a * 3 + s.axis] = (diag[s.a * 3 + s.axis] ?? 0) + s.stiffness;
    if (s.b >= 0) diag[s.b * 3 + s.axis] = (diag[s.b * 3 + s.axis] ?? 0) + s.stiffness;
  }
  const matvec = (x: Float64Array, out: Float64Array) => {
    out.fill(0);
    const local = new Float64Array(24);
    const result = new Float64Array(24);
    for (let e = 0; e < grid.elements.length; e++) {
      const nodes = grid.elements[e]!;
      for (let n = 0; n < 8; n++)
        for (let a = 0; a < 3; a++) local[n * 3 + a] = x[(nodes[n] ?? 0) * 3 + a] ?? 0;
      result.fill(0);
      const scale = elementScale[e] ?? 0;
      for (let r = 0; r < 24; r++) {
        let s = 0;
        const row = r * 24;
        for (let c = 0; c < 24; c++) s += (ke[row + c] ?? 0) * (local[c] ?? 0);
        result[r] = s * scale;
      }
      for (let n = 0; n < 8; n++)
        for (let a = 0; a < 3; a++)
          out[(nodes[n] ?? 0) * 3 + a] =
            (out[(nodes[n] ?? 0) * 3 + a] ?? 0) + (result[n * 3 + a] ?? 0);
    }
    for (const s of springs) {
      const da = x[s.a * 3 + s.axis] ?? 0;
      const db = s.b >= 0 ? (x[s.b * 3 + s.axis] ?? 0) : 0;
      out[s.a * 3 + s.axis] = (out[s.a * 3 + s.axis] ?? 0) + s.stiffness * (da - db);
      if (s.b >= 0) out[s.b * 3 + s.axis] = (out[s.b * 3 + s.axis] ?? 0) + s.stiffness * (db - da);
    }
  };
  return { matvec, diag, size: dofs };
}

/** Preconditioned CG with fixed DOFs eliminated (values prescribed). */
export function solveCg(
  system: LinearSystem,
  rhs: Float64Array,
  fixed: Map<number, number>,
  initial?: Float64Array | undefined,
): { x: Float64Array; iterations: number; residual: number } {
  const n = system.size;
  const x = initial ? Float64Array.from(initial) : new Float64Array(n);
  for (const [dof, value] of fixed) x[dof] = value;
  const ax = new Float64Array(n);
  system.matvec(x, ax);
  const r = new Float64Array(n);
  const z = new Float64Array(n);
  const p = new Float64Array(n);
  let rz = 0;
  for (let i = 0; i < n; i++) {
    r[i] = fixed.has(i) ? 0 : (rhs[i] ?? 0) - (ax[i] ?? 0);
    z[i] = (r[i] ?? 0) / (Math.abs(system.diag[i] ?? 0) > 0 ? (system.diag[i] ?? 0) : 1);
    p[i] = z[i] ?? 0;
    rz += (r[i] ?? 0) * (z[i] ?? 0);
  }
  const rhsNorm = Math.sqrt(rhs.reduce((s, v) => s + v * v, 0)) || 1;
  let iterations = 0;
  let residual = Math.sqrt(r.reduce((s, v) => s + v * v, 0)) / rhsNorm;
  const ap = new Float64Array(n);
  while (residual > 1e-8 && iterations < 4000) {
    system.matvec(p, ap);
    let pap = 0;
    for (let i = 0; i < n; i++) if (!fixed.has(i)) pap += (p[i] ?? 0) * (ap[i] ?? 0);
    if (Math.abs(pap) < 1e-300) break;
    const alpha = rz / pap;
    for (let i = 0; i < n; i++) {
      if (fixed.has(i)) continue;
      x[i] = (x[i] ?? 0) + alpha * (p[i] ?? 0);
      r[i] = (r[i] ?? 0) - alpha * (ap[i] ?? 0);
    }
    residual = Math.sqrt(r.reduce((s, v) => s + v * v, 0)) / rhsNorm;
    let rzNew = 0;
    for (let i = 0; i < n; i++) {
      z[i] = fixed.has(i)
        ? 0
        : (r[i] ?? 0) / (Math.abs(system.diag[i] ?? 0) > 0 ? (system.diag[i] ?? 0) : 1);
      rzNew += (r[i] ?? 0) * (z[i] ?? 0);
    }
    const beta = rz !== 0 ? rzNew / rz : 0;
    for (let i = 0; i < n; i++) p[i] = fixed.has(i) ? 0 : (z[i] ?? 0) + beta * (p[i] ?? 0);
    rz = rzNew;
    iterations++;
  }
  return { x, iterations, residual };
}

export function selectNodes(grid: Grid, selector: CadSimulationSelector): number[] {
  const nodes: number[] = [];
  const count = grid.nodePos.length / 3;
  const max: [number, number, number] = [
    grid.min[0] + grid.nx * grid.size[0],
    grid.min[1] + grid.ny * grid.size[1],
    grid.min[2] + grid.nz * grid.size[2],
  ];
  for (let n = 0; n < count; n++) {
    const p = [grid.nodePos[n * 3], grid.nodePos[n * 3 + 1], grid.nodePos[n * 3 + 2]];
    let match = false;
    if (selector.kind === 'face') {
      const axis = selector.axis ?? 0;
      const target = (selector.side === 'max' ? max[axis] : grid.min[axis]) ?? 0;
      match = Math.abs((p[axis] ?? 0) - target) < (grid.size[axis] ?? 0) * 0.51;
    } else if (selector.kind === 'sphere') {
      const c = selector.centre ?? [0, 0, 0];
      const r = selector.radius ?? Math.max(...grid.size) * 1.5;
      match = Math.hypot((p[0] ?? 0) - c[0], (p[1] ?? 0) - c[1], (p[2] ?? 0) - c[2]) <= r;
    } else {
      match = true;
    }
    if (match) nodes.push(n);
  }
  return nodes;
}

export function elementStress(
  grid: Grid,
  displacement: Float64Array,
  eMpa: number,
  nu: number,
  thermalStrain = 0,
): Array<{
  stress: number[];
  strain: number[];
  vonMises: number;
  principal: [number, number, number];
}> {
  const lambda = (eMpa * nu) / ((1 + nu) * (1 - 2 * nu));
  const mu = eMpa / (2 * (1 + nu));
  const g = 1 / Math.sqrt(3);
  const gaussPoints: number[][] = [];
  for (const gx of [-g, g])
    for (const gy of [-g, g]) for (const gz of [-g, g]) gaussPoints.push([gx, gy, gz]);
  const matrices = gaussPoints.map((point) => strainMatrix(point, grid.size));
  return grid.elements.map((nodes) => {
    const local = new Float64Array(24);
    for (let n = 0; n < 8; n++)
      for (let a = 0; a < 3; a++) local[n * 3 + a] = displacement[(nodes[n] ?? 0) * 3 + a] ?? 0;
    // Worst Gauss point wins: centre sampling misses bending peaks.
    let worst: {
      stress: [number, number, number, number, number, number];
      strain: number[];
      vonMises: number;
    } | null = null;
    for (const B of matrices) {
      const strain = new Array(6).fill(0);
      for (let r = 0; r < 6; r++)
        for (let c = 0; c < 24; c++) strain[r] += (B[r * 24 + c] ?? 0) * (local[c] ?? 0);
      const mech = strain.map((v, i) => v - (i < 3 ? thermalStrain : 0));
      const trace = (mech[0] ?? 0) + (mech[1] ?? 0) + (mech[2] ?? 0);
      const stress: [number, number, number, number, number, number] = [
        lambda * trace + 2 * mu * (mech[0] ?? 0),
        lambda * trace + 2 * mu * (mech[1] ?? 0),
        lambda * trace + 2 * mu * (mech[2] ?? 0),
        mu * (mech[3] ?? 0),
        mu * (mech[4] ?? 0),
        mu * (mech[5] ?? 0),
      ];
      const [sx, sy, sz, txy, tyz, txz] = stress;
      const vonMises = Math.sqrt(
        0.5 * ((sx - sy) ** 2 + (sy - sz) ** 2 + (sz - sx) ** 2) +
          3 * (txy ** 2 + tyz ** 2 + txz ** 2),
      );
      if (!worst || vonMises > worst.vonMises) worst = { stress, strain, vonMises };
    }
    const result = worst as {
      stress: [number, number, number, number, number, number];
      strain: number[];
      vonMises: number;
    };
    return { ...result, principal: principalStresses(result.stress) };
  });
}

export function principalStresses(
  s: [number, number, number, number, number, number],
): [number, number, number] {
  const [sx, sy, sz, txy, tyz, txz] = s;
  const i1 = sx + sy + sz;
  const i2 = sx * sy + sy * sz + sz * sx - txy ** 2 - tyz ** 2 - txz ** 2;
  const i3 = sx * sy * sz + 2 * txy * tyz * txz - sx * tyz ** 2 - sy * txz ** 2 - sz * txy ** 2;
  // Trigonometric solution of the characteristic cubic.
  const p = i1 ** 2 / 3 - i2;
  if (p <= 0) return [i1 / 3, i1 / 3, i1 / 3];
  const q = (2 * i1 ** 3) / 27 - (i1 * i2) / 3 + i3;
  const phi = Math.acos(clamp(((3 * q) / (2 * p)) * Math.sqrt(3 / p), -1, 1)) / 3;
  const r = 2 * Math.sqrt(p / 3);
  const values: [number, number, number] = [
    i1 / 3 + r * Math.cos(phi),
    i1 / 3 + r * Math.cos(phi - (2 * Math.PI) / 3),
    i1 / 3 + r * Math.cos(phi - (4 * Math.PI) / 3),
  ];
  return values.sort((a, b) => b - a) as [number, number, number];
}

/** Basquin S-N life estimate; endurance limit at 0.5·UTS. */
export function fatigueLifeCycles(stressAmplitudeMpa: number, ultimateMpa: number): number {
  if (stressAmplitudeMpa <= 0) return Infinity;
  if (stressAmplitudeMpa <= 0.5 * ultimateMpa) return Infinity;
  const sigmaF = 1.5 * ultimateMpa;
  const b = -0.09;
  return 0.5 * (stressAmplitudeMpa / sigmaF) ** (1 / b);
}

export function applyLoads(
  grid: Grid,
  study: CadSimulationStudy,
  material: CadPhysicalMaterial,
  rhs: Float64Array,
): void {
  const elementVolume = grid.size[0] * grid.size[1] * grid.size[2];
  for (const load of study.loads ?? []) {
    const nodes = selectNodes(grid, load.selector);
    if (nodes.length === 0) continue;
    const vector = load.vector ?? [0, 0, 0];
    if (load.kind === 'force' || load.kind === 'remote-force' || load.kind === 'bearing') {
      // Bearing load distributes with a cosine profile over the face.
      const weights = nodes.map((n) => {
        if (load.kind !== 'bearing') return 1;
        const axis = load.selector.axis ?? 0;
        const centre =
          (grid.min[axis] ?? 0) +
          ((axis === 0 ? grid.nx : axis === 1 ? grid.ny : grid.nz) * (grid.size[axis] ?? 0)) / 2;
        return Math.max(
          0.05,
          1 - Math.abs((grid.nodePos[n * 3 + axis] ?? 0) - centre) / ((grid.size[axis] ?? 0) * 4),
        );
      });
      const total = weights.reduce((s, v) => s + v, 0);
      nodes.forEach((n, i) => {
        for (let a = 0; a < 3; a++)
          rhs[n * 3 + a] = (rhs[n * 3 + a] ?? 0) + ((vector[a] ?? 0) * (weights[i] ?? 0)) / total;
      });
    } else if (load.kind === 'pressure') {
      const axis = load.selector.axis ?? 2;
      const sign = load.selector.side === 'max' ? -1 : 1;
      const faceArea =
        (grid.size[(axis + 1) % 3] ?? 0) *
        (grid.size[(axis + 2) % 3] ?? 0) *
        (axis === 0 ? grid.ny * grid.nz : axis === 1 ? grid.nx * grid.nz : grid.nx * grid.ny);
      const force = (load.magnitude ?? 0) * faceArea * sign;
      for (const n of nodes) rhs[n * 3 + axis] = (rhs[n * 3 + axis] ?? 0) + force / nodes.length;
    } else if (load.kind === 'moment') {
      const centre = [0, 1, 2].map(
        (a) => nodes.reduce((s, n) => s + (grid.nodePos[n * 3 + a] ?? 0), 0) / nodes.length,
      );
      let denom = 0;
      for (const n of nodes) {
        const r = [0, 1, 2].map((a) => (grid.nodePos[n * 3 + a] ?? 0) - (centre[a] ?? 0));
        denom += (r[0] ?? 0) ** 2 + (r[1] ?? 0) ** 2 + (r[2] ?? 0) ** 2;
      }
      if (denom <= 0) continue;
      for (const n of nodes) {
        const r = [0, 1, 2].map((a) => (grid.nodePos[n * 3 + a] ?? 0) - (centre[a] ?? 0));
        // f = (M × r) / Σ|r|² gives Σ r × f = M for the dominant axis.
        const f = [
          (vector[1] * (r[2] ?? 0) - vector[2] * (r[1] ?? 0)) / denom,
          (vector[2] * (r[0] ?? 0) - vector[0] * (r[2] ?? 0)) / denom,
          (vector[0] * (r[1] ?? 0) - vector[1] * (r[0] ?? 0)) / denom,
        ];
        for (let a = 0; a < 3; a++) rhs[n * 3 + a] = (rhs[n * 3 + a] ?? 0) + (f[a] ?? 0);
      }
    } else if (load.kind === 'gravity') {
      const g = load.vector ?? [0, 0, -9.81];
      const massPerElementKg = (material.density * elementVolume) / 1e6;
      for (const element of grid.elements)
        for (const n of element)
          for (let a = 0; a < 3; a++)
            rhs[n * 3 + a] = (rhs[n * 3 + a] ?? 0) + (massPerElementKg * (g[a] ?? 0)) / 8;
    }
  }
}

export function constraintDofs(grid: Grid, study: CadSimulationStudy): Map<number, number> {
  const fixed = new Map<number, number>();
  for (const constraint of study.constraints ?? []) {
    const nodes = selectNodes(grid, constraint.selector);
    for (const n of nodes) {
      if (constraint.kind === 'fixed' || constraint.kind === 'pinned') {
        for (let a = 0; a < 3; a++) fixed.set(n * 3 + a, 0);
      } else if (constraint.kind === 'frictionless') {
        const axis = constraint.selector.axis ?? 2;
        fixed.set(n * 3 + axis, 0);
      } else if (constraint.kind === 'prescribed') {
        const value = constraint.displacement ?? [0, 0, 0];
        for (let a = 0; a < 3; a++) fixed.set(n * 3 + a, value[a] ?? 0);
      }
    }
  }
  // Contacts/connectors as penalty springs are added by the caller;
  // a study with no constraints at all is grounded on the min-X face
  // so the system is never singular, and reported as a warning.
  return fixed;
}

export function connectorSprings(
  grid: Grid,
  study: CadSimulationStudy,
  eMpa: number,
): Array<{ a: number; b: number; axis: number; stiffness: number }> {
  const springs: Array<{ a: number; b: number; axis: number; stiffness: number }> = [];
  const penalty = eMpa * Math.min(...grid.size) * 10;
  const link = (aSel: CadSimulationSelector, bSel: CadSimulationSelector, stiffness: number) => {
    const aNodes = selectNodes(grid, aSel);
    const bNodes = selectNodes(grid, bSel);
    const pairs = Math.min(aNodes.length, bNodes.length);
    for (let i = 0; i < pairs; i++)
      for (let axis = 0; axis < 3; axis++)
        springs.push({
          a: aNodes[i]!,
          b: bNodes[i]!,
          axis,
          stiffness: stiffness / Math.max(pairs, 1),
        });
  };
  for (const contact of study.contacts ?? []) {
    const factor =
      contact.kind === 'bonded'
        ? 1
        : contact.kind === 'shrink-fit'
          ? 2
          : contact.kind === 'sliding'
            ? 0.1
            : 0.01;
    link(contact.a, contact.b, penalty * factor);
  }
  for (const connector of study.connectors ?? []) {
    const stiffness =
      connector.kind === 'spring'
        ? (connector.stiffness ?? 1000)
        : connector.kind === 'rigid-link'
          ? penalty * 10
          : penalty;
    link(connector.a, connector.b, stiffness);
  }
  return springs;
}

export interface SimulationInput {
  mesh: { positions: number[]; indices: number[] };
  study: CadSimulationStudy;
  material: CadPhysicalMaterial;
  /** Per-element stiffness scale (SIMP density^p, parity §12). */
  elementScales?: number[] | undefined;
}
