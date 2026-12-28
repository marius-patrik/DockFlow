import { faceCentroid, faceNormal } from './mesh-geometry';
import { primitiveMesh } from './primitive-mesh';
import type {
  BlenderGeometryNode,
  BlenderGeometryNodeGroup,
  BlenderGeometrySocketType,
  BlenderGeometrySocketValue,
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
  Vec3,
} from './scene-types';

/** Geometry Nodes engine (slice 27, parity §9). Pure + deterministic:
 * server evaluation is authoritative, the client runs the same code
 * as viewport echo. Contract: docs/plans/blender-geometry-nodes.md. */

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

type SocketValue = GeometryValue | Field | FieldValue;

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

const geo = (name: string): GeometryNodeSocket => ({ name, type: 'geometry' });
const flt = (name: string, def = 0): GeometryNodeSocket => ({ name, type: 'float', default: def });
const vec = (name: string, def: Vec3 = [0, 0, 0]): GeometryNodeSocket => ({
  name,
  type: 'vector',
  default: def,
});
const bool = (name: string, def = false): GeometryNodeSocket => ({
  name,
  type: 'bool',
  default: def,
});
const str = (name: string, def = ''): GeometryNodeSocket => ({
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

const MAX_VERTICES = 250_000;
const MAX_INSTANCES = 50_000;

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

function cloneGeometry(g: GeometryValue): GeometryValue {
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

const isField = (v: SocketValue | undefined): v is Field => typeof v === 'function';
const isGeometry = (v: SocketValue | undefined): v is GeometryValue =>
  typeof v === 'object' && v !== null && 'mesh' in v && 'instances' in v;

function toNumber(v: FieldValue | undefined, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return fallback;
}
function toVec3(v: FieldValue | undefined, fallback: Vec3 = [0, 0, 0]): Vec3 {
  if (Array.isArray(v)) return [toNumber(v[0]), toNumber(v[1]), toNumber(v[2])];
  if (typeof v === 'number') return [v, v, v];
  if (typeof v === 'boolean') return v ? [1, 1, 1] : [0, 0, 0];
  return [...fallback] as Vec3;
}
function toBool(v: FieldValue | undefined, fallback = false): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return fallback;
}

function vertexNormals(mesh: BlenderMesh): Vec3[] {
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

function pointContexts(g: GeometryValue): FieldContext[] {
  const normals = vertexNormals(g.mesh);
  return g.mesh.vertices.map((position, index) => ({
    index,
    position,
    normal: normals[index] as Vec3,
    attributes: g.attributes,
    domain: 'point' as const,
  }));
}
function faceContexts(g: GeometryValue): FieldContext[] {
  return g.mesh.faces.map((face, index) => ({
    index,
    position: faceCentroid(g.mesh, face),
    normal: faceNormal(g.mesh, face),
    attributes: g.attributes,
    domain: 'face' as const,
  }));
}
function instanceContexts(g: GeometryValue): FieldContext[] {
  return g.instances.map((instance, index) => ({
    index,
    position: instance.position,
    normal: [0, 1, 0] as Vec3,
    attributes: g.attributes,
    domain: 'instance' as const,
  }));
}

function evalField(value: SocketValue | undefined, ctx: FieldContext): FieldValue {
  if (isField(value)) return value(ctx);
  if (isGeometry(value)) return 0;
  return value ?? 0;
}

const rotateVec = (v: Vec3, euler: Vec3): Vec3 => {
  const [x, y, z] = euler;
  let [a, b, c] = v;
  let t = b * Math.cos(x) - c * Math.sin(x);
  c = b * Math.sin(x) + c * Math.cos(x);
  b = t;
  t = a * Math.cos(y) + c * Math.sin(y);
  c = -a * Math.sin(y) + c * Math.cos(y);
  a = t;
  t = a * Math.cos(z) - b * Math.sin(z);
  b = a * Math.sin(z) + b * Math.cos(z);
  return [t, b, c];
};

function transformMesh(
  mesh: BlenderMesh,
  translation: Vec3,
  rotation: Vec3,
  scale: Vec3,
): BlenderMesh {
  return {
    vertices: mesh.vertices.map((v) => {
      const scaled: Vec3 = [v[0] * scale[0], v[1] * scale[1], v[2] * scale[2]];
      const rotated = rotateVec(scaled, rotation);
      return [
        rotated[0] + translation[0],
        rotated[1] + translation[1],
        rotated[2] + translation[2],
      ];
    }),
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
    ...(mesh.faceMaterialIndices ? { faceMaterialIndices: [...mesh.faceMaterialIndices] } : {}),
  };
}

export function realizeGeometry(input: GeometryValue, warnings: string[] = []): GeometryValue {
  const out = cloneGeometry(input);
  out.instances = [];
  for (const instance of input.instances) {
    if (out.mesh.vertices.length + instance.mesh.vertices.length > MAX_VERTICES) {
      warnings.push(`Realize Instances capped at ${MAX_VERTICES} vertices`);
      break;
    }
    const base = out.mesh.vertices.length;
    const baked = transformMesh(
      instance.mesh,
      instance.position,
      instance.rotation,
      instance.scale,
    );
    out.mesh.vertices.push(...baked.vertices);
    for (const face of baked.faces) out.mesh.faces.push(face.map((v) => v + base));
    if (baked.faceMaterialIndices) {
      out.mesh.faceMaterialIndices = [
        ...(out.mesh.faceMaterialIndices ??
          out.mesh.faces.slice(0, -baked.faces.length).map(() => 0)),
        ...baked.faceMaterialIndices,
      ];
    }
    // Point attributes extend with defaults over realized vertices.
    for (const attr of Object.values(out.attributes)) {
      if (attr.domain !== 'point') continue;
      const fallback =
        attr.type === 'vector' || attr.type === 'color'
          ? ([0, 0, 0] as Vec3)
          : attr.type === 'bool'
            ? false
            : 0;
      while (attr.values.length < out.mesh.vertices.length) attr.values.push(fallback);
    }
  }
  return out;
}

function joinGeometries(a: GeometryValue, b: GeometryValue, warnings: string[]): GeometryValue {
  const out = cloneGeometry(a);
  const base = out.mesh.vertices.length;
  if (base + b.mesh.vertices.length > MAX_VERTICES)
    warnings.push(`Join Geometry capped at ${MAX_VERTICES} vertices`);
  const verts = b.mesh.vertices.slice(0, Math.max(0, MAX_VERTICES - base));
  out.mesh.vertices.push(...verts.map((v) => [...v] as Vec3));
  for (const face of b.mesh.faces) {
    if (face.every((v) => v < verts.length)) out.mesh.faces.push(face.map((v) => v + base));
  }
  for (const [name, attr] of Object.entries(b.attributes)) {
    const existing = out.attributes[name];
    if (existing && existing.domain === attr.domain && existing.type === attr.type) {
      existing.values.push(...attr.values);
    } else if (!existing) {
      const pad =
        attr.domain === 'point'
          ? base
          : attr.domain === 'face'
            ? a.mesh.faces.length
            : a.instances.length;
      const fallback =
        attr.type === 'vector' || attr.type === 'color'
          ? ([0, 0, 0] as Vec3)
          : attr.type === 'bool'
            ? false
            : 0;
      out.attributes[name] = {
        ...attr,
        values: [...Array.from({ length: pad }, () => fallback), ...attr.values],
      };
    }
  }
  out.instances.push(...cloneGeometry(b).instances);
  return out;
}

function gridMesh(size: Vec3, vx: number, vy: number): BlenderMesh {
  const nx = Math.max(2, Math.min(256, Math.floor(vx)));
  const ny = Math.max(2, Math.min(256, Math.floor(vy)));
  const vertices: Vec3[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      vertices.push([
        (i / (nx - 1) - 0.5) * size[0],
        0,
        (j / (ny - 1) - 0.5) * size[2] || (j / (ny - 1) - 0.5) * size[1],
      ]);
  const faces: number[][] = [];
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      faces.push([a, a + nx, a + nx + 1, a + 1]);
    }
  return { vertices, faces };
}

function circleMesh(count: number, radius: number): BlenderMesh {
  const n = Math.max(3, Math.min(1024, Math.floor(count)));
  const vertices: Vec3[] = Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [Math.cos(t) * radius, 0, Math.sin(t) * radius] as Vec3;
  });
  return { vertices, faces: [vertices.map((_, i) => i)] };
}

interface EvalEnv {
  document: BlenderSceneDocument;
  object: BlenderObject | null;
  inputGeometry: GeometryValue;
  interfaceInputs: Record<string, BlenderGeometrySocketValue>;
  group: BlenderGeometryNodeGroup;
  warnings: string[];
  viewer: GeometryValue | null;
  isViewport: boolean;
  frame: number;
}

function mathOp(op: string, a: number, b: number): number {
  switch (op) {
    case 'subtract':
      return a - b;
    case 'multiply':
      return a * b;
    case 'divide':
      return b === 0 ? 0 : a / b;
    case 'power':
      return a ** b;
    case 'logarithm':
      return a > 0 && b > 0 && b !== 1 ? Math.log(a) / Math.log(b) : 0;
    case 'sqrt':
      return Math.sqrt(Math.max(0, a));
    case 'inverseSqrt':
      return a > 0 ? 1 / Math.sqrt(a) : 0;
    case 'absolute':
      return Math.abs(a);
    case 'exponent':
      return Math.exp(a);
    case 'minimum':
      return Math.min(a, b);
    case 'maximum':
      return Math.max(a, b);
    case 'lessThan':
      return a < b ? 1 : 0;
    case 'greaterThan':
      return a > b ? 1 : 0;
    case 'sign':
      return Math.sign(a);
    case 'compare':
      return Math.abs(a - b) < 1e-6 ? 1 : 0;
    case 'smoothMinimum': {
      const k = Math.max(0.0001, b);
      const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
      return b * (1 - h) + a * h - k * h * (1 - h);
    }
    case 'smoothMaximum':
      return -mathOp('smoothMinimum', -a, -b);
    case 'round':
      return Math.round(a);
    case 'floor':
      return Math.floor(a);
    case 'ceil':
      return Math.ceil(a);
    case 'truncate':
      return Math.trunc(a);
    case 'fraction':
      return a - Math.floor(a);
    case 'modulo':
      return b === 0 ? 0 : ((a % b) + b) % b;
    case 'wrap':
      return b === 0 ? a : ((a % b) + b) % b;
    case 'snap':
      return b === 0 ? a : Math.round(a / b) * b;
    case 'pingPong': {
      if (b === 0) return 0;
      const t = Math.abs(a) % (2 * b);
      return t > b ? 2 * b - t : t;
    }
    case 'sine':
      return Math.sin(a);
    case 'cosine':
      return Math.cos(a);
    case 'tangent':
      return Math.tan(a);
    case 'arcsine':
      return Math.asin(Math.max(-1, Math.min(1, a)));
    case 'arccosine':
      return Math.acos(Math.max(-1, Math.min(1, a)));
    case 'arctangent':
      return Math.atan(a);
    case 'arctan2':
      return Math.atan2(a, b);
    case 'sinh':
      return Math.sinh(a);
    case 'cosh':
      return Math.cosh(a);
    case 'tanh':
      return Math.tanh(a);
    case 'radians':
      return (a * Math.PI) / 180;
    case 'degrees':
      return (a * 180) / Math.PI;
    default:
      return a + b;
  }
}

function vectorMathOp(op: string, a: Vec3, b: Vec3): { vector: Vec3; value: number } {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = Math.hypot(a[0], a[1], a[2]);
  switch (op) {
    case 'subtract':
      return { vector: [a[0] - b[0], a[1] - b[1], a[2] - b[2]], value: 0 };
    case 'multiply':
      return { vector: [a[0] * b[0], a[1] * b[1], a[2] * b[2]], value: 0 };
    case 'divide':
      return {
        vector: [b[0] ? a[0] / b[0] : 0, b[1] ? a[1] / b[1] : 0, b[2] ? a[2] / b[2] : 0],
        value: 0,
      };
    case 'crossProduct':
      return {
        vector: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
        value: 0,
      };
    case 'project': {
      const d = b[0] ** 2 + b[1] ** 2 + b[2] ** 2;
      const s = d ? dot / d : 0;
      return { vector: [b[0] * s, b[1] * s, b[2] * s], value: 0 };
    }
    case 'reflect': {
      const bl = Math.hypot(b[0], b[1], b[2]) || 1;
      const n: Vec3 = [b[0] / bl, b[1] / bl, b[2] / bl];
      const d = 2 * (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]);
      return { vector: [a[0] - d * n[0], a[1] - d * n[1], a[2] - d * n[2]], value: 0 };
    }
    case 'dotProduct':
      return { vector: [dot, dot, dot], value: dot };
    case 'distance': {
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      return { vector: [d, d, d], value: d };
    }
    case 'length':
      return { vector: [len, len, len], value: len };
    case 'normalize': {
      const l = len || 1;
      return { vector: [a[0] / l, a[1] / l, a[2] / l], value: len };
    }
    case 'scale':
      return { vector: [a[0] * b[0], a[1] * b[0], a[2] * b[0]], value: 0 };
    case 'absolute':
      return { vector: [Math.abs(a[0]), Math.abs(a[1]), Math.abs(a[2])], value: 0 };
    case 'minimum':
      return {
        vector: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])],
        value: 0,
      };
    case 'maximum':
      return {
        vector: [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])],
        value: 0,
      };
    case 'floor':
      return { vector: [Math.floor(a[0]), Math.floor(a[1]), Math.floor(a[2])], value: 0 };
    case 'ceil':
      return { vector: [Math.ceil(a[0]), Math.ceil(a[1]), Math.ceil(a[2])], value: 0 };
    case 'fraction':
      return { vector: a.map((v) => v - Math.floor(v)) as Vec3, value: 0 };
    case 'modulo':
      return {
        vector: a.map((v, i) =>
          b[i] ? ((v % (b[i] as number)) + (b[i] as number)) % (b[i] as number) : 0,
        ) as Vec3,
        value: 0,
      };
    case 'snap':
      return {
        vector: a.map((v, i) =>
          b[i] ? Math.round(v / (b[i] as number)) * (b[i] as number) : v,
        ) as Vec3,
        value: 0,
      };
    case 'sine':
      return { vector: a.map(Math.sin) as Vec3, value: 0 };
    case 'cosine':
      return { vector: a.map(Math.cos) as Vec3, value: 0 };
    case 'tangent':
      return { vector: a.map(Math.tan) as Vec3, value: 0 };
    default:
      return { vector: [a[0] + b[0], a[1] + b[1], a[2] + b[2]], value: 0 };
  }
}

