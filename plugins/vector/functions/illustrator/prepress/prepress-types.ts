export type VectorFormat =
  'ai' | 'pdf' | 'eps' | 'svg' | 'svgz' | 'dxf' | 'dwg' | 'png' | 'jpeg' | 'unknown';

export interface InkPlate {
  name: string;
  kind: 'process' | 'spot';
  /** Display colour of the plate at full strength. */
  color: string;
  /** Objects painting on this plate. */
  objects: number;
  /** Area-weighted mean coverage 0..1 across painting objects. */
  coverage: number;
  maxInk: number;
}

export interface PreflightIssue {
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  nodeId?: string;
}

export interface LinkEntry {
  nodeId: string;
  name: string;
  path: string;
  status: 'ok' | 'modified' | 'missing' | 'embedded';
  embedded: boolean;
  format: string;
  colorSpace: string;
  naturalWidth: number;
  naturalHeight: number;
  placedWidth: number;
  placedHeight: number;
  /** Effective print resolution: natural pixels over placed inches. */
  effectivePpi: number;
}

export type PrintPlacement =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface ScreeningSettings {
  mode: 'host' | 'in-rip';
  resolutionDpi: number;
  frequencyLpi: number;
  angleOffset: number;
  spotFunction: 'round' | 'diamond' | 'ellipse' | 'line' | 'square' | 'cross';
}

export interface PrintSettings {
  copies: number;
  collate: boolean;
  reverseOrder: boolean;
  range: string;
  ignoreArtboards: boolean;
  mediaWidth: number;
  mediaHeight: number;
  orientation: 'portrait' | 'landscape';
  scaleMode: 'fit' | 'custom' | 'tile';
  scalePercent: number;
  tileOverlap: number;
  marks: { trim: boolean; registration: boolean; colorBars: boolean; pageInfo: boolean };
  markOffset: number;
  useDocumentBleed: boolean;
  output: 'composite' | 'separations';
  convertSpotToProcess: boolean;
  overprint: 'preserve' | 'discard' | 'simulate';
  flattener: 'high' | 'medium' | 'low';
  /** Slice-35 fields: optional so stored presets/settings stay valid. */
  placement?: PrintPlacement | undefined;
  placementOffsetX?: number | undefined;
  placementOffsetY?: number | undefined;
  tileMode?: 'imageable' | 'full' | undefined;
  imageableMargin?: number | undefined;
  overprintBlack?: boolean | undefined;
  screening?: Partial<ScreeningSettings> | undefined;
  emulsion?: 'up' | 'down' | undefined;
  polarity?: 'positive' | 'negative' | undefined;
  printerResolutionDpi?: number | undefined;
}

/** PrintSettings with every slice-35 field resolved to a concrete value. */
export type ResolvedPrintSettings = Omit<
  PrintSettings,
  | 'placement'
  | 'placementOffsetX'
  | 'placementOffsetY'
  | 'tileMode'
  | 'imageableMargin'
  | 'overprintBlack'
  | 'screening'
  | 'emulsion'
  | 'polarity'
  | 'printerResolutionDpi'
> & {
  placement: PrintPlacement;
  placementOffsetX: number;
  placementOffsetY: number;
  tileMode: 'imageable' | 'full';
  imageableMargin: number;
  overprintBlack: boolean;
  screening: ScreeningSettings;
  emulsion: 'up' | 'down';
  polarity: 'positive' | 'negative';
  printerResolutionDpi: number;
};

export interface PrintPage {
  artboardIndex: number;
  artboardName: string;
  /** Source rectangle in document coordinates. */
  source: { x: number; y: number; width: number; height: number };
  mediaWidth: number;
  mediaHeight: number;
  scale: number;
  /** Trim origin inside the media (points from media left/bottom). */
  placement: { x: number; y: number };
  tile?: { column: number; row: number; columns: number; rows: number };
}
