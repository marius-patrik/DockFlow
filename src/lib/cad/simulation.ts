import type {
  CadDesign,
  CadPhysicalMaterial,
  CadSimulationLoad,
  CadSimulationResult,
  CadSimulationSelector,
  CadSimulationStudy,
} from '../cad-types';
import { bodyMaterial, findMaterial } from './materials';

/**
 * Simulation engine (Fusion parity §11): structured voxel hex-8 FEA
 * over the recomputed body mesh (element occupancy by ray casting),
 * solved server-side so agents via `cad.simulation*` MCP tools get
 * exactly the human's studies. Linear static stress (von Mises,
 * principal, displacement, strain, safety factor, reactions),
 * deformation-plasticity nonlinear iteration, modal frequencies
 * (inverse iteration, lumped mass), steady/transient thermal,
 * thermal stress, initial-stress buckling, S-N fatigue, SIMP-lite
 * shape optimisation densities, mesh quality + convergence.
 * Units: mm, N, MPa (= N/mm²), °C. E is GPa in the material library.
 */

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

const clamp = (value: number, min: number, max: number) =>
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
    const a = indices[t] * 3;
    const b = indices[t + 1] * 3;
    const c = indices[t + 2] * 3;
    const ay = positions[a + 1];
    const az = positions[a + 2];
    const by = positions[b + 1];
    const bz = positions[b + 2];
    const cy = positions[c + 1];
    const cz = positions[c + 2];
    const det = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
    if (Math.abs(det) < 1e-14) continue;
    const u = ((py - ay) * (cz - az) - (cy - ay) * (pz - az)) / det;
    const v = ((by - ay) * (pz - az) - (py - ay) * (bz - az)) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const x = positions[a] + u * (positions[b] - positions[a]) + v * (positions[c] - positions[a]);
    if (x > point[0]) crossings++;
  }
  return crossings % 2 === 1;
}

interface Grid {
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

function buildGrid(mesh: { positions: number[]; indices: number[] }, divisions: number): Grid {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], mesh.positions[i + a]);
      max[a] = Math.max(max[a], mesh.positions[i + a]);
    }
  }
  const extent = max.map((v, a) => Math.max(v - min[a], 1e-6));
  const longest = Math.max(...extent);
  const counts = extent.map((e) => Math.max(2, Math.round((divisions * e) / longest)));
  const [nx, ny, nz] = counts;
  const size: [number, number, number] = [extent[0] / nx, extent[1] / ny, extent[2] / nz];
  const nodeId = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1);
  const gridIndex = (i: number, j: number, k: number) => i + (nx + 1) * (j + (ny + 1) * k);
  const elements: number[][] = [];
  const elementCentres: Array<[number, number, number]> = [];
  const positions: number[] = [];
  const ensureNode = (i: number, j: number, k: number) => {
    const g = gridIndex(i, j, k);
    if (nodeId[g] < 0) {
      nodeId[g] = positions.length / 3;
      positions.push(min[0] + i * size[0], min[1] + j * size[1], min[2] + k * size[2]);
    }
    return nodeId[g];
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

const CORNERS: Array<[number, number, number]> = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];
const SIGNS = CORNERS.map(([i, j, k]) => [i ? 1 : -1, j ? 1 : -1, k ? 1 : -1]);

/** Hex-8 element stiffness (24×24) for a rectangular element, 2×2×2 Gauss. */
function elementStiffness(size: [number, number, number], eMpa: number, nu: number): Float64Array {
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
            for (let m = 0; m < 6; m++) s += D[r * 6 + m] * B[m * 24 + c];
            Db[r * 24 + c] = s;
          }
        for (let r = 0; r < 24; r++)
          for (let c = 0; c < 24; c++) {
            let s = 0;
            for (let m = 0; m < 6; m++) s += B[m * 24 + r] * Db[m * 24 + c];
            ke[r * 24 + c] += s * detJ;
          }
      }
  return ke;
}

function shapeDerivatives(xi: number[], size: [number, number, number]): number[][] {
  // dN/dx per node: [8][3]
  return SIGNS.map(([sx, sy, sz]) => [
    (sx * (1 + sy * xi[1]) * (1 + sz * xi[2])) / 4 / size[0],
    ((1 + sx * xi[0]) * sy * (1 + sz * xi[2])) / 4 / size[1],
    ((1 + sx * xi[0]) * (1 + sy * xi[1]) * sz) / 4 / size[2],
  ]);
}