const fieldOf = (fn: (ctx: FieldContext) => FieldValue): Field => fn;

function evaluateNode(
  node: BlenderGeometryNode,
  inputs: Record<string, SocketValue>,
  env: EvalEnv,
): Record<string, SocketValue> {
  const get = (name: string): SocketValue | undefined => inputs[name];
  const geometryIn = (name = 'Geometry'): GeometryValue => {
    const v = get(name);
    return isGeometry(v) ? v : emptyGeometry();
  };
  const scalar = (name: string, fallback = 0): number => {
    const v = get(name);
    return isField(v) || isGeometry(v) ? fallback : toNumber(v as FieldValue, fallback);
  };
  const vector = (name: string, fallback: Vec3 = [0, 0, 0]): Vec3 => {
    const v = get(name);
    return isField(v) || isGeometry(v)
      ? ([...fallback] as Vec3)
      : toVec3(v as FieldValue, fallback);
  };
  const text = (name: string): string => {
    const v = get(name);
    return typeof v === 'string' ? v : '';
  };
  const prop = (name: string, fallback: string): string =>
    typeof node.props[name] === 'string' ? (node.props[name] as string) : fallback;

  switch (node.type) {
    case 'groupInput': {
      const out: Record<string, SocketValue> = { Geometry: cloneGeometry(env.inputGeometry) };
      for (const socket of env.group.interface.inputs) {
        if (socket.type === 'geometry') continue;
        out[socket.name] = (env.interfaceInputs[socket.name] ?? socket.default ?? 0) as FieldValue;
      }
      return out;
    }
    case 'groupOutput':
    case 'viewer': {
      const g = geometryIn();
      if (node.type === 'viewer') env.viewer = cloneGeometry(g);
      return { Geometry: g };
    }
    case 'warning': {
      const g = geometryIn();
      const show = get('Show');
      const contexts = pointContexts(g);
      const any =
        contexts.some((ctx) => toBool(evalField(show, ctx))) ||
        (contexts.length === 0 &&
          toBool(
            evalField(show, {
              index: 0,
              position: [0, 0, 0],
              normal: [0, 1, 0],
              attributes: {},
              domain: 'point',
            }),
          ));
      if (any) env.warnings.push(text('Message') || 'Warning');
      return { Geometry: g };
    }
    case 'position':
      return { Position: fieldOf((ctx) => ctx.position) };
    case 'index':
      return { Index: fieldOf((ctx) => ctx.index) };
    case 'id':
      return {
        ID: fieldOf((ctx) => {
          const attr = ctx.attributes.id;
          const v = attr?.domain === ctx.domain ? attr.values[ctx.index] : undefined;
          return typeof v === 'number' ? v : ctx.index;
        }),
      };
    case 'normal':
      return { Normal: fieldOf((ctx) => ctx.normal) };
    case 'namedAttribute': {
      const name = text('Name');
      const read = (ctx: FieldContext): FieldValue => {
        const attr = ctx.attributes[name];
        if (!attr || attr.domain !== ctx.domain)
          return prop('dataType', 'float') === 'vector' ? [0, 0, 0] : 0;
        return (attr.values[ctx.index] ?? 0) as FieldValue;
      };
      return {
        Value: fieldOf((ctx) => toNumber(read(ctx))),
        Vector: fieldOf((ctx) => toVec3(read(ctx))),
        Exists: fieldOf((ctx) =>
          Boolean(ctx.attributes[name] && ctx.attributes[name]?.domain === ctx.domain),
        ),
      };
    }
    case 'sceneTime':
      return { Seconds: env.frame / 24, Frame: env.frame };
    case 'isViewport':
      return { 'Is Viewport': env.isViewport };
    case 'objectInfo': {
      const ref = text('Object');
      const object = env.document.objects.find((o) => o.id === ref || o.name === ref);
      if (!object) {
        env.warnings.push(`Object Info: object "${ref}" not found`);
        return { Location: [0, 0, 0], Scale: [1, 1, 1], Geometry: emptyGeometry() };
      }
      const mesh =
        object.mesh ??
        (object.primitive ? primitiveMesh(object.primitive) : { vertices: [], faces: [] });
      return {
        Location: object.transform.position,
        Scale: object.transform.scale,
        Geometry: geometryFromMesh(
          transformMesh(
            mesh,
            object.transform.position,
            object.transform.rotation,
            object.transform.scale,
          ),
        ),
      };
    }
    case 'value':
      return { Value: get('Value') ?? 0 };
    case 'vector':
      return { Vector: get('Vector') ?? [0, 0, 0] };
    case 'randomValue': {
      const min = get('Min');
      const max = get('Max');
      const seed = Math.floor(scalar('Seed'));
      return {
        Value: fieldOf((ctx) => {
          const lo = toNumber(evalField(min, ctx));
          const hi = toNumber(evalField(max, ctx), 1);
          return lo + hash01(seed, ctx.index) * (hi - lo);
        }),
        Vector: fieldOf((ctx) => {
          const lo = toNumber(evalField(min, ctx));
          const hi = toNumber(evalField(max, ctx), 1);
          return [0, 1, 2].map(
            (axis) => lo + hash01(seed, ctx.index, axis + 1) * (hi - lo),
          ) as Vec3;
        }),
      };
    }
    case 'math': {
      const op = prop('operation', 'add');
      const a = get('A');
      const b = get('B');
      if (!isField(a) && !isField(b)) return { Value: mathOp(op, scalar('A'), scalar('B', 1)) };
      return {
        Value: fieldOf((ctx) =>
          mathOp(op, toNumber(evalField(a, ctx)), toNumber(evalField(b, ctx), 1)),
        ),
      };
    }
    case 'vectorMath': {
      const op = prop('operation', 'add');
      const a = get('A');
      const b = get('B');
      if (!isField(a) && !isField(b)) {
        const r = vectorMathOp(op, vector('A'), vector('B'));
        return { Vector: r.vector, Value: r.value };
      }
      return {
        Vector: fieldOf(
          (ctx) => vectorMathOp(op, toVec3(evalField(a, ctx)), toVec3(evalField(b, ctx))).vector,
        ),
        Value: fieldOf(
          (ctx) => vectorMathOp(op, toVec3(evalField(a, ctx)), toVec3(evalField(b, ctx))).value,
        ),
      };
    }
    case 'booleanMath': {
      const op = prop('operation', 'and');
      const a = get('A');
      const b = get('B');
      const apply = (x: boolean, y: boolean) =>
        op === 'or'
          ? x || y
          : op === 'not'
            ? !x
            : op === 'xor'
              ? x !== y
              : op === 'nand'
                ? !(x && y)
                : op === 'nor'
                  ? !(x || y)
                  : op === 'xnor'
                    ? x === y
                    : op === 'imply'
                      ? !x || y
                      : x && y;
      return {
        Boolean: fieldOf((ctx) => apply(toBool(evalField(a, ctx)), toBool(evalField(b, ctx)))),
      };
    }
    case 'compare': {
      const op = prop('operation', 'lessThan');
      const a = get('A');
      const b = get('B');
      const apply = (x: number, y: number) =>
        op === 'greaterThan'
          ? x > y
          : op === 'lessEqual'
            ? x <= y
            : op === 'greaterEqual'
              ? x >= y
              : op === 'equal'
                ? Math.abs(x - y) < 1e-6
                : op === 'notEqual'
                  ? Math.abs(x - y) >= 1e-6
                  : x < y;
      return {
        Result: fieldOf((ctx) => apply(toNumber(evalField(a, ctx)), toNumber(evalField(b, ctx)))),
      };
    }
    case 'switch': {
      const sw = get('Switch');
      const f = get('False');
      const t = get('True');
      return {
        Output: fieldOf((ctx) =>
          toBool(evalField(sw, ctx)) ? evalField(t, ctx) : evalField(f, ctx),
        ),
      };
    }
    case 'mapRange': {
      const clamp = node.props.clamp !== false;
      const names = ['Value', 'From Min', 'From Max', 'To Min', 'To Max'] as const;
      const vals = names.map((n) => get(n));
      return {
        Result: fieldOf((ctx) => {
          const [v, fMin, fMax, tMin, tMax] = vals.map((x) => toNumber(evalField(x, ctx)));
          const t =
            (fMax as number) === fMin
              ? 0
              : ((v as number) - (fMin as number)) / ((fMax as number) - (fMin as number));
          const tc = clamp ? Math.max(0, Math.min(1, t)) : t;
          return (tMin as number) + tc * ((tMax as number) - (tMin as number));
        }),
      };
    }
    case 'clamp': {
      const v = get('Value');
      const lo = get('Min');
      const hi = get('Max');
      return {
        Result: fieldOf((ctx) =>
          Math.max(
            toNumber(evalField(lo, ctx)),
            Math.min(toNumber(evalField(hi, ctx), 1), toNumber(evalField(v, ctx))),
          ),
        ),
      };
    }
    case 'combineXYZ': {
      const x = get('X');
      const y = get('Y');
      const z = get('Z');
      return {
        Vector: fieldOf(
          (ctx) =>
            [
              toNumber(evalField(x, ctx)),
              toNumber(evalField(y, ctx)),
              toNumber(evalField(z, ctx)),
            ] as Vec3,
        ),
      };
    }
    case 'separateXYZ': {
      const v = get('Vector');
      return {
        X: fieldOf((ctx) => toVec3(evalField(v, ctx))[0]),
        Y: fieldOf((ctx) => toVec3(evalField(v, ctx))[1]),
        Z: fieldOf((ctx) => toVec3(evalField(v, ctx))[2]),
      };
    }
    case 'combineColor': {
      const r = get('Red');
      const g = get('Green');
      const b = get('Blue');
      return {
        Color: fieldOf(
          (ctx) =>
            [
              toNumber(evalField(r, ctx)),
              toNumber(evalField(g, ctx)),
              toNumber(evalField(b, ctx)),
            ] as Vec3,
        ),
      };
    }
    case 'separateColor': {
      const v = get('Color');
      return {
        Red: fieldOf((ctx) => toVec3(evalField(v, ctx))[0]),
        Green: fieldOf((ctx) => toVec3(evalField(v, ctx))[1]),
        Blue: fieldOf((ctx) => toVec3(evalField(v, ctx))[2]),
      };
    }
    case 'cube': {
      const size = vector('Size', [1, 1, 1]);
      return {
        Mesh: geometryFromMesh(transformMesh(primitiveMesh('cube'), [0, 0, 0], [0, 0, 0], size)),
      };
    }
    case 'grid':
      return {
        Mesh: geometryFromMesh(
          gridMesh(vector('Size', [1, 1, 1]), scalar('Vertices X', 3), scalar('Vertices Y', 3)),
        ),
      };
    case 'uvSphere': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(primitiveMesh('sphere'), [0, 0, 0], [0, 0, 0], [r, r, r]),
        ),
      };
    }
    case 'cylinder': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(
            primitiveMesh('cylinder'),
            [0, 0, 0],
            [0, 0, 0],
            [r, scalar('Depth', 1), r],
          ),
        ),
      };
    }
    case 'cone': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(primitiveMesh('cone'), [0, 0, 0], [0, 0, 0], [r, scalar('Depth', 1), r]),
        ),
      };
    }
    case 'circle':
      return { Mesh: geometryFromMesh(circleMesh(scalar('Vertices', 32), scalar('Radius', 0.5))) };
    case 'points': {
      const count = Math.max(0, Math.min(MAX_INSTANCES, Math.floor(scalar('Count', 10))));
      const spacing = vector('Spacing', [0.5, 0, 0]);
      const vertices: Vec3[] = Array.from({ length: count }, (_, i) => [
        spacing[0] * i,
        spacing[1] * i,
        spacing[2] * i,
      ]);
      const g = geometryFromMesh({ vertices, faces: [] });
      g.attributes.id = { domain: 'point', type: 'int', values: vertices.map((_, i) => i) };
      return { Points: g };
    }
    case 'joinGeometry':
      return {
        Geometry: joinGeometries(geometryIn('Geometry'), geometryIn('Geometry 2'), env.warnings),
      };
    case 'transformGeometry': {
      const g = cloneGeometry(geometryIn());
      const t = vector('Translation');
      const r = vector('Rotation');
      const s = vector('Scale', [1, 1, 1]);
      g.mesh = transformMesh(g.mesh, t, r, s);
      for (const instance of g.instances) {
        instance.position = (() => {
          const scaled: Vec3 = [
            instance.position[0] * s[0],
            instance.position[1] * s[1],
            instance.position[2] * s[2],
          ];
          const rotated = rotateVec(scaled, r);
          return [rotated[0] + t[0], rotated[1] + t[1], rotated[2] + t[2]];
        })();
        instance.rotation = [
          instance.rotation[0] + r[0],
          instance.rotation[1] + r[1],
          instance.rotation[2] + r[2],
        ];
        instance.scale = [
          instance.scale[0] * s[0],
          instance.scale[1] * s[1],
          instance.scale[2] * s[2],
        ];
      }
      return { Geometry: g };
    }
    case 'setPosition': {
      const g = cloneGeometry(geometryIn());
      const selection = get('Selection');
      const position = get('Position');
      const offset = get('Offset');
      const usePosition = node.props.usePosition === true;
      pointContexts(g).forEach((ctx, i) => {
        if (!toBool(evalField(selection, ctx), true)) return;
        const base = usePosition ? toVec3(evalField(position, ctx), ctx.position) : ctx.position;
        const off = toVec3(evalField(offset, ctx));
        g.mesh.vertices[i] = [base[0] + off[0], base[1] + off[1], base[2] + off[2]];
      });
      return { Geometry: g };
    }
    case 'deleteGeometry':
    case 'separateGeometry': {
      const g = geometryIn();
      const selection = get('Selection');
      const domain = prop('domain', 'point');
      const split = (keepSelected: boolean): GeometryValue => {
        if (domain === 'face' && node.type === 'deleteGeometry') {
          const out = cloneGeometry(g);
          const contexts = faceContexts(g);
          out.mesh.faces = g.mesh.faces.filter(
            (_, i) => toBool(evalField(selection, contexts[i] as FieldContext)) !== keepSelected,
          );
          if (out.mesh.faceMaterialIndices) {
            out.mesh.faceMaterialIndices = out.mesh.faceMaterialIndices.filter(
              (_, i) => toBool(evalField(selection, contexts[i] as FieldContext)) !== keepSelected,
            );
          }
          return out;
        }
        const contexts = pointContexts(g);
        const keep = g.mesh.vertices.map(
          (_, i) =>
            toBool(
              evalField(selection, contexts[i] as FieldContext),
              node.type === 'separateGeometry',
            ) === keepSelected,
        );
        const remap = new Map<number, number>();
        const vertices: Vec3[] = [];
        g.mesh.vertices.forEach((v, i) => {
          if (keep[i]) {
            remap.set(i, vertices.length);
            vertices.push([...v] as Vec3);
          }
        });
        const faces = g.mesh.faces
          .filter((face) => face.every((v) => keep[v]))
          .map((face) => face.map((v) => remap.get(v) as number));
        const out = geometryFromMesh({
          vertices,
          faces,
          ...(g.mesh.shadeSmooth !== undefined ? { shadeSmooth: g.mesh.shadeSmooth } : {}),
        });
        for (const [name, attr] of Object.entries(g.attributes)) {
          if (attr.domain === 'point')
            out.attributes[name] = { ...attr, values: attr.values.filter((_, i) => keep[i]) };
          else if (attr.domain === 'instance')
            out.attributes[name] = { ...attr, values: [...attr.values] };
        }
        out.instances = cloneGeometry(g).instances;
        return out;
      };
      if (node.type === 'deleteGeometry') return { Geometry: split(false) };
      return { Selection: split(true), Inverted: split(false) };
    }
    case 'duplicateElements': {
      const g = geometryIn();
      const amount = Math.max(0, Math.min(1000, Math.floor(scalar('Amount', 1))));
      const selection = get('Selection');
      const contexts = pointContexts(g);
      const selected = g.mesh.vertices.filter((_, i) =>
        toBool(evalField(selection, contexts[i] as FieldContext), true),
      );
      let out = cloneGeometry(g);
      for (let copy = 0; copy < amount; copy++) {
        out = joinGeometries(
          out,
          geometryFromMesh({ vertices: selected.map((v) => [...v] as Vec3), faces: [] }),
          env.warnings,
        );
      }
      return { Geometry: out };
    }
    case 'mergeByDistance': {
      const g = cloneGeometry(geometryIn());
      const distance = Math.max(0, scalar('Distance', 0.001));
      const remap: number[] = [];
      const vertices: Vec3[] = [];
      g.mesh.vertices.forEach((v) => {
        const found = vertices.findIndex(
          (u) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) <= distance,
        );
        if (found >= 0) remap.push(found);
        else {
          remap.push(vertices.length);
          vertices.push([...v] as Vec3);
        }
      });
      g.mesh.vertices = vertices;
      g.mesh.faces = g.mesh.faces
        .map((face) => [...new Set(face.map((v) => remap[v] as number))])
        .filter((face) => face.length >= 3);
      for (const attr of Object.values(g.attributes)) {
        if (attr.domain === 'point')
          attr.values = vertices.map((_, i) => attr.values[remap.indexOf(i)] ?? 0);
      }
      return { Geometry: g };
    }
    case 'boundingBox': {
      const g = realizeGeometry(geometryIn(), env.warnings);
      if (g.mesh.vertices.length === 0)
        return { 'Bounding Box': emptyGeometry(), Min: [0, 0, 0], Max: [0, 0, 0] };
      const min: Vec3 = [Infinity, Infinity, Infinity];
      const max: Vec3 = [-Infinity, -Infinity, -Infinity];
      for (const v of g.mesh.vertices)
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis] as number, v[axis] as number);
          max[axis] = Math.max(max[axis] as number, v[axis] as number);
        }
      const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
      const size: Vec3 = [
        max[0] - min[0] || 0.001,
        max[1] - min[1] || 0.001,
        max[2] - min[2] || 0.001,
      ];
      return {
        'Bounding Box': geometryFromMesh(
          transformMesh(primitiveMesh('cube'), center, [0, 0, 0], size),
        ),
        Min: min,
        Max: max,
      };
    }
    case 'realizeInstances':
      return { Geometry: realizeGeometry(geometryIn(), env.warnings) };
    case 'geometryToInstance': {
      const g = realizeGeometry(geometryIn(), env.warnings);
      const out = emptyGeometry();
      out.instances = [
        { mesh: g.mesh, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      ];
      return { Instances: out };
    }
    case 'setShadeSmooth': {
      const g = cloneGeometry(geometryIn());
      const selection = get('Shade Smooth');
      g.mesh.shadeSmooth = toBool(
        evalField(
          selection,
          pointContexts(g)[0] ?? {
            index: 0,
            position: [0, 0, 0],
            normal: [0, 1, 0],
            attributes: {},
            domain: 'point',
          },
        ),
        true,
      );
      return { Geometry: g };
    }
    case 'setMaterialIndex': {
      const g = cloneGeometry(geometryIn());
      const selection = get('Selection');
      const indexValue = get('Material Index');
      const contexts = faceContexts(g);
      g.mesh.faceMaterialIndices = g.mesh.faces.map((_, i) => {
        const ctx = contexts[i] as FieldContext;
        return toBool(evalField(selection, ctx), true)
          ? Math.max(0, Math.floor(toNumber(evalField(indexValue, ctx))))
          : (g.mesh.faceMaterialIndices?.[i] ?? 0);
      });
      return { Geometry: g };
    }
    case 'distributePointsOnFaces': {
      const g = geometryIn('Mesh');
      const density = Math.max(0, scalar('Density', 10));
      const seed = Math.floor(scalar('Seed'));
      const vertices: Vec3[] = [];
      const normals: Vec3[] = [];
      let counter = 0;
      for (const face of g.mesh.faces) {
        // Fan-triangulate; count ∝ area × density, seeded barycentric samples.
        for (let i = 1; i + 1 < face.length; i++) {
          const a = g.mesh.vertices[face[0] as number] as Vec3;
          const b = g.mesh.vertices[face[i] as number] as Vec3;
          const c = g.mesh.vertices[face[i + 1] as number] as Vec3;
          const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          const cross: Vec3 = [
            ab[1] * ac[2] - ab[2] * ac[1],
            ab[2] * ac[0] - ab[0] * ac[2],
            ab[0] * ac[1] - ab[1] * ac[0],
          ];
          const area = Math.hypot(cross[0], cross[1], cross[2]) / 2;
          const count = Math.min(MAX_INSTANCES - vertices.length, Math.round(area * density));
          const nLen = Math.hypot(cross[0], cross[1], cross[2]) || 1;
          for (let s = 0; s < count; s++) {
            const r1 = Math.sqrt(hash01(seed, counter, 11));
            const r2 = hash01(seed, counter, 12);
            const wa = 1 - r1;
            const wb = r1 * (1 - r2);
            const wc = r1 * r2;
            vertices.push([
              a[0] * wa + b[0] * wb + c[0] * wc,
              a[1] * wa + b[1] * wb + c[1] * wc,
              a[2] * wa + b[2] * wb + c[2] * wc,
            ]);
            normals.push([cross[0] / nLen, cross[1] / nLen, cross[2] / nLen]);
            counter++;
          }
          if (vertices.length >= MAX_INSTANCES)
            env.warnings.push(`Distribute Points capped at ${MAX_INSTANCES} points`);
        }
      }
      const out = geometryFromMesh({ vertices, faces: [] });
      out.attributes.id = { domain: 'point', type: 'int', values: vertices.map((_, i) => i) };
      out.attributes.normal = { domain: 'point', type: 'vector', values: normals };
      return {
        Points: out,
        Normal: fieldOf((ctx) => (ctx.attributes.normal?.values[ctx.index] as Vec3) ?? ctx.normal),
      };
    }
    case 'instanceOnPoints': {
      const points = geometryIn('Points');
      const instanceGeo = realizeGeometry(geometryIn('Instance'), env.warnings);
      const selection = get('Selection');
      const rotation = get('Rotation');
      const scale = get('Scale');
      const out = emptyGeometry();
      const contexts = pointContexts(points);
      points.mesh.vertices.forEach((position, i) => {
        if (out.instances.length >= MAX_INSTANCES) return;
        const ctx = contexts[i] as FieldContext;
        if (!toBool(evalField(selection, ctx), true)) return;
        out.instances.push({
          mesh: instanceGeo.mesh,
          position: [...position] as Vec3,
          rotation: toVec3(evalField(rotation, ctx)),
          scale: toVec3(evalField(scale, ctx), [1, 1, 1]),
        });
      });
      if (points.mesh.vertices.length > MAX_INSTANCES)
        env.warnings.push(`Instance on Points capped at ${MAX_INSTANCES} instances`);
      for (const [name, attr] of Object.entries(points.attributes)) {
        if (attr.domain === 'point')
          out.attributes[name] = {
            domain: 'instance',
            type: attr.type,
            values: [...attr.values].slice(0, out.instances.length),
          };
      }
      return { Instances: out };
    }
    case 'rotateInstances':
    case 'scaleInstances':
    case 'translateInstances': {
      const g = cloneGeometry(geometryIn('Instances'));
      const selection = get('Selection');
      const value = get(
        node.type === 'rotateInstances'
          ? 'Rotation'
          : node.type === 'scaleInstances'
            ? 'Scale'
            : 'Translation',
      );
      const contexts = instanceContexts(g);
      g.instances.forEach((instance, i) => {
        const ctx = contexts[i] as FieldContext;
        if (!toBool(evalField(selection, ctx), true)) return;
        const v = toVec3(
          evalField(value, ctx),
          node.type === 'scaleInstances' ? [1, 1, 1] : [0, 0, 0],
        );
        if (node.type === 'rotateInstances')
          instance.rotation = [
            instance.rotation[0] + v[0],
            instance.rotation[1] + v[1],
            instance.rotation[2] + v[2],
          ];
        else if (node.type === 'scaleInstances')
          instance.scale = [
            instance.scale[0] * v[0],
            instance.scale[1] * v[1],
            instance.scale[2] * v[2],
          ];
        else
          instance.position = [
            instance.position[0] + v[0],
            instance.position[1] + v[1],
            instance.position[2] + v[2],
          ];
      });
      return { Instances: g };
    }
    case 'instancesToPoints': {
      const g = geometryIn('Instances');
      const out = geometryFromMesh({
        vertices: g.instances.map((i) => [...i.position] as Vec3),
        faces: [],
      });
      out.attributes.id = { domain: 'point', type: 'int', values: g.instances.map((_, i) => i) };
      return { Points: out };
    }
    case 'storeNamedAttribute': {
      const g = cloneGeometry(geometryIn());
      const name = text('Name') || 'attribute';
      const domain = (prop('domain', 'point') === 'face' ? 'face' : 'point') as GeometryDomain;
      const dataType = prop('dataType', 'float') as AttributeType;
      const selection = get('Selection');
      const value = dataType === 'vector' || dataType === 'color' ? get('Vector') : get('Value');
      const contexts = domain === 'face' ? faceContexts(g) : pointContexts(g);
      const existing = g.attributes[name];
      const values = contexts.map((ctx, i) => {
        if (!toBool(evalField(selection, ctx), true)) {
          return (
            (existing?.domain === domain ? existing.values[i] : undefined) ??
            (dataType === 'vector' || dataType === 'color'
              ? ([0, 0, 0] as Vec3)
              : dataType === 'bool'
                ? false
                : 0)
          );
        }
        const raw = evalField(value, ctx);
        return dataType === 'vector' || dataType === 'color'
          ? toVec3(raw)
          : dataType === 'bool'
            ? toBool(raw)
            : dataType === 'int'
              ? Math.floor(toNumber(raw))
              : toNumber(raw);
      });
      g.attributes[name] = { domain, type: dataType, values };
      return { Geometry: g };
    }
    case 'removeNamedAttribute': {
      const g = cloneGeometry(geometryIn());
      delete g.attributes[text('Name')];
      return { Geometry: g };
    }
    case 'captureAttribute': {
      const g = cloneGeometry(geometryIn());
      const value = get('Value');
      const contexts = pointContexts(g);
      const captured = contexts.map((ctx) => toNumber(evalField(value, ctx)));
      g.attributes.__captured = { domain: 'point', type: 'float', values: captured };
      return {
        Geometry: g,
        Attribute: fieldOf((ctx) => {
          const attr = ctx.attributes.__captured;
          return attr?.domain === ctx.domain ? toNumber(attr.values[ctx.index] as FieldValue) : 0;
        }),
      };
    }
    case 'attributeStatistic': {
      const g = geometryIn();
      const selection = get('Selection');
      const attribute = get('Attribute');
      const values = pointContexts(g)
        .filter((ctx) => toBool(evalField(selection, ctx), true))
        .map((ctx) => toNumber(evalField(attribute, ctx)));
      if (values.length === 0) return { Mean: 0, Min: 0, Max: 0, Sum: 0 };
      const sum = values.reduce((a, b) => a + b, 0);
      return {
        Mean: sum / values.length,
        Min: Math.min(...values),
        Max: Math.max(...values),
        Sum: sum,
      };
    }
    case 'sampleIndex': {
      const g = geometryIn();
      const value = get('Value');
      const index = Math.max(0, Math.floor(scalar('Index')));
      const contexts = pointContexts(g);
      const ctx = contexts[Math.min(index, Math.max(0, contexts.length - 1))];
      return { Value: ctx ? toNumber(evalField(value, ctx)) : 0 };
    }
    default:
      env.warnings.push(`Unknown geometry node type "${node.type}"`);
      return {};
  }
}

