import type {
  BlenderGreasePencil,
  BlenderGreasePencilEffectType,
  BlenderGreasePencilKeyframe,
  BlenderGreasePencilLayer,
  BlenderGreasePencilMaterial,
  BlenderGreasePencilModifierType,
  BlenderGreasePencilPreset,
  BlenderGreasePencilStroke,
  Vec3,
} from '../scene-types';
import type { GreasePencilFillOptions, GreasePencilFillResult } from './flood-fill';
import type {
  GreasePencilBrush,
  GreasePencilBrushSettings,
  GreasePencilSculptBrush,
} from './grease-pencil-catalogue';

export interface GreasePencilEvaluation {
  frame: number;
  layers: {
    layerId: string;
    name: string;
    opacity: number;
    blendMode: string;
    strokes: BlenderGreasePencilStroke[];
  }[];
  ghosts: {
    frame: number;
    side: 'before' | 'after';
    opacity: number;
    color: [number, number, number];
    strokes: BlenderGreasePencilStroke[];
  }[];
  effects: { id: string; type: BlenderGreasePencilEffectType; params: number[] }[];
  strokeCount: number;
  pointCount: number;
  warnings: string[];
}

export type GreasePencilOperator =
  | 'addObject'
  | 'deleteObject'
  | 'renameObject'
  | 'addLayer'
  | 'updateLayer'
  | 'moveLayer'
  | 'deleteLayer'
  | 'setActiveLayer'
  | 'addMaterial'
  | 'updateMaterial'
  | 'setActiveMaterial'
  | 'drawStroke'
  | 'fillRegion'
  | 'erase'
  | 'sculptStroke'
  | 'vertexPaint'
  | 'weightPaint'
  | 'insertKeyframe'
  | 'deleteKeyframe'
  | 'duplicateKeyframe'
  | 'addModifier'
  | 'updateModifier'
  | 'moveModifier'
  | 'deleteModifier'
  | 'addEffect'
  | 'updateEffect'
  | 'deleteEffect'
  | 'updateSettings'
  | 'convertToCurve'
  | 'convertToMesh'
  | 'importSvg'
  | 'exportSvg'
  | 'selectStrokes';

export interface GreasePencilOperatorOptions {
  greasePencilId?: string;
  layerId?: string;
  materialId?: string;
  modifierId?: string;
  effectId?: string;
  name?: string;
  preset?: BlenderGreasePencilPreset;
  frame?: number;
  amount?: number;
  brush?: GreasePencilBrush;
  sculptBrush?: GreasePencilSculptBrush;
  positions?: Vec3[];
  pressures?: number[];
  position?: Vec3;
  radius?: number;
  strength?: number;
  color?: [number, number, number, number];
  blank?: boolean;
  keyframeType?: BlenderGreasePencilKeyframe['type'];
  modifierType?: BlenderGreasePencilModifierType;
  effectType?: BlenderGreasePencilEffectType;
  params?: number[];
  svg?: string;
  layer?: Partial<BlenderGreasePencilLayer>;
  material?: Partial<BlenderGreasePencilMaterial>;
  settings?: Partial<BlenderGreasePencil['drawSettings']>;
  onionSkinning?: Partial<BlenderGreasePencil['onionSkinning']>;
  brushSettings?: Partial<GreasePencilBrushSettings>;
  /** Raster fill controls for fillRegion (seed comes from position). */
  fill?: Omit<GreasePencilFillOptions, 'seed'>;
}

export interface GreasePencilOperatorResult {
  message: string;
  evaluation?: GreasePencilEvaluation;
  svg?: string;
  converted?: { vertices: Vec3[]; edges: [number, number][]; faces: number[][] };
  fill?: GreasePencilFillResult;
}
