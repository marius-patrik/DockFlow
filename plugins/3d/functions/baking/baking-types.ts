import type {
  BlenderImageColorSpace,
  BlenderMaterial,
  BlenderMesh,
  BlenderObject,
  Vec2,
  Vec3,
} from '../scene-types';

export const BAKE_TYPES = [
  'combined',
  'diffuse',
  'glossy',
  'transmission',
  'emission',
  'environment',
  'shadow',
  'ao',
  'normal',
  'roughness',
  'metallic',
  'uv',
  'position',
  'vectorDisplacement',
] as const;

export type BakeType = (typeof BAKE_TYPES)[number];

export interface BakeTypeInfo {
  type: BakeType;
  label: string;
  colorSpace: BlenderImageColorSpace;
  description: string;
}

export const BAKE_TYPE_CATALOGUE: BakeTypeInfo[] = [
  {
    type: 'combined',
    label: 'Combined',
    colorSpace: 'sRGB',
    description: 'Diffuse + glossy + transmission + emission with direct light, shadow and AO.',
  },
  {
    type: 'diffuse',
    label: 'Diffuse',
    colorSpace: 'sRGB',
    description: 'Diffuse colour with optional direct/indirect light passes.',
  },
  {
    type: 'glossy',
    label: 'Glossy',
    colorSpace: 'sRGB',
    description: 'Specular reflection contribution (GGX lobe, roughness-scaled).',
  },
  {
    type: 'transmission',
    label: 'Transmission',
    colorSpace: 'sRGB',
    description: 'Transmitted light through transmissive materials.',
  },
  {
    type: 'emission',
    label: 'Emission',
    colorSpace: 'sRGB',
    description: 'Emission colour × strength, unlit.',
  },
  {
    type: 'environment',
    label: 'Environment',
    colorSpace: 'sRGB',
    description: 'Environment gradient reflected by surface normal.',
  },
  {
    type: 'shadow',
    label: 'Shadow',
    colorSpace: 'nonColor',
    description: 'Direct-light visibility (1 = lit, 0 = shadowed).',
  },
  {
    type: 'ao',
    label: 'Ambient Occlusion',
    colorSpace: 'nonColor',
    description: 'Hemisphere occlusion from scene geometry.',
  },
  {
    type: 'normal',
    label: 'Normal',
    colorSpace: 'nonColor',
    description: 'Tangent-space normal map (multires high level when present).',
  },
  {
    type: 'roughness',
    label: 'Roughness',
    colorSpace: 'nonColor',
    description: 'Evaluated roughness as greyscale data.',
  },
  {
    type: 'metallic',
    label: 'Metallic',
    colorSpace: 'nonColor',
    description: 'Evaluated metallic as greyscale data.',
  },
  {
    type: 'uv',
    label: 'UV',
    colorSpace: 'nonColor',
    description: 'UV coordinates as red/green channels.',
  },
  {
    type: 'position',
    label: 'Position',
    colorSpace: 'nonColor',
    description: 'World position normalised to the object bounds.',
  },
  {
    type: 'vectorDisplacement',
    label: 'Vector Displacement',
    colorSpace: 'nonColor',
    description: 'Displacement vector (multires delta or shader displacement), 0.5-centred.',
  },
];

export interface BakeSettings {
  type: BakeType;
  width: number;
  height: number;
  /** Dilation margin in pixels around UV islands. */
  margin: number;
  /** Clear the target image before baking. */
  clear: boolean;
  /** UV map name; empty = render map. */
  uvMap: string;
  /** Bake selected source objects onto the active object. */
  selectedToActive: boolean;
  /** Ray extrusion distance for selected-to-active / cage. */
  extrusion: number;
  /** Max ray distance (0 = scene diagonal). */
  rayDistance: number;
  /** Cage object id for selected-to-active, or null. */
  cageObjectId: string | null;
  /** UDIM tile (1001-based) to bake; UVs outside are skipped. */
  udimTile: number;
  passes: { direct: boolean; indirect: boolean; color: boolean };
  /** Naming pattern for bake-all: {object} {material} {type} {tile}. */
  namingPattern: string;
}

export const DEFAULT_BAKE_SETTINGS: BakeSettings = {
  type: 'combined',
  width: 256,
  height: 256,
  margin: 16,
  clear: true,
  uvMap: '',
  selectedToActive: false,
  extrusion: 0,
  rayDistance: 0,
  cageObjectId: null,
  udimTile: 1001,
  passes: { direct: true, indirect: true, color: true },
  namingPattern: '{object}_{type}',
};

export interface WorldMesh {
  object: BlenderObject;
  mesh: BlenderMesh;
  positions: Vec3[];
  normals: Vec3[];
}

// --- occlusion BVH --------------------------------------------------
export interface Triangle {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  min: Vec3;
  max: Vec3;
  centroid: Vec3;
}

export interface BvhNode {
  min: Vec3;
  max: Vec3;
  left?: BvhNode;
  right?: BvhNode;
  triangles?: Triangle[];
}

// --- shading --------------------------------------------------------
export interface BakeLight {
  direction: Vec3; // toward the light (point/spot/area: from origin fallback)
  position: Vec3 | null;
  shadow: boolean;
  /** Colour + intensity at a shading distance (node lights,
   * slice 26, evaluate Light Falloff/IES per distance, cached). */
  sample: (distance: number) => { color: Vec3; intensity: number };
}

export interface ShadePoint {
  uv: Vec2;
  position: Vec3;
  normal: Vec3;
  tangent: Vec3;
  vertexColor: Vec3;
  material: BlenderMaterial;
  ao: number;
}

export interface BakeResult {
  type: BakeType;
  width: number;
  height: number;
  pixels: Uint8Array;
  coverage: number;
  texelsWritten: number;
  faces: number;
  uvMap: string;
  colorSpace: BlenderImageColorSpace;
  warnings: string[];
}