export interface GeometryEvaluation {
  geometry: GeometryValue;
  mesh: BlenderMesh;
  warnings: string[];
  viewer: GeometryValue | null;
  nodeCounts: Array<{
    nodeId: string;
    type: string;
    vertices: number;
    faces: number;
    instances: number;
  }>;
  spreadsheet: {
    point: Array<Record<string, FieldValue>>;
    face: Array<Record<string, FieldValue>>;
    instance: Array<Record<string, FieldValue>>;
    attributeNames: string[];
  };
}

function spreadsheetOf(g: GeometryValue, cap = 200): GeometryEvaluation['spreadsheet'] {
  const rows = (domain: GeometryDomain, contexts: FieldContext[]) =>
    contexts.slice(0, cap).map((ctx) => {
      const row: Record<string, FieldValue> = {
        index: ctx.index,
        position: ctx.position,
      };
      for (const [name, attr] of Object.entries(g.attributes)) {
        if (attr.domain === domain && !name.startsWith('__')) {
          row[name] = (attr.values[ctx.index] ?? 0) as FieldValue;
        }
      }
      return row;
    });
  return {
    point: rows('point', pointContexts(g)),
    face: rows('face', faceContexts(g)),
    instance: rows('instance', instanceContexts(g)),
    attributeNames: Object.keys(g.attributes).filter((n) => !n.startsWith('__')),
  };
}

