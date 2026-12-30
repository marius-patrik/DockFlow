import type { PageSetup } from '../schematic-graphics';
import type { SExpr } from '../sexpr';

interface BoardLayer {
  id: number;
  name: string;
  type: string;
}

export interface BoardNet {
  id: number;
  name: string;
}

interface Pad {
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
interface BoardGroup {
  uuid: string;
  name: string;
  members: string[];
}

interface Track {
  uuid: string;
  start: [number, number];
  end: [number, number];
  width: number;
  layer: string;
  netId: number;
  locked?: boolean | undefined;
}

interface Via {
  uuid: string;
  x: number;
  y: number;
  size: number;
  drill: number;
  layers: [string, string];
  netId: number;
  locked?: boolean | undefined;
}

type ZonePadConnection = 'thermal' | 'solid' | 'none' | 'thru-hole-thermal';

type ZoneFillMode = 'solid' | 'hatched';

type ZoneIslandRemoval = 'always' | 'never' | 'below-area';

interface ZoneKeepout {
  tracks: boolean;
  vias: boolean;
  pads: boolean;
  copperPour: boolean;
  footprints: boolean;
}

interface Zone {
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

type BoardGraphicKind =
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

type DimensionKind = 'aligned' | 'orthogonal' | 'leader' | 'radial' | 'angular';

interface DimensionPayload {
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

interface BarcodePayload {
  format: 'qr' | 'code39' | 'ean13';
  content: string;
  /** Module matrix rows (`1` = dark), generated server-side for QR. */
  modules?: string[] | undefined;
  showText: boolean;
}

interface BoardGraphic {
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

interface BoardSetup {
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
