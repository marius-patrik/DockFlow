/** Blender editor scene document (docs/plans/blender-editor.md §2).
 * Authoritative copy lives server-side; the panel holds a view model. */

export type Vec3 = [number, number, number];

export type PrimitiveKind = 'cube' | 'sphere' | 'cylinder' | 'cone' | 'plane' | 'torus';
export type BlenderObjectKind = 'primitive' | 'mesh' | 'camera' | 'light' | 'empty';

export interface BlenderTransform {
  position: Vec3;
  /** Euler XYZ radians. */
  rotation: Vec3;
  scale: Vec3;
}

/** Editable mesh data (slice 2): shared vertices + polygon faces
 * (ngons allowed). Edges are derived. Operators in mesh-operators.ts
 * are the mutation path, executed server-side. */
export interface BlenderMesh {
  vertices: Vec3[];
  faces: number[][];
  shadeSmooth?: boolean;
}

export interface BlenderObject {
  id: string;
  name: string;
  kind: BlenderObjectKind;
  primitive?: PrimitiveKind;
  /** Editable mesh; materialised from the primitive on first edit. */
  mesh?: BlenderMesh;
  /** Imported glTF asset id for kind 'mesh'. */
  assetId?: string;
  parentId?: string | null;
  transform: BlenderTransform;
  /** Base colour, #rrggbb. */
  color: string;
  visible: boolean;
}

export interface BlenderAsset {
  id: string;
  name: string;
  mime: string;
  dataBase64: string;
}

export interface BlenderSceneDocument {
  schemaVersion: 1;
  objects: BlenderObject[];
  assets: Record<string, BlenderAsset>;
}

export const identityTransform = (): BlenderTransform => ({
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
});

export function defaultSceneDocument(): BlenderSceneDocument {
  return {
    schemaVersion: 1,
    assets: {},
    objects: [
      {
        id: 'cube',
        name: 'Cube',
        kind: 'primitive',
        primitive: 'cube',
        transform: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        color: '#8a8f98',
        visible: true,
      },
      {
        id: 'camera',
        name: 'Camera',
        kind: 'camera',
        transform: { position: [7, 5, 7], rotation: [0, 0, 0], scale: [1, 1, 1] },
        color: '#ffffff',
        visible: true,
      },
      {
        id: 'light',
        name: 'Light',
        kind: 'light',
        transform: { position: [4, 6, 2], rotation: [0, 0, 0], scale: [1, 1, 1] },
        color: '#ffffff',
        visible: true,
      },
    ],
  };
}