function strainMatrix(xi: number[], size: [number, number, number]): Float64Array {
  const dN = shapeDerivatives(xi, size);
  const B = new Float64Array(6 * 24);
  for (let n = 0; n < 8; n++) {
    const [dx, dy, dz] = dN[n];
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

interface LinearSystem {
  matvec: (x: Float64Array, out: Float64Array) => void;
  diag: Float64Array;
  size: number;
}

function makeSystem(
  grid: Grid,
  ke: Float64Array,
  elementScale: Float64Array,
  springs: Array<{ a: number; b: number; axis: number; stiffness: number }>,
): LinearSystem {
  const dofs = (grid.nodePos.length / 3) * 3;
  const diag = new Float64Array(dofs);
  for (let e = 0; e < grid.elements.length; e++) {
    const nodes = grid.elements[e];
    for (let n = 0; n < 8; n++)
      for (let a = 0; a < 3; a++)
        diag[nodes[n] * 3 + a] += elementScale[e] * ke[(n * 3 + a) * 24 + n * 3 + a];
  }
  for (const s of springs) {
    diag[s.a * 3 + s.axis] += s.stiffness;
    if (s.b >= 0) diag[s.b * 3 + s.axis] += s.stiffness;
  }
  const matvec = (x: Float64Array, out: Float64Array) => {
    out.fill(0);
    const local = new Float64Array(24);
    const result = new Float64Array(24);
    for (let e = 0; e < grid.elements.length; e++) {
      const nodes = grid.elements[e];
      for (let n = 0; n < 8; n++)
        for (let a = 0; a < 3; a++) local[n * 3 + a] = x[nodes[n] * 3 + a];
      result.fill(0);
      const scale = elementScale[e];
      for (let r = 0; r < 24; r++) {
        let s = 0;
        const row = r * 24;
        for (let c = 0; c < 24; c++) s += ke[row + c] * local[c];
        result[r] = s * scale;
      }
      for (let n = 0; n < 8; n++)
        for (let a = 0; a < 3; a++) out[nodes[n] * 3 + a] += result[n * 3 + a];
    }
    for (const s of springs) {
      const da = x[s.a * 3 + s.axis];
      const db = s.b >= 0 ? x[s.b * 3 + s.axis] : 0;
      out[s.a * 3 + s.axis] += s.stiffness * (da - db);
      if (s.b >= 0) out[s.b * 3 + s.axis] += s.stiffness * (db - da);
    }
  };
  return { matvec, diag, size: dofs };
}

/** Preconditioned CG with fixed DOFs eliminated (values prescribed). */
function solveCg(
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
    r[i] = fixed.has(i) ? 0 : rhs[i] - ax[i];
    z[i] = r[i] / (Math.abs(system.diag[i]) > 0 ? system.diag[i] : 1);
    p[i] = z[i];
    rz += r[i] * z[i];
  }
  const rhsNorm = Math.sqrt(rhs.reduce((s, v) => s + v * v, 0)) || 1;
  let iterations = 0;
  let residual = Math.sqrt(r.reduce((s, v) => s + v * v, 0)) / rhsNorm;
  const ap = new Float64Array(n);
  while (residual > 1e-8 && iterations < 4000) {
    system.matvec(p, ap);
    let pap = 0;
    for (let i = 0; i < n; i++) if (!fixed.has(i)) pap += p[i] * ap[i];
    if (Math.abs(pap) < 1e-300) break;
    const alpha = rz / pap;
    for (let i = 0; i < n; i++) {
      if (fixed.has(i)) continue;
      x[i] += alpha * p[i];
      r[i] -= alpha * ap[i];
    }
    residual = Math.sqrt(r.reduce((s, v) => s + v * v, 0)) / rhsNorm;
    let rzNew = 0;
    for (let i = 0; i < n; i++) {
      z[i] = fixed.has(i) ? 0 : r[i] / (Math.abs(system.diag[i]) > 0 ? system.diag[i] : 1);
      rzNew += r[i] * z[i];
    }
    const beta = rz !== 0 ? rzNew / rz : 0;
    for (let i = 0; i < n; i++) p[i] = fixed.has(i) ? 0 : z[i] + beta * p[i];
    rz = rzNew;
    iterations++;
  }
  return { x, iterations, residual };
}

function selectNodes(grid: Grid, selector: CadSimulationSelector): number[] {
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
      const target = selector.side === 'max' ? max[axis] : grid.min[axis];
      match = Math.abs(p[axis] - target) < grid.size[axis] * 0.51;
    } else if (selector.kind === 'sphere') {
      const c = selector.centre ?? [0, 0, 0];
      const r = selector.radius ?? Math.max(...grid.size) * 1.5;
      match = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) <= r;
    } else {
      match = true;
    }
    if (match) nodes.push(n);
  }
  return nodes;
}

