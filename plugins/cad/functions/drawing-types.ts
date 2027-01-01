/**
 * Drawing document contract (Fusion parity §14, .agents/requirements/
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
  author?: string | undefined;
  approvedBy?: string | undefined;
}

export interface CadDrawingTitleBlock {
  /** Built-in template id or a custom template name. */
  template: string;
  /** Field values; `{property}` placeholders bind to design properties. */
  fields: Record<string, string>;
  /** Extra custom rows rendered under the standard fields. */
  customFields?: Record<string, string> | undefined;
}

export interface CadDrawingSheet {
  id: string;
  name: string;
  preset: CadDrawingSheetPreset;
  customWidthMm?: number | undefined;
  customHeightMm?: number | undefined;
  orientation?: 'landscape' | 'portrait' | undefined;
  border?: boolean | undefined;
  zones?: boolean | undefined;
  titleBlock?: CadDrawingTitleBlock | undefined;
  revisionTable?: boolean | undefined;
  /** Render a 100 mm calibration bar for 1:1 print verification. */
  printCalibration?: boolean | undefined;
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
  planeNormal?: [number, number, number] | undefined;
  /** Plane offset: points with dot(point, normal) beyond it are cut. */
  offsetMm: number;
  mode: 'full' | 'half' | 'offset' | 'broken-out';
  keepSide?: 'below' | 'above' | undefined;
  /** Offset section: plane offset changes at projected-x boundaries. */
  offsetSteps?: Array<{ untilXMm: number; offsetMm: number }> | undefined;
  label: string;
  hatchPattern?: 'ansi31' | 'cross' | 'dots' | 'none' | undefined;
  hatchAngleDeg?: number | undefined;
  hatchScaleMm?: number | undefined;
}

export interface CadDrawingView {
  id: string;
  name: string;
  sheetId: string;
  kind: CadDrawingViewKind;
  parentViewId?: string | undefined;
  /** Projected views: placement direction relative to the parent. */
  projectedDirection?: 'up' | 'down' | 'left' | 'right' | undefined;
  orientation: CadDrawingOrientation;
  /** Custom/auxiliary view normal (toward the viewer) + up hint. */
  normal?: [number, number, number] | undefined;
  up?: [number, number, number] | undefined;
  /** View centre on the sheet, mm from bottom-left. */
  position: [number, number];
  /** Paper mm per model mm. */
  scale: number;
  style: 'hidden-lines' | 'no-hidden-lines' | 'shaded' | 'shaded-hidden';
  tangentEdges?: 'show' | 'hide' | 'phantom' | undefined;
  interferenceDisplay?: boolean | undefined;
  threadCosmetic?: boolean | undefined;
  centreMarks?: boolean | undefined;
  centreLines?: boolean | undefined;
  sketchOverlay?: boolean | undefined;
  section?: CadDrawingSection | undefined;
  detail?:
    | {
        shape: 'circle' | 'rectangle';
        /** Boundary centre in model space. */
        centre: [number, number, number];
        radiusMm?: number | undefined;
        widthMm?: number | undefined;
        heightMm?: number | undefined;
        label: string;
      }
    | undefined;
  break?:
    | {
        axis: 'horizontal' | 'vertical';
        fromMm: number;
        toMm: number;
        gapMm?: number | undefined;
        style: 'straight' | 'curved' | 'zigzag';
      }
    | undefined;
  exploded?:
    | {
        factor: number;
        /** Per-instance extra offset in model mm. */
        offsets?: Record<string, [number, number, number]> | undefined;
        /** Storyboard (§15) driving the explode factor at a time. */
        storyboardId?: string | undefined;
        storyboardTimeSec?: number | undefined;
      }
    | undefined;
  flatPattern?: { bendAnnotations?: boolean | undefined } | undefined;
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
  plusMm?: number | undefined;
  minusMm?: number | undefined;
  upperMm?: number | undefined;
  lowerMm?: number | undefined;
  /** ISO fit class pair, e.g. `H7/g6`. */
  fitClass?: string | undefined;
}

export interface CadDrawingDimension {
  id: string;
  viewId: string;
  kind: CadDrawingDimensionKind;
  /** Model-space anchor points (2 for linear, 3 for angle/arc). */
  points: Array<[number, number, number]>;
  /** Hole feature this dimension/callout is bound to. */
  holeFeatureId?: string | undefined;
  /** Paper-mm offset of the dimension line from the anchors. */
  offsetMm?: number | undefined;
  prefix?: string | undefined;
  suffix?: string | undefined;
  /** Manual value override; flagged on the drawing when set. */
  overrideValue?: string | undefined;
  tolerance?: CadDrawingTolerance | undefined;
  /** Decimal places for the rendered value. */
  precision?: number | undefined;
}

export type CadDrawingAnnotationKind =
  'gdt' | 'datum' | 'surface-texture' | 'weld' | 'leader' | 'balloon' | 'note' | 'revision-cloud';

export interface CadDrawingAnnotation {
  id: string;
  viewId?: string | undefined;
  kind: CadDrawingAnnotationKind;
  /** Sheet position (or view-relative anchor when viewId is set). */
  position: [number, number];
  /** Model-space anchor the leader/arrow points at. */
  anchor?: [number, number, number] | undefined;
  text?: string | undefined;
  /** GD&T characteristic symbol name, e.g. `flatness`, `position`. */
  symbol?: string | undefined;
  toleranceMm?: number | undefined;
  datums?: string[] | undefined;
  modifiers?: string[] | undefined;
  /** Datum feature letter. */
  datumLetter?: string | undefined;
  /** Surface texture: Ra µm, lay direction, cutoff mm. */
  raMicrometers?: number | undefined;
  lay?: string | undefined;
  cutoffMm?: number | undefined;
  weldType?: 'fillet' | 'groove' | 'spot' | 'plug' | 'seam' | undefined;
  weldSizeMm?: number | undefined;
  weldLengthMm?: number | undefined;
  tailNote?: string | undefined;
  /** Balloon: BOM item number / component instance it labels. */
  bomItem?: number | undefined;
  instanceId?: string | undefined;
  /** Revision cloud boundary (sheet mm) + delta tag. */
  cloudPoints?: Array<[number, number]> | undefined;
  deltaTag?: string | undefined;
}

export interface CadDrawingTables {
  bom?:
    | {
        enabled: boolean;
        mode: 'structured' | 'parts-only';
        sort: 'item' | 'name' | 'quantity' | 'mass';
        groupBy?: 'none' | 'material' | 'definition' | undefined;
        position: [number, number];
      }
    | undefined;
  holeTable?: { enabled: boolean; position: [number, number] } | undefined;
  bendTable?: { enabled: boolean; position: [number, number] } | undefined;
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
  tables?: CadDrawingTables | undefined;
  revisions?: CadDrawingRevision[] | undefined;
  /** Design properties bound into title blocks / notes. */
  properties?: Record<string, string> | undefined;
  /** ISO 2768 general tolerance class, or ASME decimal-place note. */
  generalTolerance?: 'fine' | 'medium' | 'coarse' | 'very-coarse' | undefined;
  /** Model hash at last generation; mismatch = out of date. */
  generatedHash?: string | undefined;
  generatedAt?: string | undefined;
}