export function evaluateGeometryGroup(
  document: BlenderSceneDocument,
  group: BlenderGeometryNodeGroup,
  inputMesh: BlenderMesh,
  options: {
    object?: BlenderObject | null;
    inputs?: Record<string, BlenderGeometrySocketValue>;
    isViewport?: boolean;
    frame?: number;
  } = {},
): GeometryEvaluation {
  const env: EvalEnv = {
    document,
    object: options.object ?? null,
    inputGeometry: geometryFromMesh(inputMesh),
    interfaceInputs: options.inputs ?? {},
    group,
    warnings: [],
    viewer: null,
    isViewport: options.isViewport ?? true,
    frame: options.frame ?? 1,
  };
  const outputs = new Map<string, Record<string, SocketValue>>();
  const nodeCounts: GeometryEvaluation['nodeCounts'] = [];
  const visiting = new Set<string>();

  const evaluate = (node: BlenderGeometryNode): Record<string, SocketValue> => {
    const cached = outputs.get(node.id);
    if (cached) return cached;
    if (visiting.has(node.id)) {
      env.warnings.push(`Cycle detected at node "${node.name}"`);
      return {};
    }
    visiting.add(node.id);
    const definition = geometryNodeDefinition(node.type);
    const inputs: Record<string, SocketValue> = {};
    for (const socket of definition?.inputs ?? []) {
      const link = group.links.find((l) => l.toNode === node.id && l.toSocket === socket.name);
      if (link) {
        const source = group.nodes.find((n) => n.id === link.fromNode);
        if (source) {
          const sourceOutputs = evaluate(source);
          if (link.fromSocket in sourceOutputs)
            inputs[socket.name] = sourceOutputs[link.fromSocket] as SocketValue;
        }
      }
      if (!(socket.name in inputs)) {
        const stored = node.inputs[socket.name] ?? socket.default;
        if (stored !== undefined) inputs[socket.name] = stored as FieldValue;
      }
    }
    // Group Input exposes interface sockets dynamically.
    let result: Record<string, SocketValue>;
    if (node.muted) {
      const geometrySocket = definition?.inputs.find((s) => s.type === 'geometry');
      const passthrough = geometrySocket ? inputs[geometrySocket.name] : undefined;
      result = {};
      for (const socket of definition?.outputs ?? []) {
        result[socket.name] =
          socket.type === 'geometry' && isGeometry(passthrough)
            ? passthrough
            : ((socket.default ?? 0) as FieldValue);
      }
    } else {
      result = evaluateNode(node, inputs, env);
    }
    visiting.delete(node.id);
    outputs.set(node.id, result);
    const firstGeometry = Object.values(result).find(isGeometry);
    nodeCounts.push({
      nodeId: node.id,
      type: node.type,
      vertices: firstGeometry?.mesh.vertices.length ?? 0,
      faces: firstGeometry?.mesh.faces.length ?? 0,
      instances: firstGeometry?.instances.length ?? 0,
    });
    return result;
  };

  const outputNode = group.nodes.find((n) => n.type === 'groupOutput');
  let geometry: GeometryValue;
  if (outputNode) {
    const result = evaluate(outputNode);
    geometry = isGeometry(result.Geometry) ? result.Geometry : cloneGeometry(env.inputGeometry);
  } else {
    env.warnings.push('Geometry node group has no Group Output node');
    geometry = cloneGeometry(env.inputGeometry);
  }
  // Evaluate viewer branches not feeding the output.
  for (const node of group.nodes) if (node.type === 'viewer') evaluate(node);

  const realized = realizeGeometry(geometry, env.warnings);
  return {
    geometry,
    mesh: realized.mesh,
    warnings: [...new Set(env.warnings)],
    viewer: env.viewer,
    nodeCounts,
    spreadsheet: spreadsheetOf(env.viewer ?? geometry),
  };
}

