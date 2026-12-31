import type { PageSetup } from '@dockflow/lib/document-types';
import { smd } from '@dockflow/lib/pcb/board/smd';
import { twoPad } from '@dockflow/lib/pcb/board/two-pad';
import type { SExpr } from '@dockflow/lib/pcb/sexpr';

export interface BoardLayer {
  id: number;
  name: string;
  type: string;
}

export interface BoardNet {
  id: number;
  name: string;
}

export interface Pad {
  number: string;
  type: 'smd' | 'thru_hole';
  shape: 'rect' | 'circle' | 'oval' | 'roundrect';
  x: number;
  y: number;
  width: number;
  height: number;
  drill?: number | undefined;
  layers: string[];
  netId: number;
  /** Stable across open/save (§14); generated once when absent. */
  uuid?: string | undefined;
}

export interface FootprintInstance {
  uuid: string;
  libId: string;
  reference: string;
  value: string;
  x: number;
  y: number;
  angle: number;
  layer: string;
  locked?: boolean | undefined;
  pads: Pad[];
  courtyardWidth: number;
  courtyardHeight: number;
  /** Property UUIDs (Reference/Value/…) stable across open/save (§14). */
  propertyUuids?: Record<string, string> | undefined;
  /** Schematic symbol path `/<uuid>` (KiCad `(path …)`, slice 31 sync). */
  symbolPath?: string | undefined;
  /** Custom properties beyond Reference/Value (slice 37). */
  fields?: Record<string, string> | undefined;
  /** KiCad `(attr …)` flags (slice 37). */
  dnp?: boolean | undefined;
  excludeFromBom?: boolean | undefined;
  excludeFromPos?: boolean | undefined;
  excludeFromSim?: boolean | undefined;
  boardOnly?: boolean | undefined;
}

/** Board item group (KiCad `(group …)`, slice 37). Members are item uuids. */
export interface BoardGroup {
  uuid: string;
  name: string;
  members: string[];
}

export interface Track {
  uuid: string;
  start: [number, number];
  end: [number, number];
  width: number;
  layer: string;
  netId: number;
  locked?: boolean | undefined;
}

export interface Via {
  uuid: string;
  x: number;
  y: number;
  size: number;
  drill: number;
  layers: [string, string];
  netId: number;
  locked?: boolean | undefined;
}

export type ZonePadConnection = 'thermal' | 'solid' | 'none' | 'thru-hole-thermal';

export type ZoneFillMode = 'solid' | 'hatched';

export type ZoneIslandRemoval = 'always' | 'never' | 'below-area';

export interface ZoneKeepout {
  tracks: boolean;
  vias: boolean;
  pads: boolean;
  copperPour: boolean;
  footprints: boolean;
}

export interface Zone {
  uuid: string;
  netId: number;
  /** Primary layer (first of `layers`); kept for single-layer consumers. */
  layer: string;
  priority: number;
  clearance: number;
  polygon: Array<[number, number]>;
  name?: string | undefined;
  /** All copper layers the zone spans; defaults to `[layer]`. */
  layers?: string[] | undefined;
  /** Outline hatch display style (`(hatch …)`). */
  hatch?: 'none' | 'edge' | 'full' | undefined;
  hatchPitch?: number | undefined;
  padConnection?: ZonePadConnection | undefined;
  minThickness?: number | undefined;
  filledAreasThickness?: boolean | undefined;
  fillEnabled?: boolean | undefined;
  fillMode?: ZoneFillMode | undefined;
  hatchThickness?: number | undefined;
  hatchGap?: number | undefined;
  hatchOrientation?: number | undefined;
  thermalGap?: number | undefined;
  thermalBridgeWidth?: number | undefined;
  /** Thermal spoke count/angle used by the fill engine (KiCad renders 4). */
  thermalSpokes?: number | undefined;
  thermalSpokeAngle?: number | undefined;
  smoothing?: 'none' | 'chamfer' | 'fillet' | undefined;
  smoothingRadius?: number | undefined;
  islandRemoval?: ZoneIslandRemoval | undefined;
  islandAreaMin?: number | undefined;
  /** Rule-area restrictions; a true flag means "not allowed" in the zone. */
  keepout?: ZoneKeepout | undefined;
  /** Computed fill per layer, from the last refill. */
  filledPolygons?: Array<{ layer: string; polygon: Array<[number, number]> }> | undefined;
}