function elementStress(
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
      for (let a = 0; a < 3; a++) local[n * 3 + a] = displacement[nodes[n] * 3 + a];
    // Worst Gauss point wins: centre sampling misses bending peaks.
    let worst: { stress: number[]; strain: number[]; vonMises: number } | null = null;
    for (const B of matrices) {
      const strain = new Array(6).fill(0);
      for (let r = 0; r < 6; r++)
        for (let c = 0; c < 24; c++) strain[r] += B[r * 24 + c] * local[c];
      const mech = strain.map((v, i) => v - (i < 3 ? thermalStrain : 0));
      const trace = mech[0] + mech[1] + mech[2];
      const stress = [
        lambda * trace + 2 * mu * mech[0],
        lambda * trace + 2 * mu * mech[1],
        lambda * trace + 2 * mu * mech[2],
        mu * mech[3],
        mu * mech[4],
        mu * mech[5],
      ];
      const [sx, sy, sz, txy, tyz, txz] = stress;
      const vonMises = Math.sqrt(
        0.5 * ((sx - sy) ** 2 + (sy - sz) ** 2 + (sz - sx) ** 2) +
          3 * (txy ** 2 + tyz ** 2 + txz ** 2),
      );
      if (!worst || vonMises > worst.vonMises) worst = { stress, strain, vonMises };
    }
    const result = worst as { stress: number[]; strain: number[]; vonMises: number };
    return { ...result, principal: principalStresses(result.stress) };
  });
}

export function principalStresses(s: number[]): [number, number, number] {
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

function applyLoads(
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
          grid.min[axis] +
          ((axis === 0 ? grid.nx : axis === 1 ? grid.ny : grid.nz) * grid.size[axis]) / 2;
        return Math.max(
          0.05,
          1 - Math.abs(grid.nodePos[n * 3 + axis] - centre) / (grid.size[axis] * 4),
        );
      });
      const total = weights.reduce((s, v) => s + v, 0);
      nodes.forEach((n, i) => {
        for (let a = 0; a < 3; a++) rhs[n * 3 + a] += (vector[a] * weights[i]) / total;
      });
    } else if (load.kind === 'pressure') {
      const axis = load.selector.axis ?? 2;
      const sign = load.selector.side === 'max' ? -1 : 1;
      const faceArea =
        grid.size[(axis + 1) % 3] *
        grid.size[(axis + 2) % 3] *
        (axis === 0 ? grid.ny * grid.nz : axis === 1 ? grid.nx * grid.nz : grid.nx * grid.ny);
      const force = (load.magnitude ?? 0) * faceArea * sign;
      for (const n of nodes) rhs[n * 3 + axis] += force / nodes.length;
    } else if (load.kind === 'moment') {
      const centre = [0, 1, 2].map(
        (a) => nodes.reduce((s, n) => s + grid.nodePos[n * 3 + a], 0) / nodes.length,
      );
      let denom = 0;
      for (const n of nodes) {
        const r = [0, 1, 2].map((a) => grid.nodePos[n * 3 + a] - centre[a]);
        denom += r[0] ** 2 + r[1] ** 2 + r[2] ** 2;
      }
      if (denom <= 0) continue;
      for (const n of nodes) {
        const r = [0, 1, 2].map((a) => grid.nodePos[n * 3 + a] - centre[a]);
        // f = (M × r) / Σ|r|² gives Σ r × f = M for the dominant axis.
        const f = [
          (vector[1] * r[2] - vector[2] * r[1]) / denom,
          (vector[2] * r[0] - vector[0] * r[2]) / denom,
          (vector[0] * r[1] - vector[1] * r[0]) / denom,
        ];
        for (let a = 0; a < 3; a++) rhs[n * 3 + a] += f[a];
      }
    } else if (load.kind === 'gravity') {
      const g = load.vector ?? [0, 0, -9.81];
      const massPerElementKg = (material.density * elementVolume) / 1e6;
      for (const element of grid.elements)
        for (const n of element)
          for (let a = 0; a < 3; a++) rhs[n * 3 + a] += (massPerElementKg * g[a]) / 8;
    }
  }
}

function constraintDofs(grid: Grid, study: CadSimulationStudy): Map<number, number> {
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
        for (let a = 0; a < 3; a++) fixed.set(n * 3 + a, value[a]);
      }
    }
  }
  // Contacts/connectors as penalty springs are added by the caller;
  // a study with no constraints at all is grounded on the min-X face
  // so the system is never singular, and reported as a warning.
  return fixed;
}