let idCounter = 0;
const nextId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

export function defaultGeometryNodeGroup(name = 'Geometry Nodes'): BlenderGeometryNodeGroup {
  const input: BlenderGeometryNode = {
    id: 'group-input',
    type: 'groupInput',
    name: 'Group Input',
    x: 0,
    y: 0,
    inputs: {},
    props: {},
  };
  const output: BlenderGeometryNode = {
    id: 'group-output',
    type: 'groupOutput',
    name: 'Group Output',
    x: 320,
    y: 0,
    inputs: {},
    props: {},
  };
  return {
    id: nextId('geo-group'),
    name,
    fakeUser: false,
    interface: {
      inputs: [{ name: 'Geometry', type: 'geometry' }],
      outputs: [{ name: 'Geometry', type: 'geometry' }],
    },
    nodes: [input, output],
    links: [
      {
        id: nextId('link'),
        fromNode: input.id,
        fromSocket: 'Geometry',
        toNode: output.id,
        toSocket: 'Geometry',
      },
    ],
  };
}

export function normalizeGeometryNodeGroups(document: BlenderSceneDocument): void {
  const groups = Array.isArray(document.geometryNodeGroups) ? document.geometryNodeGroups : [];
  const seen = new Set<string>();
  document.geometryNodeGroups = groups
    .filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string')
    .map((g) => {
      let id = g.id;
      while (seen.has(id)) id = nextId('geo-group');
      seen.add(id);
      const nodes = (Array.isArray(g.nodes) ? g.nodes : []).filter(
        (n) => n && typeof n.id === 'string' && geometryNodeDefinition(n.type),
      );
      const nodeIds = new Set(nodes.map((n) => n.id));
      return {
        id,
        name: g.name.slice(0, 200) || 'Geometry Nodes',
        fakeUser: g.fakeUser === true,
        interface: {
          inputs:
            Array.isArray(g.interface?.inputs) && g.interface.inputs.length > 0
              ? g.interface.inputs
              : [{ name: 'Geometry', type: 'geometry' as const }],
          outputs:
            Array.isArray(g.interface?.outputs) && g.interface.outputs.length > 0
              ? g.interface.outputs
              : [{ name: 'Geometry', type: 'geometry' as const }],
        },
        nodes: nodes.map((n) => ({
          ...n,
          name: typeof n.name === 'string' ? n.name.slice(0, 200) : n.type,
          x: Number.isFinite(n.x) ? n.x : 0,
          y: Number.isFinite(n.y) ? n.y : 0,
          inputs: n.inputs && typeof n.inputs === 'object' ? n.inputs : {},
          props: n.props && typeof n.props === 'object' ? n.props : {},
        })),
        links: (Array.isArray(g.links) ? g.links : []).filter(
          (l) => l && nodeIds.has(l.fromNode) && nodeIds.has(l.toNode),
        ),
      };
    });
}

