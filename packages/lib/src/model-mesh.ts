/** Triangulated 3D model mesh types (mm, right-handed z-up). */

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

export interface MeshTransform {
  offset?: Vec3 | undefined;
  /** Euler degrees, applied z then y then x (KiCad model rotate order). */
  rotation?: Vec3 | undefined;
  scale?: Vec3 | undefined;
}
