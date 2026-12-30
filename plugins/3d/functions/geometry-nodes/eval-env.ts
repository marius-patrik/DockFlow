import type {
  BlenderGeometryNodeGroup,
  BlenderGeometrySocketValue,
  BlenderObject,
  BlenderSceneDocument,
} from '../scene-types';
import type { GeometryValue } from './geometry-node-catalogue';

export interface EvalEnv {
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
