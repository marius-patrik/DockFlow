import type {
  BlenderGeometrySocketType,
  BlenderGeometrySocketValue,
  BlenderMesh,
} from '../scene-types';
import type { FieldValue, GeometryValue } from './geometry-node-catalogue';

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