function connectorSprings(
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
          a: aNodes[i],
          b: bNodes[i],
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

/** Solve one study against a recomputed mesh. Pure; server wraps it. */
export function solveSimulation(input: SimulationInput): CadSimulationResult {
  const study = normalizeStudy(input.study);
  const material = input.material;
  const grid = buildGrid(input.mesh, study.divisions ?? 8);
  const eMpa = material.youngsModulus * 1000;
  const nu = clamp(material.poissonRatio, 0, 0.49);
  const warnings: string[] = [];
  const ke = elementStiffness(grid.size, eMpa, nu);
  const elementScale = new Float64Array(grid.elements.length).fill(1);
  input.elementScales?.forEach((scale, e) => {
    if (e < elementScale.length) elementScale[e] = clamp(scale, 1e-4, 1);
  });
  const springs = connectorSprings(grid, study, eMpa);
  let fixed = constraintDofs(grid, study);
  if (fixed.size === 0 && study.type !== 'thermal' && study.type !== 'thermal-transient') {
    warnings.push('no constraints defined; min-X face grounded to avoid a singular system');
    fixed = constraintDofs(grid, {
      ...study,
      constraints: [
        { id: 'auto', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } },
      ],
    });
  }
  const nodeCount = grid.nodePos.length / 3;
  const elementVolume = grid.size[0] * grid.size[1] * grid.size[2];
  const aspect = Math.max(...grid.size) / Math.min(...grid.size);
  const meshQuality = {
    elements: grid.elements.length,
    nodes: nodeCount,
    elementSizeMm: grid.size,
    maxAspectRatio: aspect,
    jacobianWarnings: aspect > 5 ? grid.elements.length : 0,
    volumeMm3: grid.elements.length * elementVolume,
  };
  if (aspect > 5)
    warnings.push(`element aspect ratio ${aspect.toFixed(1)} exceeds 5; refine divisions`);

  const base: CadSimulationResult = {
    studyId: study.id,
    type: study.type,
    materialId: material.id,
    mesh: meshQuality,
    warnings,
    nodePositions: Array.from(grid.nodePos),
    elementCentres: grid.elementCentres.flat(),
  };

  if (
    study.type === 'thermal' ||
    study.type === 'thermal-transient' ||
    study.type === 'thermal-stress'
  ) {
    const thermal = solveThermal(grid, study, material);
    base.temperatures = Array.from(thermal.temperature);
    base.maxTemperatureC = Math.max(...thermal.temperature);
    base.minTemperatureC = Math.min(...thermal.temperature);
    base.heatFluxWPerMm2 = thermal.maxFlux;
    if (study.type === 'thermal-transient') base.temperatureHistory = thermal.history;
    if (study.type !== 'thermal-stress') return base;
    // Thermal stress: uniform thermal strain from mean ΔT drives load.
    const meanT = thermal.temperature.reduce((s, v) => s + v, 0) / thermal.temperature.length;
    const alpha = material.thermalExpansion * 1e-6;
    const strain = alpha * (meanT - (study.ambientC ?? 20));
    const rhs = new Float64Array(nodeCount * 3);
    // Equivalent nodal forces f = ∫ B^T D ε0 dV per element (uniform).
    const lambda = (eMpa * nu) / ((1 + nu) * (1 - 2 * nu));
    const mu = eMpa / (2 * (1 + nu));
    const stress0 = (3 * lambda + 2 * mu) * strain;
    const B = strainMatrix([0, 0, 0], grid.size);
    for (const nodes of grid.elements)
      for (let n = 0; n < 8; n++)
        for (let a = 0; a < 3; a++)
          rhs[nodes[n] * 3 + a] += B[a * 24 + n * 3 + a] * stress0 * elementVolume;
    applyLoads(grid, study, material, rhs);
    const system = makeSystem(grid, ke, elementScale, springs);
    const { x, iterations, residual } = solveCg(system, rhs, fixed);
    return finishStatic(
      base,
      grid,
      study,
      material,
      x,
      rhs,
      fixed,
      system,
      strain,
      iterations,
      residual,
    );
  }

  const rhs = new Float64Array(nodeCount * 3);
  applyLoads(grid, study, material, rhs);
  let system = makeSystem(grid, ke, elementScale, springs);
  let solved = solveCg(system, rhs, fixed);

  if (study.type === 'nonlinear') {
    // Deformation plasticity: secant modulus softens past yield.
    for (let iteration = 0; iteration < 8; iteration++) {
      const stresses = elementStress(grid, solved.x, eMpa, nu);
      let changed = false;
      stresses.forEach((entry, e) => {
        const target =
          entry.vonMises > material.yieldStrength
            ? clamp(material.yieldStrength / entry.vonMises, 0.05, 1)
            : 1;
        if (Math.abs(target - elementScale[e]) > 0.01) changed = true;
        elementScale[e] = target;
      });
      if (!changed) break;
      system = makeSystem(grid, ke, elementScale, springs);
      solved = solveCg(system, rhs, fixed, solved.x);
    }
    base.warnings.push(
      'nonlinear: deformation-plasticity secant iteration (large-deformation geometry not updated)',
    );
  }

  const result = finishStatic(
    base,
    grid,
    study,
    material,
    solved.x,
    rhs,
    fixed,
    system,
    0,
    solved.iterations,
    solved.residual,
  );

  if (study.type === 'modal') {
    result.modalFrequenciesHz = modalFrequencies(grid, system, fixed, material, elementVolume);
    result.modeShape = result.modalFrequenciesHz.length ? result.displacements : undefined;
  }
  if (study.type === 'buckling') {
    result.bucklingLoadFactor = bucklingFactor(grid, system, fixed, solved.x, eMpa, nu);
    if (result.bucklingLoadFactor !== null && result.bucklingLoadFactor < 1)
      result.warnings.push(
        'buckling load factor below 1: structure buckles under the applied load',
      );
  }
  if (study.type === 'fatigue') {
    const amplitude = (result.maxVonMisesMpa ?? 0) / 2;
    const life = fatigueLifeCycles(amplitude, material.ultimateStrength);
    result.fatigue = {
      stressAmplitudeMpa: amplitude,
      lifeCycles: Number.isFinite(life) ? life : null,
      damageAtCycles: Number.isFinite(life) ? (study.cycles ?? 1e6) / life : 0,
      enduranceLimitMpa: 0.5 * material.ultimateStrength,
    };
  }
  if (study.type === 'shape-optimisation') {
    result.optimisation = shapeOptimisation(grid, solved.x, eMpa, nu, study);
  }
  return result;
}

