import type { BlenderPaintPalette, Vec3 } from '../scene-types';
import { clampSculptValue, type SculptFalloff } from '../sculpt';
import type { BrushTexture } from '../sculpt-texture';

export const clamp = clampSculptValue;

export type PaintMode = 'vertex' | 'weight';

export type PaintTool = 'draw' | 'blur' | 'smear' | 'fill' | 'gradient';

export type PaintBlendMode =
  'mix' | 'add' | 'subtract' | 'multiply' | 'screen' | 'darken' | 'lighten' | 'difference';

export const PAINT_TOOLS: PaintTool[] = ['draw', 'blur', 'smear', 'fill', 'gradient'];

export const PAINT_BLEND_MODES: PaintBlendMode[] = [
  'mix',
  'add',
  'subtract',
  'multiply',
  'screen',
  'darken',
  'lighten',
  'difference',
];

export interface PaintBrush {
  mode: PaintMode;
  tool: PaintTool;
  radius: number;
  /** 0..1 per-dab application strength. */
  strength: number;
  falloff: SculptFalloff;
  falloffCurve?: number[] | undefined;
  spacing: number;
  symmetry: [boolean, boolean, boolean];
  radialCount?: number | undefined;
  radialAxis?: 0 | 1 | 2 | undefined;
  tileOffsets?: Vec3 | undefined;
  /** Vertex paint colour (linear RGB 0..1). */
  color: Vec3;
  /** Gradient end colour / weight. */
  color2: Vec3;
  blend: PaintBlendMode;
  /** Weight paint target value 0..1 (draw/fill), gradient start. */
  weight: number;
  weight2: number;
  /** Vertex group painted in weight mode; created when missing. */
  group: string;
  /** Weight paint: renormalise all unlocked groups per painted
   * vertex so weights sum to 1 (Blender auto-normalize). */
  autoNormalize: boolean;
  /** Gradient direction axis (object-local). */
  gradientAxis: 0 | 1 | 2;
  /** Texture mask multiplying paint weight (slice 19). */
  texture?: BrushTexture | undefined;
}

export const DEFAULT_PALETTE: BlenderPaintPalette = {
  name: 'Default',
  colors: [
    [0.8, 0.1, 0.1],
    [0.9, 0.45, 0.1],
    [0.95, 0.8, 0.15],
    [0.25, 0.7, 0.25],
    [0.15, 0.55, 0.85],
    [0.35, 0.25, 0.8],
    [0.85, 0.4, 0.7],
    [0.95, 0.95, 0.95],
    [0.5, 0.5, 0.5],
    [0.1, 0.1, 0.1],
  ],
};

export type PaintOperator =
  | 'dirtyVertexColors'
  | 'vertexColorFromMaterial'
  | 'clearVertexColors'
  | 'invertVertexColors'
  | 'smoothVertexColors'
  | 'normalizeAllWeights'
  | 'normalizeGroupWeights'
  | 'invertWeights'
  | 'cleanWeights'
  | 'limitTotalWeights'
  | 'smoothWeights'
  | 'mirrorWeights'
  | 'assignWeight'
  | 'removeWeight';

export const PAINT_OPERATORS: PaintOperator[] = [
  'dirtyVertexColors',
  'vertexColorFromMaterial',
  'clearVertexColors',
  'invertVertexColors',
  'smoothVertexColors',
  'normalizeAllWeights',
  'normalizeGroupWeights',
  'invertWeights',
  'cleanWeights',
  'limitTotalWeights',
  'smoothWeights',
  'mirrorWeights',
  'assignWeight',
  'removeWeight',
];

export interface PaintOperatorOptions {
  group?: string | undefined;
  /** Material base colour for vertexColorFromMaterial (linear RGB). */
  color?: Vec3 | undefined;
  /** dirtyVertexColors blur iterations / smooth iterations. */
  iterations?: number | undefined;
  /** cleanWeights threshold, limitTotalWeights max groups. */
  threshold?: number | undefined;
  limit?: number | undefined;
  /** assignWeight value. */
  weight?: number | undefined;
}
