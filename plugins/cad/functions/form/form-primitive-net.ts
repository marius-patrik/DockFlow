import type { CadFormPrimitive } from '../../cad-types';
import { add } from './add';
import { clampInt } from './clamp-int';
import { type FormNet, NetBuilder, type Vec3 } from './form-types';
import { length } from './length';
import { vec } from './vec';

/**
 * Control net for a form primitive. `size` semantics: box/plane
 * extents; cylinder/pipe [diameter, -, height]; sphere/quadball
 * diameters; torus [major diameter, minor diameter, -].
 */
export function formPrimitiveNet(
  primitive: CadFormPrimitive,
  sizeInput: Vec3,
  segmentsInput?: [number, number],
  originInput?: Vec3,
): FormNet {
  const size = vec(sizeInput, [40, 40, 40]).map((v) => Math.max(0.1, Math.abs(v))) as Vec3;
  const origin = vec(originInput, [0, 0, 0]);
  const u = clampInt(segmentsInput?.[0], 4, 1, 64);
  const v = clampInt(segmentsInput?.[1], 4, 1, 64);
  const b = new NetBuilder();
  const at = (p: Vec3): Vec3 => add(p, origin);
  if (primitive === 'plane') {
    const rows: Vec3[][] = [];
    for (let j = 0; j <= v; j++) {
      const row: Vec3[] = [];
      for (let i = 0; i <= u; i++) {
        row.push(at([(i / u - 0.5) * size[0], (j / v - 0.5) * size[1], 0]));
      }
      rows.push(row);
    }
    b.grid(rows);
  } else if (primitive === 'box' || primitive === 'quadball') {
    // Six subdivided faces of a cube; quadball projects to a sphere.
    const half: Vec3 = [size[0] / 2, size[1] / 2, size[2] / 2];
    // Shared edges must match: one density for every box face.
    const n = Math.max(u, v);
    const project = (p: Vec3): Vec3 => {
      if (primitive === 'box') return at(p);
      const d = length([p[0] / half[0], p[1] / half[1], p[2] / half[2]]) || 1;
      return at([p[0] / d, p[1] / d, p[2] / d]);
    };
    const facesDef: Array<{ fixed: number; sign: 1 | -1 }> = [
      { fixed: 2, sign: 1 },
      { fixed: 2, sign: -1 },
      { fixed: 1, sign: 1 },
      { fixed: 1, sign: -1 },
      { fixed: 0, sign: 1 },
      { fixed: 0, sign: -1 },
    ];
    for (const { fixed, sign } of facesDef) {
      const others = [0, 1, 2].filter((axis) => axis !== fixed);
      const rows: Vec3[][] = [];
      for (let j = 0; j <= n; j++) {
        const row: Vec3[] = [];
        for (let i = 0; i <= n; i++) {
          const p: Vec3 = [0, 0, 0];
          p[fixed] = sign * (half[fixed] ?? 0);
          p[others[0] as number] = (i / n - 0.5) * 2 * (half[others[0] as number] ?? 0);
          p[others[1] as number] = (j / n - 0.5) * 2 * (half[others[1] as number] ?? 0);
          row.push(project(p));
        }
        rows.push(row);
      }
      // Wind faces outward: flip when (fixed axis, sign) pair inverts.
      b.grid(rows, false, false, (fixed === 1) === sign > 0);
    }
  } else if (primitive === 'cylinder' || primitive === 'pipe') {
    const r = size[0] / 2;
    const rows: Vec3[][] = [];
    for (let j = 0; j <= v; j++) {
      const row: Vec3[] = [];
      for (let i = 0; i < u; i++) {
        const t = (i / u) * Math.PI * 2;
        row.push(at([r * Math.cos(t), r * Math.sin(t), (j / v - 0.5) * size[2]]));
      }
      rows.push(row);
    }
    b.grid(rows, true);
    if (primitive === 'cylinder') {
      const bottom = rows[0] ?? [];
      const top = rows[v] ?? [];
      const cb = at([0, 0, -size[2] / 2]);
      const ct = at([0, 0, size[2] / 2]);
      for (let i = 0; i < u; i++) {
        const next = (i + 1) % u;
        if (bottom[i] && bottom[next]) b.face([cb, bottom[next], bottom[i]!]);
        if (top[i] && top[next]) b.face([ct, top[i]!, top[next]]);
      }
    }
  } else if (primitive === 'sphere') {
    const radii: Vec3 = [size[0] / 2, size[1] / 2, size[2] / 2];
    const rows: Vec3[][] = [];
    for (let j = 1; j < v; j++) {
      const phi = (j / v) * Math.PI;
      const row: Vec3[] = [];
      for (let i = 0; i < u; i++) {
        const t = (i / u) * Math.PI * 2;
        row.push(
          at([
            radii[0] * Math.sin(phi) * Math.cos(t),
            radii[1] * Math.sin(phi) * Math.sin(t),
            radii[2] * Math.cos(phi),
          ]),
        );
      }
      rows.push(row);
    }
    b.grid(rows, true, false, true);
    const topPole = at([0, 0, radii[2]]);
    const bottomPole = at([0, 0, -radii[2]]);
    const first = rows[0] ?? [];
    const last = rows[rows.length - 1] ?? [];
    for (let i = 0; i < u; i++) {
      const next = (i + 1) % u;
      if (first[i] && first[next]) b.face([topPole, first[i]!, first[next]]);
      if (last[i] && last[next]) b.face([bottomPole, last[next], last[i]!]);
    }
  } else {
    // torus
    const major = size[0] / 2;
    const minor = Math.max(0.05, size[1] / 2);
    const rows: Vec3[][] = [];
    for (let j = 0; j < v; j++) {
      const phi = (j / v) * Math.PI * 2;
      const row: Vec3[] = [];
      for (let i = 0; i < u; i++) {
        const t = (i / u) * Math.PI * 2;
        const ring = major + minor * Math.cos(phi);
        row.push(at([ring * Math.cos(t), ring * Math.sin(t), minor * Math.sin(phi)]));
      }
      rows.push(row);
    }
    b.grid(rows, true, true);
  }
  return b.net();
}
