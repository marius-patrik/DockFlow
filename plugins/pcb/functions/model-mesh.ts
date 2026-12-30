/**
 * Triangulated 3D model mesh (PCB slice 41, .agents/notes/plans/kicad-view3d-models.md):
 * the one evaluated form STEP/VRML parsers produce and the board scene,
 * canvas and exporters consume. Vertices are mm in right-handed z-up
 * model space (x right, y back, z up); faces are index triples.
 */
export type Vec3 = [number, number, number];

export interface ModelMesh {
  name: string;
  vertices: Vec3[];
  /** Triangle index triples into `vertices`. */
  faces: Array<[number, number, number]>;
  colour?: string | undefined;
  /** 0 = transparent, 1 = opaque. */
  opacity?: number | undefined;
}

export interface ParsedModel {
  meshes: ModelMesh[];
  diagnostics: string[];
}

export interface MeshTransform {
  offset?: Vec3 | undefined;
  /** Euler degrees, applied z then y then x (KiCad model rotate order). */
  rotation?: Vec3 | undefined;
  scale?: Vec3 | undefined;
}