function finishStatic(
  base: CadSimulationResult,
  grid: Grid,
  study: CadSimulationStudy,
  material: CadPhysicalMaterial,
  displacement: Float64Array,
  rhs: Float64Array,
  fixed: Map<number, number>,
  system: LinearSystem,
  thermalStrain: number,
  iterations: number,
  residual: number,
): CadSimulationResult {
  const eMpa = material.youngsModulus * 1000;
  const nu = clamp(material.poissonRatio, 0, 0.49);
  const stresses = elementStress(grid, displacement, eMpa, nu, thermalStrain);
  const vonMises = stresses.map((s) => s.vonMises);
  const maxVonMises = Math.max(...vonMises, 0);
  const nodeDisp: number[] = [];
  let maxDisp = 0;
  for (let n = 0; n < grid.nodePos.length / 3; n++) {
    const d = Math.hypot(displacement[n * 3], displacement[n * 3 + 1], displacement[n * 3 + 2]);
    nodeDisp.push(d);
    maxDisp = Math.max(maxDisp, d);
  }
  // Reactions at constrained DOFs: R = Kx − f.
  const ax = new Float64Array(system.size);
  system.matvec(displacement, ax);
  const reactions = [0, 0, 0];
  for (const dof of fixed.keys()) reactions[dof % 3] += ax[dof] - rhs[dof];
  const safety = vonMises.map((v) => (v > 1e-9 ? material.yieldStrength / v : 999));
  return {
    ...base,
    displacements: Array.from(displacement),
    displacementMagnitude: nodeDisp,
    maxDisplacementMm: maxDisp,
    vonMisesMpa: vonMises,
    maxVonMisesMpa: maxVonMises,
    principalMpa: stresses.map((s) => s.principal),
    maxPrincipalMpa: Math.max(...stresses.map((s) => s.principal[0]), 0),
    maxStrain: Math.max(...stresses.map((s) => Math.max(...s.strain.slice(0, 3).map(Math.abs))), 0),
    safetyFactor: safety,
    minSafetyFactor: Math.min(...safety),
    reactionsN: reactions as [number, number, number],
    solver: { iterations, residual },
    deformedPositions: Array.from(grid.nodePos).map(
      (v, i) => v + displacement[i] * (study.deformedScale ?? 1),
    ),
  };
}