export type BoardGraphicKind =
  | 'line'
  | 'rect'
  | 'circle'
  | 'arc'
  | 'text'
  | 'textbox'
  | 'polygon'
  | 'dimension'
  | 'barcode'
  | 'image'
  | 'table';

export type DimensionKind = 'aligned' | 'orthogonal' | 'leader' | 'radial' | 'angular';

export interface DimensionPayload {
  kind: DimensionKind;
  /** Offset of the dimension line from the measured points, mm. */
  height: number;
  units: 'mm' | 'mil' | 'inch';
  precision: number;
  prefix?: string | undefined;
  suffix?: string | undefined;
  /** Where the value text sits along the dimension line. */
  textPosition: 'middle' | 'start' | 'end';
  arrowLength: number;
  /** Orthogonal axis measured. */
  axis?: 'x' | 'y' | undefined;
  /** Third point for angular dimensions (vertex is `start`). */
  third?: [number, number] | undefined;
}

export interface BarcodePayload {
  format: 'qr' | 'code39' | 'ean13';
  content: string;
  /** Module matrix rows (`1` = dark), generated server-side for QR. */
  modules?: string[] | undefined;
  showText: boolean;
}

export interface BoardGraphic {
  uuid: string;
  kind: BoardGraphicKind;
  /** Polygon points for copper/graphic shapes (`gr_poly`). */
  polygon?: Array<[number, number]> | undefined;
  filled?: boolean | undefined;
  /** Net a copper shape / net tie belongs to. */
  netId?: number | undefined;
  layer: string;
  start: [number, number];
  end: [number, number];
  width: number;
  text?: string | undefined;
  /** Arc midpoint (`gr_arc` start/mid/end). */
  mid?: [number, number] | undefined;
  /** Text rotation, degrees. */
  angle?: number | undefined;
  strokeType?: 'solid' | 'dash' | 'dot' | 'dash_dot' | 'dash_dot_dot' | undefined;
  fontSize?: number | undefined;
  thickness?: number | undefined;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  justify?: 'left' | 'center' | 'right' | undefined;
  mirrored?: boolean | undefined;
  dimension?: DimensionPayload | undefined;
  barcode?: BarcodePayload | undefined;
  /** Reference image placement guide (data URL, mm size from start/end). */
  image?: { dataUrl: string; opacity: number } | undefined;
  table?: { rows: string[][]; columnWidths: number[]; rowHeight: number } | undefined;
  locked?: boolean | undefined;
}

export interface BoardSetup {
  clearance: number;
  trackWidth: number;
  viaSize: number;
  viaDrill: number;
}

export interface Board {
  uuid: string;
  thickness: number;
  layers: BoardLayer[];
  nets: BoardNet[];
  footprints: FootprintInstance[];
  tracks: Track[];
  vias: Via[];
  zones: Zone[];
  graphics: BoardGraphic[];
  setup: BoardSetup;
  preserved: SExpr[];
  /** Unknown `(setup …)` children (stackup, …) re-emitted verbatim (§14). */
  setupPreserved?: SExpr[] | undefined;
  /** Board (auxiliary) and drill/place origins, mm (slice 25). */
  origins?: { board: [number, number]; drill: [number, number] } | undefined;
  /** Item groups (slice 37); absent = none. */
  groups?: BoardGroup[] | undefined;
  /** Page setup + title block (slice 41); absent = A4, empty block. */
  pageSetup?: PageSetup | undefined;
}

export const DEFAULT_LAYERS: BoardLayer[] = [
  { id: 0, name: 'F.Cu', type: 'signal' },
  { id: 2, name: 'B.Cu', type: 'signal' },
  { id: 9, name: 'F.Adhes', type: 'user' },
  { id: 11, name: 'B.Adhes', type: 'user' },
  { id: 13, name: 'F.Paste', type: 'user' },
  { id: 15, name: 'B.Paste', type: 'user' },
  { id: 5, name: 'F.SilkS', type: 'user' },
  { id: 7, name: 'B.SilkS', type: 'user' },
  { id: 1, name: 'F.Mask', type: 'user' },
  { id: 3, name: 'B.Mask', type: 'user' },
  { id: 17, name: 'Dwgs.User', type: 'user' },
  { id: 19, name: 'Cmts.User', type: 'user' },
  { id: 21, name: 'Eco1.User', type: 'user' },
  { id: 23, name: 'Eco2.User', type: 'user' },
  { id: 25, name: 'Edge.Cuts', type: 'user' },
  { id: 27, name: 'Margin', type: 'user' },
  { id: 31, name: 'F.CrtYd', type: 'user' },
  { id: 29, name: 'B.CrtYd', type: 'user' },
  { id: 35, name: 'F.Fab', type: 'user' },
  { id: 33, name: 'B.Fab', type: 'user' },
];

