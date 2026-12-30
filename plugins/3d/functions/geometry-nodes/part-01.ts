import type {
  BlenderGeometrySocketType,
  BlenderGeometrySocketValue,
  BlenderMesh,
  Vec3,
} from '../scene-types';
import { bool } from './bool';
import { flt } from './flt';
import { geo } from './geo';
import { str } from './str';
import { vec } from './vec';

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

export const MAX_VERTICES = 250_000;

export const MAX_INSTANCES = 50_000;
export { cloneGeometry } from './clone-geometry';
export { faceContexts } from './face-contexts';
export { geometryFromMesh } from './geometry-from-mesh';
export { geometryNodeDefinition } from './geometry-node-definition';
export { hash01 } from './hash01';
export { instanceContexts } from './instance-contexts';
export { isGeometry } from './is-geometry';
export { pointContexts } from './point-contexts';