function modalFrequencies(
  grid: Grid,
  system: LinearSystem,
  fixed: Map<number, number>,
  material: CadPhysicalMaterial,
  elementVolume: number,
): number[] {
  const dofs = system.size;
  // Lumped mass per DOF (kg, with mm geometry: density g/cm³ → kg/mm³ ×1e-6).
  const mass = new Float64Array(dofs);
  const elementMassKg = material.density * 1e-6 * elementVolume;
  for (const nodes of grid.elements)
    for (const n of nodes) for (let a = 0; a < 3; a++) mass[n * 3 + a] += elementMassKg / 8;
  const modes: Float64Array[] = [];
  const frequencies: number[] = [];
  for (let mode = 0; mode < 3; mode++) {
    let x: Float64Array = new Float64Array(dofs);
    for (let i = 0; i < dofs; i++) x[i] = Math.sin(i * 0.37 + mode * 1.7) + 0.3;
    for (const dof of fixed.keys()) x[dof] = 0;
    let lambda = 0;
    for (let iteration = 0; iteration < 30; iteration++) {
      const rhs = new Float64Array(dofs);
      for (let i = 0; i < dofs; i++) rhs[i] = mass[i] * x[i];
      const { x: y } = solveCg(system, rhs, fixed);
      // M-orthogonalise against previous modes.
      for (const previous of modes) {
        let dot = 0;
        let norm = 0;
        for (let i = 0; i < dofs; i++) {
          dot += y[i] * mass[i] * previous[i];
          norm += previous[i] * mass[i] * previous[i];
        }
        const factor = norm > 0 ? dot / norm : 0;
        for (let i = 0; i < dofs; i++) y[i] -= factor * previous[i];
      }
      let norm = 0;
      for (let i = 0; i < dofs; i++) norm += y[i] * mass[i] * y[i];
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < dofs; i++) y[i] /= norm;
      const ky = new Float64Array(dofs);
      system.matvec(y, ky);
      lambda = 0;
      for (let i = 0; i < dofs; i++) lambda += y[i] * ky[i]; // ω² in (N/mm)/kg = 1000/s²
      x = y;
    }
    modes.push(x);
    frequencies.push(Math.sqrt(Math.max(lambda, 0) * 1000) / (2 * Math.PI));
  }
  return frequencies.sort((a, b) => a - b);
}

function bucklingFactor(
  grid: Grid,
  system: LinearSystem,
  fixed: Map<number, number>,
  displacement: Float64Array,
  eMpa: number,
  nu: number,
): number | null {
  const stresses = elementStress(grid, displacement, eMpa, nu);
  // Initial-stress stiffness Kg = ∫ Σ σi (dN/dxi)(dN/dxi)ᵀ ⊗ I3 dV.
  const dN = shapeDerivatives([0, 0, 0], grid.size);
  const volume = grid.size[0] * grid.size[1] * grid.size[2];
  const kgMatvec = (x: Float64Array, out: Float64Array) => {
    out.fill(0);
    grid.elements.forEach((nodes, e) => {
      const sigma = stresses[e].stress;
      for (let a = 0; a < 3; a++) {
        // gradient component along axis a for each displacement axis
        for (let axis = 0; axis < 3; axis++) {
          let grad = 0;
          for (let n = 0; n < 8; n++) grad += dN[n][a] * x[nodes[n] * 3 + axis];
          for (let n = 0; n < 8; n++)
            out[nodes[n] * 3 + axis] += sigma[a] * dN[n][a] * grad * volume;
        }
      }
    });
  };
  let x: Float64Array = Float64Array.from(displacement);
  let norm = Math.sqrt(x.reduce((s, v) => s + v * v, 0));
  if (norm === 0) return null;
  for (let i = 0; i < x.length; i++) x[i] /= norm;
  let lambda: number | null = null;
  for (let iteration = 0; iteration < 25; iteration++) {
    const kgx = new Float64Array(x.length);
    kgMatvec(x, kgx);
    const rhs = kgx.map((v) => -v);
    const { x: y } = solveCg(system, Float64Array.from(rhs), fixed);
    norm = Math.sqrt(y.reduce((s, v) => s + v * v, 0));
    if (norm === 0) return null;
    for (let i = 0; i < y.length; i++) y[i] /= norm;
    const ky = new Float64Array(y.length);
    system.matvec(y, ky);
    const kgy = new Float64Array(y.length);
    kgMatvec(y, kgy);
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < y.length; i++) {
      numerator += y[i] * ky[i];
      denominator += -y[i] * kgy[i];
    }
    lambda = denominator > 0 ? numerator / denominator : null;
    x = y;
    if (lambda === null) break;
  }
  return lambda !== null && Number.isFinite(lambda) ? lambda : null;
}