export const LAYER_COLOURS: Record<string, string> = {
  'F.Cu': '#c83434',
  'B.Cu': '#4d7dd1',
  'F.SilkS': '#e8e8e8',
  'B.SilkS': '#9aa5b1',
  'Edge.Cuts': '#f2c14e',
  'F.Mask': '#7a2d8b',
  'B.Mask': '#5b2d8b',
  'F.Paste': '#8b8b8b',
  'B.Paste': '#6b6b6b',
  'F.CrtYd': '#d17ab5',
  'B.CrtYd': '#a55a8a',
  'F.Fab': '#c8b458',
  'B.Fab': '#a08a3a',
};

/** Built-in footprint templates (pad geometry in mm, footprint-local). */
export interface FootprintTemplate {
  pads: Array<Omit<Pad, 'netId'>>;
  courtyard: [number, number];
}

export const FOOTPRINT_LIBRARY: Record<string, FootprintTemplate> = {
  'Resistor_SMD:R_0603_1608Metric': twoPad(1.6, 0.8, 0.8),
  'Capacitor_SMD:C_0603_1608Metric': twoPad(1.6, 0.8, 0.85),
  'Inductor_SMD:L_0603_1608Metric': twoPad(1.6, 0.8, 0.8),
  'LED_SMD:LED_0603_1608Metric': twoPad(1.6, 0.8, 0.8),
  'Diode_SMD:D_SOD-123': twoPad(3.7, 1.0, 1.6),
  'Package_TO_SOT_SMD:SOT-23': {
    pads: [
      smd('1', -0.95, -0.95, 0.9, 0.6),
      smd('2', -0.95, 0.95, 0.9, 0.6),
      smd('3', 0.95, 0, 0.9, 0.6),
    ],
    courtyard: [3.4, 3.0],
  },
  'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm': {
    pads: [1, 2, 3, 4]
      .map((n) => smd(String(n), -2.475, -1.905 + (n - 1) * 1.27, 1.95, 0.6))
      .concat([5, 6, 7, 8].map((n) => smd(String(n), 2.475, 1.905 - (n - 5) * 1.27, 1.95, 0.6))),
    courtyard: [7.0, 6.0],
  },
  'Button_Switch_SMD:SW_SPST_TL3342': {
    pads: [smd('1', -2.6, 0, 1.4, 1.6), smd('2', 2.6, 0, 1.4, 1.6)],
    courtyard: [7.0, 3.0],
  },
};

// --- Connectivity / ratsnest -------------------------------------------------
export interface CopperNode {
  key: string;
  netId: number;
  x: number;
  y: number;
  layer: string;
  ref?: string | undefined;
}

export interface DrcMarker {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  x?: number | undefined;
  y?: number | undefined;
  net?: string | undefined;
}
export { boardFromSchematic } from '@dockflow/lib/pcb/board/board-from-schematic';
export { emptyBoard } from '@dockflow/lib/pcb/board/empty-board';
export { instantiateFootprint } from '@dockflow/lib/pcb/board/instantiate-footprint';
export { netIdFor } from '@dockflow/lib/pcb/board/net-id-for';
export { netName } from '@dockflow/lib/pcb/board/net-name';
export { padLayer } from '@dockflow/lib/pcb/board/pad-layer';
export { padPosition } from '@dockflow/lib/pcb/board/pad-position';
export { pointSegmentDistance } from '@dockflow/lib/pcb/board/point-segment-distance';
export { ratsnest } from '@dockflow/lib/pcb/board/ratsnest';
export { segmentDistance } from '@dockflow/lib/pcb/board/segment-distance';
export { updateBoardFromSchematic } from '@dockflow/lib/pcb/board/update-board-from-schematic';
