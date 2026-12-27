/**
 * Drawing document contract (Fusion parity §14, docs/plans/
 * fusion360-editor.md): sheets, views, dimensions and annotations
 * persisted with the design. All lengths are millimetres; sheet
 * positions are sheet millimetres from the sheet's bottom-left corner,
 * view scale is paper mm per model mm (1 = 1:1, 0.5 = 1:2, 2 = 2:1).
 */

export type CadDrawingStandard = 'ISO' | 'ASME';
export type CadDrawingSheetPreset =
  | 'A0'
  | 'A1'
  | 'A2'
  | 'A3'
  | 'A4'
  | 'ANSI-A'
  | 'ANSI-B'
  | 'ANSI-C'
  | 'ANSI-D'
  | 'ANSI-E'
  | 'custom';
export type CadDrawingOrientation =
  'front' | 'back' | 'top' | 'bottom' | 'right' | 'left' | 'isometric' | 'custom';

export interface CadDrawingRevision {
  rev: string;
  date: string;
  description: string;
  author?: string;
  approvedBy?: string;
}

export interface CadDrawingTitleBlock {
  /** Built-in template id or a custom template name. */
  template: string;
  /** Field values; `{property}` placeholders bind to design properties. */
  fields: Record<string, string>;
  /** Extra custom rows rendered under the standard fields. */
  customFields?: Record<string, string>;
}

export interface CadDrawingSheet {
  id: string;
  name: string;
  preset: CadDrawingSheetPreset;
  customWidthMm?: number;
  customHeightMm?: number;
  orientation?: 'landscape' | 'portrait';
  border?: boolean;
  zones?: boolean;
  titleBlock?: CadDrawingTitleBlock;
  revisionTable?: boolean;
  /** Render a 100 mm calibration bar for 1:1 print verification. */
  printCalibration?: boolean;
}

export type CadDrawingViewKind =
  | 'base'
  | 'projected'
  | 'section'
  | 'detail'
  | 'auxiliary'
  | 'break'
  | 'broken-out-section'
  | 'exploded'
  | 'flat-pattern';

export interface CadDrawingSection {
  /** Section plane normal (model space); defaults to the view normal. */
  planeNormal?: [number, number, number];
  /** Plane offset: points with dot(point, normal) beyond it are cut. */
  offsetMm: number;
  mode: 'full' | 'half' | 'offset' | 'broken-out';
  keepSide?: 'below' | 'above';
  /** Offset section: plane offset changes at projected-x boundaries. */
  offsetSteps?: Array<{ untilXMm: number; offsetMm: number }>;
  label: string;
  hatchPattern?: 'ansi31' | 'cross' | 'dots' | 'none';
  hatchAngleDeg?: number;
  hatchScaleMm?: number;
}

export interface CadDrawingView {
  id: string;
  name: string;
  sheetId: string;
  kind: CadDrawingViewKind;
  parentViewId?: string;
  /** Projected views: placement direction relative to the parent. */
  projectedDirection?: 'up' | 'down' | 'left' | 'right';
  orientation: CadDrawingOrientation;
  /** Custom/auxiliary view normal (toward the viewer) + up hint. */
  normal?: [number, number, number];
  up?: [number, number, number];
  /** View centre on the sheet, mm from bottom-left. */
  position: [number, number];
  /** Paper mm per model mm. */
  scale: number;
  style: 'hidden-lines' | 'no-hidden-lines' | 'shaded' | 'shaded-hidden';
  tangentEdges?: 'show' | 'hide' | 'phantom';
  interferenceDisplay?: boolean;
  threadCosmetic?: boolean;
  centreMarks?: boolean;
  centreLines?: boolean;
  sketchOverlay?: boolean;
  section?: CadDrawingSection;
  detail?: {
    shape: 'circle' | 'rectangle';
    /** Boundary centre in model space. */
    centre: [number, number, number];
    radiusMm?: number;
    widthMm?: number;
    heightMm?: number;
    label: string;
  };
  break?: {
    axis: 'horizontal' | 'vertical';
    fromMm: number;
    toMm: number;
    gapMm?: number;
    style: 'straight' | 'curved' | 'zigzag';
  };
  exploded?: {
    factor: number;
    /** Per-instance extra offset in model mm. */
    offsets?: Record<string, [number, number, number]>;
    /** Storyboard (§15) driving the explode factor at a time. */
    storyboardId?: string;
    storyboardTimeSec?: number;
  };
  flatPattern?: { bendAnnotations?: boolean };
}

