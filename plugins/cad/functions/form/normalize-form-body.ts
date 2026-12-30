import type { CadAxis, CadFormBody, CadFormDisplayMode, CadFormSymmetry } from '../../cad-types';
import { clampInt } from './clamp-int';
import { FORM_DISPLAY_MODES, type Vec3 } from './form-types';

export function normalizeFormBody(input: unknown): { body: CadFormBody; warnings: string[] } {
  const warnings: string[] = [];
  const raw = (input ?? {}) as Record<string, unknown>;
  const vertices: Vec3[] = [];
  if (Array.isArray(raw.vertices)) {
    for (const v of raw.vertices.slice(0, 20000)) {
      if (Array.isArray(v) && v.length === 3 && v.every((c) => Number.isFinite(c))) {
        vertices.push([v[0] as number, v[1] as number, v[2] as number]);
      }
    }
  }
  const faces: number[][] = [];
  if (Array.isArray(raw.faces)) {
    for (const face of raw.faces.slice(0, 20000)) {
      if (!Array.isArray(face)) continue;
      const indices = face.filter(
        (i): i is number =>
          Number.isInteger(i) && (i as number) >= 0 && (i as number) < vertices.length,
      );
      if (indices.length >= 3 && new Set(indices).size === indices.length) faces.push(indices);
    }
  }
  if (!vertices.length || !faces.length) warnings.push('form body needs vertices and faces');
  const creases: Array<[number, number]> = [];
  if (Array.isArray(raw.creases)) {
    for (const pair of raw.creases.slice(0, 20000)) {
      if (
        Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every(
          (i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < vertices.length,
        )
      ) {
        creases.push([pair[0] as number, pair[1] as number]);
      }
    }
  }
  let symmetry: CadFormSymmetry | null = null;
  const rawSymmetry = raw.symmetry as Record<string, unknown> | null | undefined;
  if (rawSymmetry?.kind === 'mirror' && ['XY', 'XZ', 'YZ'].includes(rawSymmetry.plane as string)) {
    symmetry = { kind: 'mirror', plane: rawSymmetry.plane as 'XY' | 'XZ' | 'YZ' };
  } else if (
    rawSymmetry?.kind === 'circular' &&
    ['x', 'y', 'z'].includes(rawSymmetry.axis as string)
  ) {
    symmetry = {
      kind: 'circular',
      axis: rawSymmetry.axis as CadAxis,
      count: clampInt(rawSymmetry.count, 4, 2, 64),
    };
  }
  const displayMode = FORM_DISPLAY_MODES.includes(raw.displayMode as CadFormDisplayMode)
    ? (raw.displayMode as CadFormDisplayMode)
    : 'smoothBox';
  return { body: { vertices, faces, creases, symmetry, displayMode }, warnings };
}
