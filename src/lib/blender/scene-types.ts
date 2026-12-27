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

/** Modifier stack entry (slice 3): non-destructive, evaluated in order
 * by evaluate-modifiers.ts; apply bakes the evaluated mesh. */
export type BlenderModifier =
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'array';
      count: number;
      offset: Vec3;
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'mirror';
      axes: [boolean, boolean, boolean];
      mergeDistance: number;
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'subdivision';
      levels: number;
      subdivisionType: 'catmullClark' | 'simple';
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'solidify';
      thickness: number;
      offset: number;
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'simpleDeform';
      mode: 'twist' | 'bend' | 'taper' | 'stretch';
      axis: 0 | 1 | 2;
      angle: number;
      factor: number;
    }
  | { id: string; name: string; showViewport: boolean; showRender: boolean; type: 'triangulate' }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'smooth';
      factor: number;
      iterations: number;
    };

export type BlenderConstraintType =
  | 'copyLocation'
  | 'copyRotation'
  | 'copyScale'
  | 'copyTransforms'
  | 'limitLocation'
  | 'limitRotation'
  | 'limitScale'
  | 'dampedTrack';

export interface BlenderConstraint {
  id: string;
  name: string;
  type: BlenderConstraintType;
  enabled: boolean;
  influence: number;
  axes: [boolean, boolean, boolean];
  targetId: string | null;
  min?: Vec3;
  max?: Vec3;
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
  modifiers?: BlenderModifier[];
  constraints?: BlenderConstraint[];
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