export type CadDrawingDimensionKind =
  | 'linear-horizontal'
  | 'linear-vertical'
  | 'linear-aligned'
  | 'ordinate'
  | 'diameter'
  | 'radius'
  | 'angle'
  | 'arc-length'
  | 'baseline'
  | 'chain';

export interface CadDrawingTolerance {
  mode: 'none' | 'symmetric' | 'deviation' | 'limits' | 'fit';
  plusMm?: number;
  minusMm?: number;
  upperMm?: number;
  lowerMm?: number;
  /** ISO fit class pair, e.g. `H7/g6`. */
  fitClass?: string;
}

export interface CadDrawingDimension {
  id: string;
  viewId: string;
  kind: CadDrawingDimensionKind;
  /** Model-space anchor points (2 for linear, 3 for angle/arc). */
  points: Array<[number, number, number]>;
  /** Hole feature this dimension/callout is bound to. */
  holeFeatureId?: string;
  /** Paper-mm offset of the dimension line from the anchors. */
  offsetMm?: number;
  prefix?: string;
  suffix?: string;
  /** Manual value override; flagged on the drawing when set. */
  overrideValue?: string;
  tolerance?: CadDrawingTolerance;
  /** Decimal places for the rendered value. */
  precision?: number;
}

export type CadDrawingAnnotationKind =
  'gdt' | 'datum' | 'surface-texture' | 'weld' | 'leader' | 'balloon' | 'note' | 'revision-cloud';

export interface CadDrawingAnnotation {
  id: string;
  viewId?: string;
  kind: CadDrawingAnnotationKind;
  /** Sheet position (or view-relative anchor when viewId is set). */
  position: [number, number];
  /** Model-space anchor the leader/arrow points at. */
  anchor?: [number, number, number];
  text?: string;
  /** GD&T characteristic symbol name, e.g. `flatness`, `position`. */
  symbol?: string;
  toleranceMm?: number;
  datums?: string[];
  modifiers?: string[];
  /** Datum feature letter. */
  datumLetter?: string;
  /** Surface texture: Ra µm, lay direction, cutoff mm. */
  raMicrometers?: number;
  lay?: string;
  cutoffMm?: number;
  weldType?: 'fillet' | 'groove' | 'spot' | 'plug' | 'seam';
  weldSizeMm?: number;
  weldLengthMm?: number;
  tailNote?: string;
  /** Balloon: BOM item number / component instance it labels. */
  bomItem?: number;
  instanceId?: string;
  /** Revision cloud boundary (sheet mm) + delta tag. */
  cloudPoints?: Array<[number, number]>;
  deltaTag?: string;
}

export interface CadDrawingTables {
  bom?: {
    enabled: boolean;
    mode: 'structured' | 'parts-only';
    sort: 'item' | 'name' | 'quantity' | 'mass';
    groupBy?: 'none' | 'material' | 'definition';
    position: [number, number];
  };
  holeTable?: { enabled: boolean; position: [number, number] };
  bendTable?: { enabled: boolean; position: [number, number] };
}

export interface CadDrawing {
  id: string;
  name: string;
  standard: CadDrawingStandard;
  source: 'design' | 'assembly';
  sheets: CadDrawingSheet[];
  views: CadDrawingView[];
  dimensions: CadDrawingDimension[];
  annotations: CadDrawingAnnotation[];
  tables?: CadDrawingTables;
  revisions?: CadDrawingRevision[];
  /** Design properties bound into title blocks / notes. */
  properties?: Record<string, string>;
  /** ISO 2768 general tolerance class, or ASME decimal-place note. */
  generalTolerance?: 'fine' | 'medium' | 'coarse' | 'very-coarse';
  /** Model hash at last generation; mismatch = out of date. */
  generatedHash?: string;
  generatedAt?: string;
}
