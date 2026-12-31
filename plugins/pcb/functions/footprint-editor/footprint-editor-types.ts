import type { FootprintGraphicDef, FootprintModelDef, FootprintPadDef } from '../library-files';

export const PAD_TYPES = ['smd', 'thru_hole', 'np_thru_hole', 'connect'] as const;

export type PadType = (typeof PAD_TYPES)[number];

export const PAD_SHAPES = ['rect', 'circle', 'oval', 'roundrect', 'trapezoid', 'custom'] as const;

export type PadShape = (typeof PAD_SHAPES)[number];

export interface EditorPad extends FootprintPadDef {
  type: PadType;
  shape: PadShape;
}

export interface EditableFootprint {
  libId: string; // "Library:Name"
  name: string;
  library: string;
  layer: string;
  description: string;
  keywords: string;
  /** smd | through_hole — mirrors the KiCad `attr` type flag. */
  type: 'smd' | 'through_hole';
  excludeFromBom: boolean;
  excludeFromPosFiles: boolean;
  boardOnly: boolean;
  dnp: boolean;
  pads: EditorPad[];
  graphics: FootprintGraphicDef[];
  models: FootprintModelDef[];
  courtyardClearance: number;
}

export interface CreateFootprintOptions {
  name: string;
  library?: string | undefined;
  type?: 'smd' | 'through_hole' | undefined;
  description?: string | undefined;
  keywords?: string | undefined;
}

export type FootprintWizardKind = 'chip' | 'soic' | 'qfp' | 'qfn' | 'bga' | 'dip' | 'header';

export interface FootprintWizardOptions {
  kind: FootprintWizardKind;
  name: string;
  library?: string | undefined;
  pinCount?: number | undefined;
  rows?: number | undefined;
  cols?: number | undefined;
  pitch?: number | undefined;
  bodyWidth?: number | undefined;
  bodyLength?: number | undefined;
  padWidth?: number | undefined;
  padLength?: number | undefined;
  /** QFN exposed-pad size (square, mm); 0 disables. Default bodyWidth-1. */
  exposedPad?: number | undefined;
  /** Thermal vias in the exposed pad, grid edge count. Default 3. */
  thermalVias?: number | undefined;
  /** BGA balls to omit, e.g. ["A1", "H8"]. */
  depopulate?: string[] | undefined;
}

export interface PadArrayOptions {
  kind: 'grid' | 'linear' | 'circular';
  rows?: number | undefined;
  cols?: number | undefined;
  count?: number | undefined;
  pitchX?: number | undefined;
  pitchY?: number | undefined;
  radius?: number | undefined;
  startAngle?: number | undefined;
  numbering: 'row' | 'column' | 'serpentine' | 'alphanumeric';
  template: EditorPad;
  originX?: number | undefined;
  originY?: number | undefined;
}