export type GeometryNodeOperator =
  | 'create'
  | 'duplicate'
  | 'rename'
  | 'delete'
  | 'toggleFakeUser'
  | 'purgeUnused'
  | 'addNode'
  | 'removeNode'
  | 'duplicateNode'
  | 'toggleMute'
  | 'link'
  | 'unlink'
  | 'setInput'
  | 'setProp'
  | 'moveNode'
  | 'autoLayout'
  | 'addInterfaceSocket'
  | 'removeInterfaceSocket'
  | 'renameInterfaceSocket';

export interface GeometryNodeOperatorOptions {
  groupId?: string;
  name?: string;
  nodeId?: string;
  nodeType?: string;
  x?: number;
  y?: number;
  socket?: string;
  value?: BlenderGeometrySocketValue;
  prop?: string;
  propValue?: string | number | boolean;
  link?: { fromNode: string; fromSocket: string; toNode: string; toSocket: string };
  linkId?: string;
  socketType?: BlenderGeometrySocketType;
  direction?: 'inputs' | 'outputs';
}

export function applyGeometryNodeOperator(
  document: BlenderSceneDocument,
  operator: GeometryNodeOperator,
  options: GeometryNodeOperatorOptions = {},
): { group: BlenderGeometryNodeGroup | null } {
  normalizeGeometryNodeGroups(document);
  const groups = document.geometryNodeGroups as BlenderGeometryNodeGroup[];
  const uniqueName = (base: string) => {
    let name = base;
    let i = 1;
    while (groups.some((g) => g.name === name)) name = `${base}.${String(i++).padStart(3, '0')}`;
    return name;
  };
  const requireGroup = (): BlenderGeometryNodeGroup => {
    const group = groups.find((g) => g.id === options.groupId) ?? groups[0];
    if (!group) throw new Error('Geometry node group not found');
    return group;
  };

  switch (operator) {
    case 'create': {
      const group = defaultGeometryNodeGroup(uniqueName(options.name?.trim() || 'Geometry Nodes'));
      groups.push(group);
      return { group };
    }
    case 'duplicate': {
      const source = requireGroup();
      const copy: BlenderGeometryNodeGroup = JSON.parse(
        JSON.stringify(source),
      ) as BlenderGeometryNodeGroup;
      copy.id = nextId('geo-group');
      copy.name = uniqueName(`${source.name} Copy`);
      groups.push(copy);
      return { group: copy };
    }
    case 'rename': {
      const group = requireGroup();
      if (options.name?.trim()) group.name = uniqueName(options.name.trim());
      return { group };
    }
    case 'delete': {
      const group = requireGroup();
      const inUse = document.objects.some((o) =>
        o.modifiers?.some((m) => m.type === 'geometryNodes' && m.groupId === group.id),
      );
      if (inUse) throw new Error('Geometry node group is used by a modifier');
      document.geometryNodeGroups = groups.filter((g) => g.id !== group.id);
      return { group: null };
    }
    case 'toggleFakeUser': {
      const group = requireGroup();
      group.fakeUser = !group.fakeUser;
      return { group };
    }
    case 'purgeUnused': {
      const used = new Set(
        document.objects.flatMap((o) =>
          (o.modifiers ?? []).flatMap((m) =>
            m.type === 'geometryNodes' && m.groupId ? [m.groupId] : [],
          ),
        ),
      );
      document.geometryNodeGroups = groups.filter((g) => g.fakeUser || used.has(g.id));
      return { group: document.geometryNodeGroups[0] ?? null };
    }
    case 'addInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      const name = options.name?.trim() || 'Value';
      if (group.interface[direction].some((s) => s.name === name))
        throw new Error(`Socket "${name}" already exists`);
      group.interface[direction].push({
        name,
        type: options.socketType ?? 'float',
        ...(options.value !== undefined ? { default: options.value } : {}),
      });
      return { group };
    }
    case 'removeInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      group.interface[direction] = group.interface[direction].filter(
        (s) => s.name !== options.name,
      );
      return { group };
    }
    case 'renameInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      const socket = group.interface[direction].find((s) => s.name === options.socket);
      if (!socket || !options.name?.trim()) throw new Error('Interface socket not found');
      socket.name = options.name.trim();
      return { group };
    }
    default: {
      const group = requireGroup();
      applyTreeOperator(group, operator, options);
      return { group };
    }
  }
}

