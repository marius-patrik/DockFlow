import { applyMatrix } from './apply-matrix';
import type { BlenderMotionModel } from './scene-types';
import type { MotionFit, Point } from './tracking';
import { solveLinear } from './tracking-solve-linear';

function leastSquares(rows: number[][], rhs: number[]): number[] | null {
  const n = rows[0]?.length ?? 0;
  const ata = Array.from({ length: n }, () => new Array(n).fill(0));
  const atb = new Array(n).fill(0);
  rows.forEach((row, i) => {
    for (let a = 0; a < n; a++) {
      atb[a] += (row[a] ?? 0) * (rhs[i] ?? 0);
      for (let b = 0; b < n; b++) ata[a]![b] += (row[a] ?? 0) * (row[b] ?? 0);
    }
  });
  return solveLinear(ata, atb);
}

/** Fit a motion model mapping src points onto dst points. */
export function fitMotion(model: BlenderMotionModel, src: Point[], dst: Point[]): MotionFit {
  const n = Math.min(src.length, dst.length);
  const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (!n) return { model, matrix: identity, meanError: 0, maxError: 0 };
  let matrix = identity;
  if (model === 'translation') {
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < n; i++) {
      dx += (dst[i]?.x ?? 0) - (src[i]?.x ?? 0);
      dy += (dst[i]?.y ?? 0) - (src[i]?.y ?? 0);
    }
    matrix = [1, 0, dx / n, 0, 1, dy / n, 0, 0, 1];
  } else if (model === 'translationRotation' || model === 'translationScale') {
    // Similarity fit (rotation+uniform scale); translationScale keeps
    // the same solver, Blender constrains rotation there in the UI.
    const rows: number[][] = [];
    const rhs: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = src[i] as Point;
      const d = dst[i] as Point;
      rows.push([s.x, -s.y, 1, 0]);
      rhs.push(d.x);
      rows.push([s.y, s.x, 0, 1]);
      rhs.push(d.y);
    }
    const sol = leastSquares(rows, rhs);
    if (sol)
      matrix = [
        sol[0] ?? 1,
        -(sol[1] ?? 0),
        sol[2] ?? 0,
        sol[1] ?? 0,
        sol[0] ?? 1,
        sol[3] ?? 0,
        0,
        0,
        1,
      ];
  } else if (model === 'affine') {
    const rows: number[][] = [];
    const rhs: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = src[i] as Point;
      const d = dst[i] as Point;
      rows.push([s.x, s.y, 1, 0, 0, 0]);
      rhs.push(d.x);
      rows.push([0, 0, 0, s.x, s.y, 1]);
      rhs.push(d.y);
    }
    const sol = leastSquares(rows, rhs);
    if (sol)
      matrix = [
        sol[0] ?? 1,
        sol[1] ?? 0,
        sol[2] ?? 0,
        sol[3] ?? 0,
        sol[4] ?? 1,
        sol[5] ?? 0,
        0,
        0,
        1,
      ];
  } else {
    const rows: number[][] = [];
    const rhs: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = src[i] as Point;
      const d = dst[i] as Point;
      rows.push([s.x, s.y, 1, 0, 0, 0, -d.x * s.x, -d.x * s.y]);
      rhs.push(d.x);
      rows.push([0, 0, 0, s.x, s.y, 1, -d.y * s.x, -d.y * s.y]);
      rhs.push(d.y);
    }
    const sol = leastSquares(rows, rhs);
    if (sol) matrix = [...sol.slice(0, 8), 1];
  }
  let sum = 0;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const p = applyMatrix(matrix, src[i] as Point);
    const err = Math.hypot(p.x - (dst[i]?.x ?? 0), p.y - (dst[i]?.y ?? 0));
    sum += err;
    max = Math.max(max, err);
  }
  return { model, matrix, meanError: sum / n, maxError: max };
}