function shapeOptimisation(
  grid: Grid,
  displacement: Float64Array,
  eMpa: number,
  nu: number,
  study: CadSimulationStudy,
) {
  const stresses = elementStress(grid, displacement, eMpa, nu);
  const energy = stresses.map((s) => {
    const strainEnergy = 0.5 * s.stress.reduce((sum, v, i) => sum + v * s.strain[i], 0);
    return Math.max(strainEnergy, 0);
  });
  const target = study.massTargetFraction ?? 0.7;
  const sorted = [...energy].sort((a, b) => b - a);
  const keepCount = Math.max(1, Math.round(sorted.length * target));
  const threshold = sorted[keepCount - 1] ?? 0;
  const maxEnergy = sorted[0] || 1;
  const densities = energy.map((value) => {
    const preserve = (study.preserveSelectors ?? []).some((selector) => {
      const nodes = new Set(selectNodes(grid, selector));
      return grid.elements[energy.indexOf(value)]?.some((n) => nodes.has(n));
    });
    if (preserve) return 1;
    return value >= threshold ? clamp(0.3 + 0.7 * (value / maxEnergy), 0.3, 1) : 0.05;
  });
  const massFraction = densities.reduce((s, v) => s + v, 0) / Math.max(densities.length, 1);
  return {
    densities,
    massFraction,
    massSavingPercent: (1 - massFraction) * 100,
    targetFraction: target,
  };
}

function solveThermal(
  grid: Grid,
  study: CadSimulationStudy,
  material: CadPhysicalMaterial,
): {
  temperature: Float64Array;
  maxFlux: number;
  history: Array<{ timeS: number; maxC: number; meanC: number }>;
} {
  const nodeCount = grid.nodePos.length / 3;
  // Scalar hex-8 conduction, k in W/(m·K) → W/(mm·K) ×1e-3.
  const k = material.thermalConductivity * 1e-3;
  const g = 1 / Math.sqrt(3);
  const ke = new Float64Array(64);
  for (const gx of [-g, g])
    for (const gy of [-g, g])
      for (const gz of [-g, g]) {
        const dN = shapeDerivatives([gx, gy, gz], grid.size);
        const detJ = (grid.size[0] * grid.size[1] * grid.size[2]) / 8;
        for (let r = 0; r < 8; r++)
          for (let c = 0; c < 8; c++)
            ke[r * 8 + c] +=
              k * (dN[r][0] * dN[c][0] + dN[r][1] * dN[c][1] + dN[r][2] * dN[c][2]) * detJ;
      }
  const diag = new Float64Array(nodeCount);
  for (const nodes of grid.elements) for (let n = 0; n < 8; n++) diag[nodes[n]] += ke[n * 8 + n];
  const system: LinearSystem = {
    size: nodeCount,
    diag,
    matvec: (x, out) => {
      out.fill(0);
      for (const nodes of grid.elements) {
        const local = nodes.map((n) => x[n]);
        for (let r = 0; r < 8; r++) {
          let s = 0;
          for (let c = 0; c < 8; c++) s += ke[r * 8 + c] * local[c];
          out[nodes[r]] += s;
        }
      }
    },
  };
  const ambient = study.ambientC ?? 20;
  const fixed = new Map<number, number>();
  const rhs = new Float64Array(nodeCount);
  for (const load of study.loads ?? []) {
    const nodes = selectNodes(grid, load.selector);
    if (load.kind === 'temperature') {
      for (const n of nodes) fixed.set(n, load.magnitude ?? ambient);
    } else if (load.kind === 'heat-flux' || load.kind === 'heat-source') {
      const total = load.magnitude ?? 0;
      for (const n of nodes) rhs[n] += total / Math.max(nodes.length, 1);
    }
  }
  if (fixed.size === 0) {
    // Ground min-X face at ambient so a heat source has a sink.
    for (const n of selectNodes(grid, { kind: 'face', axis: 0, side: 'min' }))
      fixed.set(n, ambient);
  }
  const history: Array<{ timeS: number; maxC: number; meanC: number }> = [];
  let temperature: Float64Array;
  if (study.type === 'thermal-transient') {
    // Backward Euler with lumped capacitance ρ·cp·V per node.
    const rhoCp = material.density * 1e-6 * (material.specificHeat ?? 500) * 1000; // J/(mm³·K) approx
    const elementVolume = grid.size[0] * grid.size[1] * grid.size[2];
    const capacitance = new Float64Array(nodeCount);
    for (const nodes of grid.elements)
      for (const n of nodes) capacitance[n] += (rhoCp * elementVolume) / 8;
    const steps = study.timeSteps ?? 10;
    const dt = (study.durationS ?? 60) / steps;
    temperature = new Float64Array(nodeCount).fill(ambient);
    for (const [dof, value] of fixed) temperature[dof] = value;
    for (let step = 1; step <= steps; step++) {
      const stepSystem: LinearSystem = {
        size: nodeCount,
        diag: Float64Array.from(diag, (v, i) => v + capacitance[i] / dt),
        matvec: (x, out) => {
          system.matvec(x, out);
          for (let i = 0; i < nodeCount; i++) out[i] += (capacitance[i] / dt) * x[i];
        },
      };
      const stepRhs = Float64Array.from(rhs, (v, i) => v + (capacitance[i] / dt) * temperature[i]);
      temperature = solveCg(stepSystem, stepRhs, fixed, temperature).x;
      history.push({
        timeS: dt * step,
        maxC: Math.max(...temperature),
        meanC: temperature.reduce((s, v) => s + v, 0) / nodeCount,
      });
    }
  } else {
    temperature = solveCg(system, rhs, fixed, new Float64Array(nodeCount).fill(ambient)).x;
  }
  // Max heat flux magnitude from element-centre gradient.
  const dN = shapeDerivatives([0, 0, 0], grid.size);
  let maxFlux = 0;
  for (const nodes of grid.elements) {
    const grad = [0, 0, 0];
    for (let n = 0; n < 8; n++)
      for (let a = 0; a < 3; a++) grad[a] += dN[n][a] * temperature[nodes[n]];
    maxFlux = Math.max(maxFlux, k * Math.hypot(...grad));
  }
  return { temperature, maxFlux, history };
}

