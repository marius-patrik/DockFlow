/** Part 1 of 4 — split from ../geometry-nodes.ts; entry re-exports all parts. */
import { faceCentroid, faceNormal } from '../mesh-geometry';
import type {
  BlenderGeometrySocketType,
  BlenderGeometrySocketValue,
  BlenderMesh,
  Vec3,
} from '../scene-types';

export type GeometryDomain = 'point' | 'face' | 'instance';
export type AttributeType = 'float' | 'int' | 'bool' | 'vector' | 'color';

export interface GeometryAttribute {
  domain: GeometryDomain;
  type: AttributeType;
  values: Array<number | Vec3 | boolean>;
}

export interface GeometryInstance {
  mesh: BlenderMesh;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

export interface GeometryValue {
  mesh: BlenderMesh;
  attributes: Record<string, GeometryAttribute>;
  instances: GeometryInstance[];
}

export interface FieldContext {
  index: number;
  position: Vec3;
  normal: Vec3;
  attributes: Record<string, GeometryAttribute>;
  domain: GeometryDomain;
}

export type FieldValue = number | Vec3 | boolean | string;
export type Field = (ctx: FieldContext) => FieldValue;

export type SocketValue = GeometryValue | Field | FieldValue;

export interface GeometryNodeSocket {
  name: string;
  type: BlenderGeometrySocketType;
  default?: BlenderGeometrySocketValue;
}

export interface GeometryNodeDefinition {
  type: string;
  label: string;
  category: string;
  inputs: GeometryNodeSocket[];
  outputs: GeometryNodeSocket[];
  props?: Record<string, string | number | boolean>;
}

export const geo = (name: string): GeometryNodeSocket => ({ name, type: 'geometry' });
export const flt = (name: string, def = 0): GeometryNodeSocket => ({
  name,
  type: 'float',
  default: def,
});
export const vec = (name: string, def: Vec3 = [0, 0, 0]): GeometryNodeSocket => ({
  name,
  type: 'vector',
  default: def,
});
export const bool = (name: string, def = false): GeometryNodeSocket => ({
  name,
  type: 'bool',
  default: def,
});
export const str = (name: string, def = ''): GeometryNodeSocket => ({
  name,
  type: 'string',
  default: def,
});

export const GEOMETRY_NODE_CATALOGUE: GeometryNodeDefinition[] = [
  {
    type: 'groupInput',
    label: 'Group Input',
    category: 'Input',
    inputs: [],
    outputs: [geo('Geometry')],
  },
  {
    type: 'groupOutput',
    label: 'Group Output',
    category: 'Output',
    inputs: [geo('Geometry')],
    outputs: [],
  },
  {
    type: 'viewer',
    label: 'Viewer',
    category: 'Output',
    inputs: [geo('Geometry')],
    outputs: [geo('Geometry')],
  },
  {
    type: 'warning',
    label: 'Warning',
    category: 'Output',
    inputs: [geo('Geometry'), bool('Show'), str('Message', 'Warning')],
    outputs: [geo('Geometry')],
  },
  {
    type: 'position',
    label: 'Position',
    category: 'Input',
    inputs: [],
    outputs: [vec('Position')],
  },
  {
    type: 'index',
    label: 'Index',
    category: 'Input',
    inputs: [],
    outputs: [{ name: 'Index', type: 'int' }],
  },
  {
    type: 'id',
    label: 'ID',
    category: 'Input',
    inputs: [],
    outputs: [{ name: 'ID', type: 'int' }],
  },
  { type: 'normal', label: 'Normal', category: 'Input', inputs: [], outputs: [vec('Normal')] },
  {
    type: 'namedAttribute',
    label: 'Named Attribute',
    category: 'Input',
    inputs: [str('Name')],
    outputs: [flt('Value'), vec('Vector'), bool('Exists')],
    props: { dataType: 'float' },
  },
  {
    type: 'sceneTime',
    label: 'Scene Time',
    category: 'Input',
    inputs: [],
    outputs: [flt('Seconds'), flt('Frame')],
  },
  {
    type: 'isViewport',
    label: 'Is Viewport',
    category: 'Input',
    inputs: [],
    outputs: [bool('Is Viewport', true)],
  },
  {
    type: 'objectInfo',
    label: 'Object Info',
    category: 'Input',
    inputs: [{ name: 'Object', type: 'object', default: '' }],
    outputs: [vec('Location'), vec('Scale', [1, 1, 1]), geo('Geometry')],
  },
  {
    type: 'value',
    label: 'Value',
    category: 'Utilities',
    inputs: [flt('Value')],
    outputs: [flt('Value')],
  },
  {
    type: 'vector',
    label: 'Vector',
    category: 'Utilities',
    inputs: [vec('Vector')],
    outputs: [vec('Vector')],
  },
  {
    type: 'randomValue',
    label: 'Random Value',
    category: 'Utilities',
    inputs: [flt('Min'), flt('Max', 1), { name: 'Seed', type: 'int', default: 0 }],
    outputs: [flt('Value'), vec('Vector')],
  },
  {
    type: 'math',
    label: 'Math',
    category: 'Utilities',
    inputs: [flt('A'), flt('B', 1)],
    outputs: [flt('Value')],
    props: { operation: 'add' },
  },
  {
    type: 'vectorMath',
    label: 'Vector Math',
    category: 'Utilities',
    inputs: [vec('A'), vec('B')],
    outputs: [vec('Vector'), flt('Value')],
    props: { operation: 'add' },
  },
  {
    type: 'booleanMath',
    label: 'Boolean Math',
    category: 'Utilities',
    inputs: [bool('A'), bool('B')],
    outputs: [bool('Boolean')],
    props: { operation: 'and' },
  },
  {
    type: 'compare',
    label: 'Compare',
    category: 'Utilities',
    inputs: [flt('A'), flt('B')],
    outputs: [bool('Result')],
    props: { operation: 'lessThan' },
  },
  {
    type: 'switch',
    label: 'Switch',
    category: 'Utilities',
    inputs: [bool('Switch'), flt('False'), flt('True', 1)],
    outputs: [flt('Output')],
  },
  {
    type: 'mapRange',
    label: 'Map Range',
    category: 'Utilities',
    inputs: [flt('Value'), flt('From Min'), flt('From Max', 1), flt('To Min'), flt('To Max', 1)],
    outputs: [flt('Result')],
    props: { clamp: true },
  },
  {
    type: 'clamp',
    label: 'Clamp',
    category: 'Utilities',
    inputs: [flt('Value'), flt('Min'), flt('Max', 1)],
    outputs: [flt('Result')],
  },
  {
    type: 'combineXYZ',
    label: 'Combine XYZ',
    category: 'Utilities',
    inputs: [flt('X'), flt('Y'), flt('Z')],
    outputs: [vec('Vector')],
  },
  {
    type: 'separateXYZ',
    label: 'Separate XYZ',
    category: 'Utilities',
    inputs: [vec('Vector')],
    outputs: [flt('X'), flt('Y'), flt('Z')],
  },
  {
    type: 'combineColor',
    label: 'Combine Colour',
    category: 'Utilities',
    inputs: [flt('Red'), flt('Green'), flt('Blue')],
    outputs: [{ name: 'Color', type: 'color', default: [0, 0, 0] }],
  },
  {
    type: 'separateColor',
    label: 'Separate Colour',
    category: 'Utilities',
    inputs: [{ name: 'Color', type: 'color', default: [0, 0, 0] }],
    outputs: [flt('Red'), flt('Green'), flt('Blue')],
  },
  {
    type: 'cube',
    label: 'Cube',
    category: 'Mesh',
    inputs: [vec('Size', [1, 1, 1])],
    outputs: [geo('Mesh')],
  },
  {
    type: 'grid',
    label: 'Grid',
    category: 'Mesh',
    inputs: [
      vec('Size', [1, 1, 1]),
      { name: 'Vertices X', type: 'int', default: 3 },
      { name: 'Vertices Y', type: 'int', default: 3 },
    ],
    outputs: [geo('Mesh')],
  },
  {
    type: 'uvSphere',
    label: 'UV Sphere',
    category: 'Mesh',
    inputs: [flt('Radius', 0.5)],
    outputs: [geo('Mesh')],
  },
  {
    type: 'cylinder',
    label: 'Cylinder',
    category: 'Mesh',
    inputs: [flt('Radius', 0.5), flt('Depth', 1)],
    outputs: [geo('Mesh')],
  },
  {
    type: 'cone',
    label: 'Cone',
    category: 'Mesh',
    inputs: [flt('Radius', 0.5), flt('Depth', 1)],
    outputs: [geo('Mesh')],
  },
  {
    type: 'circle',
    label: 'Circle',
    category: 'Mesh',
    inputs: [{ name: 'Vertices', type: 'int', default: 32 }, flt('Radius', 0.5)],
    outputs: [geo('Mesh')],
  },
  {
    type: 'points',
    label: 'Points',
    category: 'Point',
    inputs: [{ name: 'Count', type: 'int', default: 10 }, vec('Spacing', [0.5, 0, 0])],
    outputs: [geo('Points')],
  },
  {
    type: 'joinGeometry',
    label: 'Join Geometry',
    category: 'Geometry',
    inputs: [geo('Geometry'), geo('Geometry 2')],
    outputs: [geo('Geometry')],
  },
  {
    type: 'transformGeometry',
    label: 'Transform Geometry',
    category: 'Geometry',
    inputs: [geo('Geometry'), vec('Translation'), vec('Rotation'), vec('Scale', [1, 1, 1])],
    outputs: [geo('Geometry')],
  },
  {
    type: 'setPosition',
    label: 'Set Position',
    category: 'Geometry',
    inputs: [geo('Geometry'), bool('Selection', true), vec('Position'), vec('Offset')],
    outputs: [geo('Geometry')],
    props: { usePosition: false },
  },
  {
    type: 'deleteGeometry',
    label: 'Delete Geometry',
    category: 'Geometry',
    inputs: [geo('Geometry'), bool('Selection')],
    outputs: [geo('Geometry')],
    props: { domain: 'point' },
  },
  {
    type: 'separateGeometry',
    label: 'Separate Geometry',
    category: 'Geometry',
    inputs: [geo('Geometry'), bool('Selection', true)],
    outputs: [geo('Selection'), geo('Inverted')],
  },
  {
    type: 'duplicateElements',
    label: 'Duplicate Elements',
    category: 'Geometry',
    inputs: [geo('Geometry'), bool('Selection', true), { name: 'Amount', type: 'int', default: 1 }],
    outputs: [geo('Geometry')],
  },
  {
    type: 'mergeByDistance',
    label: 'Merge by Distance',
    category: 'Geometry',
    inputs: [geo('Geometry'), flt('Distance', 0.001)],
    outputs: [geo('Geometry')],
  },
  {
    type: 'boundingBox',
    label: 'Bounding Box',
    category: 'Geometry',
    inputs: [geo('Geometry')],
    outputs: [geo('Bounding Box'), vec('Min'), vec('Max')],
  },
  {
    type: 'realizeInstances',
    label: 'Realize Instances',
    category: 'Geometry',
    inputs: [geo('Geometry')],
    outputs: [geo('Geometry')],
  },
  {
    type: 'geometryToInstance',
    label: 'Geometry to Instance',
    category: 'Geometry',
    inputs: [geo('Geometry')],
    outputs: [geo('Instances')],
  },
  {
    type: 'setShadeSmooth',
    label: 'Set Shade Smooth',
    category: 'Mesh',
    inputs: [geo('Geometry'), bool('Shade Smooth', true)],
    outputs: [geo('Geometry')],
  },
  {
    type: 'setMaterialIndex',
    label: 'Set Material Index',
    category: 'Material',
    inputs: [
      geo('Geometry'),
      bool('Selection', true),
      { name: 'Material Index', type: 'int', default: 0 },
    ],
    outputs: [geo('Geometry')],
  },
  {
    type: 'distributePointsOnFaces',
    label: 'Distribute Points on Faces',
    category: 'Point',
    inputs: [geo('Mesh'), flt('Density', 10), { name: 'Seed', type: 'int', default: 0 }],
    outputs: [geo('Points'), vec('Normal')],
  },
  {
    type: 'instanceOnPoints',
    label: 'Instance on Points',
    category: 'Instance',
    inputs: [
      geo('Points'),
      bool('Selection', true),
      geo('Instance'),
      vec('Rotation'),
      vec('Scale', [1, 1, 1]),
    ],
    outputs: [geo('Instances')],
  },
  {
    type: 'rotateInstances',
    label: 'Rotate Instances',
    category: 'Instance',
    inputs: [geo('Instances'), bool('Selection', true), vec('Rotation')],
    outputs: [geo('Instances')],
  },
  {
    type: 'scaleInstances',
    label: 'Scale Instances',
    category: 'Instance',
    inputs: [geo('Instances'), bool('Selection', true), vec('Scale', [1, 1, 1])],
    outputs: [geo('Instances')],
  },
  {
    type: 'translateInstances',
    label: 'Translate Instances',
    category: 'Instance',
    inputs: [geo('Instances'), bool('Selection', true), vec('Translation')],
    outputs: [geo('Instances')],
  },
  {
    type: 'instancesToPoints',
    label: 'Instances to Points',
    category: 'Instance',
    inputs: [geo('Instances')],
    outputs: [geo('Points')],
  },
  {
    type: 'storeNamedAttribute',
    label: 'Store Named Attribute',
    category: 'Attribute',
    inputs: [
      geo('Geometry'),
      bool('Selection', true),
      str('Name', 'attribute'),
      flt('Value'),
      vec('Vector'),
    ],
    outputs: [geo('Geometry')],
    props: { domain: 'point', dataType: 'float' },
  },
  {
    type: 'removeNamedAttribute',
    label: 'Remove Named Attribute',
    category: 'Attribute',
    inputs: [geo('Geometry'), str('Name')],
    outputs: [geo('Geometry')],
  },
  {
    type: 'captureAttribute',
    label: 'Capture Attribute',
    category: 'Attribute',
    inputs: [geo('Geometry'), flt('Value')],
    outputs: [geo('Geometry'), flt('Attribute')],
  },
  {
    type: 'attributeStatistic',
    label: 'Attribute Statistic',
    category: 'Attribute',
    inputs: [geo('Geometry'), bool('Selection', true), flt('Attribute')],
    outputs: [flt('Mean'), flt('Min'), flt('Max'), flt('Sum')],
  },
  {
    type: 'sampleIndex',
    label: 'Sample Index',
    category: 'Attribute',
    inputs: [geo('Geometry'), flt('Value'), { name: 'Index', type: 'int', default: 0 }],
    outputs: [flt('Value')],
  },
];

export const geometryNodeDefinition = (type: string): GeometryNodeDefinition | undefined =>
  GEOMETRY_NODE_CATALOGUE.find((d) => d.type === type);

export const MAX_VERTICES = 250_000;
export const MAX_INSTANCES = 50_000;

export const emptyGeometry = (): GeometryValue => ({
  mesh: { vertices: [], faces: [] },
  attributes: {},
  instances: [],
});

export const geometryFromMesh = (mesh: BlenderMesh): GeometryValue => ({
  mesh: {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
    ...(mesh.faceMaterialIndices ? { faceMaterialIndices: [...mesh.faceMaterialIndices] } : {}),
  },
  attributes: {},
  instances: [],
});

export function cloneGeometry(g: GeometryValue): GeometryValue {
  return {
    mesh: {
      vertices: g.mesh.vertices.map((v) => [...v] as Vec3),
      faces: g.mesh.faces.map((f) => [...f]),
      ...(g.mesh.shadeSmooth !== undefined ? { shadeSmooth: g.mesh.shadeSmooth } : {}),
      ...(g.mesh.faceMaterialIndices
        ? { faceMaterialIndices: [...g.mesh.faceMaterialIndices] }
        : {}),
    },
    attributes: Object.fromEntries(
      Object.entries(g.attributes).map(([k, a]) => [
        k,
        { ...a, values: a.values.map((v) => (Array.isArray(v) ? ([...v] as Vec3) : v)) },
      ]),
    ),
    instances: g.instances.map((i) => ({
      mesh: i.mesh,
      position: [...i.position] as Vec3,
      rotation: [...i.rotation] as Vec3,
      scale: [...i.scale] as Vec3,
    })),
  };
}

/** Deterministic hash → [0,1). */
export function hash01(seed: number, index: number, salt = 0): number {
  let h = (seed * 374761393 + index * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export const isField = (v: SocketValue | undefined): v is Field => typeof v === 'function';
export const isGeometry = (v: SocketValue | undefined): v is GeometryValue =>
  typeof v === 'object' && v !== null && 'mesh' in v && 'instances' in v;

export function toNumber(v: FieldValue | undefined, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return fallback;
}
export function toVec3(v: FieldValue | undefined, fallback: Vec3 = [0, 0, 0]): Vec3 {
  if (Array.isArray(v)) return [toNumber(v[0]), toNumber(v[1]), toNumber(v[2])];
  if (typeof v === 'number') return [v, v, v];
  if (typeof v === 'boolean') return v ? [1, 1, 1] : [0, 0, 0];
  return [...fallback] as Vec3;
}
export function toBool(v: FieldValue | undefined, fallback = false): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return fallback;
}

export function vertexNormals(mesh: BlenderMesh): Vec3[] {
  const normals: Vec3[] = mesh.vertices.map(() => [0, 0, 0]);
  for (const face of mesh.faces) {
    const n = faceNormal(mesh, face);
    for (const v of face) {
      const acc = normals[v] as Vec3;
      acc[0] += n[0];
      acc[1] += n[1];
      acc[2] += n[2];
    }
  }
  return normals.map((n) => {
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / len, n[1] / len, n[2] / len] as Vec3;
  });
}

export function pointContexts(g: GeometryValue): FieldContext[] {
  const normals = vertexNormals(g.mesh);
  return g.mesh.vertices.map((position, index) => ({
    index,
    position,
    normal: normals[index] as Vec3,
    attributes: g.attributes,
    domain: 'point' as const,
  }));
}
export function faceContexts(g: GeometryValue): FieldContext[] {
  return g.mesh.faces.map((face, index) => ({
    index,
    position: faceCentroid(g.mesh, face),
    normal: faceNormal(g.mesh, face),
    attributes: g.attributes,
    domain: 'face' as const,
  }));
}
export function instanceContexts(g: GeometryValue): FieldContext[] {
  return g.instances.map((instance, index) => ({
    index,
    position: instance.position,
    normal: [0, 1, 0] as Vec3,
    attributes: g.attributes,
    domain: 'instance' as const,
  }));
}

export function evalField(value: SocketValue | undefined, ctx: FieldContext): FieldValue {
  if (isField(value)) return value(ctx);
  if (isGeometry(value)) return 0;
  return value ?? 0;
}
