import type {
  CadFormConvertTarget,
  CadFormDisplayMode,
  CadFormPrimitive,
  CadFormSelectionMode,
} from '../../cad-types';

export type Vec3 = [number, number, number];

export const FORM_PRIMITIVES: CadFormPrimitive[] = [
  'box',
  'cylinder',
  'sphere',
  'torus',
  'quadball',
  'plane',
  'pipe',
];

export const FORM_DISPLAY_MODES: CadFormDisplayMode[] = ['smooth', 'box', 'smoothBox'];

export const FORM_SELECTION_MODES: CadFormSelectionMode[] = ['face', 'edge', 'vertex'];

export const FORM_CONVERT_TARGETS: CadFormConvertTarget[] = ['solid', 'surface'];

export const FORM_SYMMETRY_PLANES = ['XY', 'XZ', 'YZ'] as const;

export type FormSymmetryPlane = (typeof FORM_SYMMETRY_PLANES)[number];

export const FORM_OPERATIONS = [
  'create',
  'edit',
  'insertEdge',
  'insertPoint',
  'subdivide',
  'bridge',
  'fillHole',
  'crease',
  'uncrease',
  'weld',
  'mergeEdges',
  'symmetry',
  'mirrorSymmetry',
  'circularSymmetry',
  'clearSymmetry',
  'thicken',
  'pull',
  'interpolate',
  'convert',
  'convertFace',
  'finishSolid',
  'finishSurface',
] as const;

export interface FormNet {
  vertices: Vec3[];
  faces: number[][];
  /** Creased edges as sorted "a-b" vertex-index keys. */
  creases: string[];
}

export interface FormState {
  symmetry: { plane: FormSymmetryPlane; offset: number } | null;
  thicken: { thickness: number; direction: 'inside' | 'outside' | 'both' } | null;
  convert: CadFormConvertTarget | null;
}

/** Vertex-deduping net builder (shared corners stay shared). */
export class NetBuilder {
  vertices: Vec3[] = [];
  faces: number[][] = [];
  private index = new Map<string, number>();
  vertex(p: Vec3): number {
    const key = p.map((v) => Math.round(v * 1e6)).join(',');
    const existing = this.index.get(key);
    if (existing !== undefined) return existing;
    const id = this.vertices.length;
    this.vertices.push(p);
    this.index.set(key, id);
    return id;
  }
  face(points: Vec3[]): void {
    const ids = points.map((p) => this.vertex(p));
    if (new Set(ids).size >= 3) this.faces.push(ids);
  }
  grid(rows: Vec3[][], wrapU = false, wrapV = false, flip = false): void {
    const nv = rows.length;
    const nu = rows[0]?.length ?? 0;
    const rowCount = wrapV ? nv : nv - 1;
    const colCount = wrapU ? nu : nu - 1;
    for (let j = 0; j < rowCount; j++) {
      for (let i = 0; i < colCount; i++) {
        const a = rows[j]?.[i];
        const b = rows[j]?.[(i + 1) % nu];
        const c = rows[(j + 1) % nv]?.[(i + 1) % nu];
        const d = rows[(j + 1) % nv]?.[i];
        if (a && b && c && d) this.face(flip ? [a, d, c, b] : [a, b, c, d]);
      }
    }
  }
  net(): FormNet {
    return { vertices: this.vertices, faces: this.faces, creases: [] };
  }
}

export const PLANE_AXIS: Record<FormSymmetryPlane, number> = { XY: 2, XZ: 1, YZ: 0 };