/** Probe the solved field at the node nearest a point. */
export function probeResult(result: CadSimulationResult, point: [number, number, number]) {
  let best = -1;
  let bestDistance = Infinity;
  for (let n = 0; n < result.nodePositions.length / 3; n++) {
    const d = Math.hypot(
      result.nodePositions[n * 3] - point[0],
      result.nodePositions[n * 3 + 1] - point[1],
      result.nodePositions[n * 3 + 2] - point[2],
    );
    if (d < bestDistance) {
      bestDistance = d;
      best = n;
    }
  }
  // Element containing/nearest the point for stress values.
  let bestElement = -1;
  let bestElementDistance = Infinity;
  for (let e = 0; e < result.elementCentres.length / 3; e++) {
    const d = Math.hypot(
      result.elementCentres[e * 3] - point[0],
      result.elementCentres[e * 3 + 1] - point[1],
      result.elementCentres[e * 3 + 2] - point[2],
    );
    if (d < bestElementDistance) {
      bestElementDistance = d;
      bestElement = e;
    }
  }
  return {
    node: best,
    position: [
      result.nodePositions[best * 3],
      result.nodePositions[best * 3 + 1],
      result.nodePositions[best * 3 + 2],
    ] as [number, number, number],
    displacementMm: result.displacementMagnitude?.[best] ?? null,
    temperatureC: result.temperatures?.[best] ?? null,
    vonMisesMpa: bestElement >= 0 ? (result.vonMisesMpa?.[bestElement] ?? null) : null,
    safetyFactor: bestElement >= 0 ? (result.safetyFactor?.[bestElement] ?? null) : null,
  };
}

/** Compare two study results (headline deltas). */
export function compareResults(a: CadSimulationResult, b: CadSimulationResult) {
  const delta = (x?: number | undefined, y?: number) =>
    x !== undefined && y !== undefined ? y - x : null;
  return {
    maxVonMisesMpa: {
      a: a.maxVonMisesMpa ?? null,
      b: b.maxVonMisesMpa ?? null,
      delta: delta(a.maxVonMisesMpa, b.maxVonMisesMpa),
    },
    maxDisplacementMm: {
      a: a.maxDisplacementMm ?? null,
      b: b.maxDisplacementMm ?? null,
      delta: delta(a.maxDisplacementMm, b.maxDisplacementMm),
    },
    minSafetyFactor: {
      a: a.minSafetyFactor ?? null,
      b: b.minSafetyFactor ?? null,
      delta: delta(a.minSafetyFactor, b.minSafetyFactor),
    },
    maxTemperatureC: {
      a: a.maxTemperatureC ?? null,
      b: b.maxTemperatureC ?? null,
      delta: delta(a.maxTemperatureC, b.maxTemperatureC),
    },
  };
}

export function studyMaterial(design: CadDesign, study: CadSimulationStudy): CadPhysicalMaterial {
  const material = study.materialId ? findMaterial(design, study.materialId) : bodyMaterial(design);
  if (!material) {
    throw new Error(
      'simulation needs a physical material: assign one in Materials (§10) or set study.materialId',
    );
  }
  return material;
}

export type { CadSimulationLoad };