function applyTreeOperator(
  group: BlenderGeometryNodeGroup,
  operator: GeometryNodeOperator,
  options: GeometryNodeOperatorOptions,
): void {
  switch (operator) {
    case 'addNode': {
      const definition = geometryNodeDefinition(options.nodeType ?? '');
      if (!definition) throw new Error(`Unknown geometry node type "${options.nodeType}"`);
      const node: BlenderGeometryNode = {
        id: nextId('node'),
        type: definition.type,
        name: definition.label,
        x: options.x ?? group.nodes.length * 40,
        y: options.y ?? 0,
        inputs: Object.fromEntries(
          definition.inputs.flatMap((s) => (s.default !== undefined ? [[s.name, s.default]] : [])),
        ),
        props: { ...(definition.props ?? {}) },
      };
      group.nodes.push(node);
      return;
    }
    case 'removeNode': {
      group.nodes = group.nodes.filter((n) => n.id !== options.nodeId);
      group.links = group.links.filter(
        (l) => l.fromNode !== options.nodeId && l.toNode !== options.nodeId,
      );
      return;
    }
    case 'duplicateNode': {
      const source = group.nodes.find((n) => n.id === options.nodeId);
      if (!source) throw new Error('Node not found');
      const copy: BlenderGeometryNode = JSON.parse(JSON.stringify(source)) as BlenderGeometryNode;
      copy.id = nextId('node');
      copy.x += 40;
      copy.y += 40;
      group.nodes.push(copy);
      return;
    }
    case 'toggleMute': {
      const node = group.nodes.find((n) => n.id === options.nodeId);
      if (node) node.muted = !node.muted;
      return;
    }
    case 'link': {
      if (!options.link) throw new Error('Link required');
      const { fromNode, fromSocket, toNode, toSocket } = options.link;
      const source = group.nodes.find((n) => n.id === fromNode);
      const target = group.nodes.find((n) => n.id === toNode);
      if (!source || !target) throw new Error('Link node not found');
      const outType =
        geometryNodeDefinition(source.type)?.outputs.find((s) => s.name === fromSocket)?.type ??
        group.interface.inputs.find((s) => s.name === fromSocket)?.type;
      const inType =
        geometryNodeDefinition(target.type)?.inputs.find((s) => s.name === toSocket)?.type ??
        group.interface.outputs.find((s) => s.name === toSocket)?.type;
      if (!outType || !inType) throw new Error('Link socket not found');
      const compatible =
        outType === inType ||
        (outType !== 'geometry' &&
          inType !== 'geometry' &&
          outType !== 'string' &&
          inType !== 'string' &&
          outType !== 'object' &&
          inType !== 'object' &&
          outType !== 'material' &&
          inType !== 'material');
      if (!compatible) throw new Error(`Cannot link ${outType} to ${inType}`);
      group.links = group.links.filter((l) => !(l.toNode === toNode && l.toSocket === toSocket));
      group.links.push({ id: nextId('link'), fromNode, fromSocket, toNode, toSocket });
      return;
    }
    case 'unlink': {
      group.links = group.links.filter((l) => l.id !== options.linkId);
      return;
    }
    case 'setInput': {
      const node = group.nodes.find((n) => n.id === options.nodeId);
      if (!node || !options.socket || options.value === undefined)
        throw new Error('Node input required');
      node.inputs[options.socket] = options.value;
      return;
    }
    case 'setProp': {
      const node = group.nodes.find((n) => n.id === options.nodeId);
      if (!node || !options.prop || options.propValue === undefined)
        throw new Error('Node property required');
      node.props[options.prop] = options.propValue;
      return;
    }
    case 'moveNode': {
      const node = group.nodes.find((n) => n.id === options.nodeId);
      if (node) {
        if (options.x !== undefined) node.x = options.x;
        if (options.y !== undefined) node.y = options.y;
      }
      return;
    }
    case 'autoLayout': {
      const depth = new Map<string, number>();
      const compute = (id: string, seen: Set<string>): number => {
        if (depth.has(id)) return depth.get(id) as number;
        if (seen.has(id)) return 0;
        seen.add(id);
        const incoming = group.links.filter((l) => l.toNode === id);
        const d =
          incoming.length === 0
            ? 0
            : Math.max(...incoming.map((l) => compute(l.fromNode, seen))) + 1;
        depth.set(id, d);
        return d;
      };
      const rows = new Map<number, number>();
      for (const node of group.nodes) {
        const d = compute(node.id, new Set());
        const row = rows.get(d) ?? 0;
        rows.set(d, row + 1);
        node.x = d * 240;
        node.y = row * 160;
      }
      return;
    }
    default:
      throw new Error(`Unsupported operator ${operator}`);
  }
}

export function geometryNodeGroupUsers(document: BlenderSceneDocument, groupId: string): number {
  return document.objects.reduce(
    (count, o) =>
      count +
      (o.modifiers?.filter((m) => m.type === 'geometryNodes' && m.groupId === groupId).length ?? 0),
    0,
  );
}
