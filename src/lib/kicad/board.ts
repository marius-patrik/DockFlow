/**
 * PCB board document model (slice 2, docs/plans/kicad-editor.md §2.2/§9):
 * footprints with pads, tracks, vias, zones, graphics/outline, layers and
 * nets in KiCad millimetres. Parses/serialises `.kicad_pcb` with unknown
 * top-level nodes preserved, compiles ratsnest connectivity, runs basic
 * DRC, and forward-annotates from a schematic (F8 sync).
 */

import { compileNets, newUuid, type Schematic } from './schematic';
import {
  normalizePageSetup,
  type PageSetup,
  pageSetupToSexpr,
  parsePageSetup,
} from './schematic-graphics';
import {
  atom,
  childList,
  childLists,
  formatNumber,
  headOf,
  list,
  parseSexpr,
  type SExpr,
  type SList,
  scalarAt,
  serializeSexpr,
  str,
} from './sexpr';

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

export function emptyBoard(): Board {
  return {
    uuid: newUuid(),
    thickness: 1.6,
    layers: [...DEFAULT_LAYERS],
    nets: [{ id: 0, name: '' }],
    footprints: [],
    tracks: [],
    vias: [],
    zones: [],
    graphics: [],
    setup: { clearance: 0.2, trackWidth: 0.25, viaSize: 0.6, viaDrill: 0.3 },
    preserved: [],
  };
}

export function netIdFor(board: Board, name: string): number {
  const existing = board.nets.find((net) => net.name === name);
  if (existing) return existing.id;
  const id = Math.max(0, ...board.nets.map((net) => net.id)) + 1;
  board.nets.push({ id, name });
  return id;
}
export const netName = (board: Board, id: number) =>
  board.nets.find((net) => net.id === id)?.name ?? '';

/** Built-in footprint templates (pad geometry in mm, footprint-local). */
interface FootprintTemplate {
  pads: Array<Omit<Pad, 'netId'>>;
  courtyard: [number, number];
}
const smd = (number: string, x: number, y: number, w: number, h: number): Omit<Pad, 'netId'> => ({
  number,
  type: 'smd',
  shape: 'roundrect',
  x,
  y,
  width: w,
  height: h,
  layers: ['F.Cu', 'F.Paste', 'F.Mask'],
});
const twoPad = (pitch: number, w: number, h: number): FootprintTemplate => ({
  pads: [smd('1', -pitch / 2, 0, w, h), smd('2', pitch / 2, 0, w, h)],
  courtyard: [pitch + w + 0.5, h + 0.5],
});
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

export function instantiateFootprint(
  libId: string,
  reference: string,
  value: string,
  x: number,
  y: number,
): FootprintInstance {
  const template = FOOTPRINT_LIBRARY[libId] ?? twoPad(2.54, 1.0, 1.0);
  return {
    uuid: newUuid(),
    libId,
    reference,
    value,
    x,
    y,
    angle: 0,
    layer: 'F.Cu',
    pads: template.pads.map((pad) => ({ ...pad, layers: [...pad.layers], netId: 0 })),
    courtyardWidth: template.courtyard[0],
    courtyardHeight: template.courtyard[1],
  };
}

/** Pad centre in board coordinates (rotation + side flip applied). */
export function padPosition(footprint: FootprintInstance, pad: Pad): [number, number] {
  const flipped = footprint.layer === 'B.Cu';
  const localX = flipped ? -pad.x : pad.x;
  const radians = (footprint.angle * Math.PI) / 180;
  return [
    footprint.x + localX * Math.cos(radians) - pad.y * Math.sin(radians),
    footprint.y + localX * Math.sin(radians) + pad.y * Math.cos(radians),
  ];
}
export const padLayer = (footprint: FootprintInstance, pad: Pad) =>
  pad.type === 'thru_hole' ? 'F.Cu' : footprint.layer;

/** Forward annotation: schematic → board, preserving placement + routing. */
export function updateBoardFromSchematic(
  board: Board,
  schematic: Schematic,
): {
  board: Board;
  added: string[];
  removed: string[];
  changed: string[];
} {
  const next: Board = structuredClone(board);
  next.preserved = board.preserved;
  const nets = compileNets(schematic);
  const padNet = new Map<string, string>();
  for (const net of nets) {
    for (const pin of net.pins) padNet.set(`${pin.reference}.${pin.pin}`, net.name);
  }
  const seenRefs = new Set<string>();
  const wanted = schematic.symbols.filter((s) => {
    if (!s.footprint || s.reference.startsWith('#') || s.onBoard === false) return false;
    if (seenRefs.has(s.reference)) return false;
    seenRefs.add(s.reference);
    return true;
  });
  const added: string[] = [];
  const changed: string[] = [];
  const kept = new Set<string>();
  let slot = next.footprints.length;
  for (const symbol of wanted) {
    let footprint = next.footprints.find((fp) => fp.reference === symbol.reference);
    if (!footprint) {
      const column = slot % 8;
      const row = Math.floor(slot / 8);
      slot++;
      footprint = instantiateFootprint(
        symbol.footprint,
        symbol.reference,
        symbol.value,
        20 + column * 12,
        20 + row * 12,
      );
      next.footprints.push(footprint);
      added.push(symbol.reference);
    } else if (footprint.value !== symbol.value || footprint.libId !== symbol.footprint) {
      const fresh = instantiateFootprint(
        symbol.footprint,
        symbol.reference,
        symbol.value,
        footprint.x,
        footprint.y,
      );
      footprint.libId = fresh.libId;
      footprint.value = symbol.value;
      footprint.pads = fresh.pads;
      footprint.courtyardWidth = fresh.courtyardWidth;
      footprint.courtyardHeight = fresh.courtyardHeight;
      changed.push(symbol.reference);
    }
    footprint.symbolPath = `/${symbol.uuid}`;
    kept.add(footprint.uuid);
    for (const pad of footprint.pads) {
      const name = padNet.get(`${symbol.reference}.${pad.number}`);
      pad.netId = name ? netIdFor(next, name) : 0;
    }
  }
  const removed = next.footprints.filter((fp) => !kept.has(fp.uuid)).map((fp) => fp.reference);
  next.footprints = next.footprints.filter((fp) => kept.has(fp.uuid));
  return { board: next, added, removed, changed };
}

export function boardFromSchematic(schematic: Schematic): Board {
  return updateBoardFromSchematic(emptyBoard(), schematic).board;
}

// --- Connectivity / ratsnest -------------------------------------------------
interface CopperNode {
  key: string;
  netId: number;
  x: number;
  y: number;
  layer: string;
  ref?: string | undefined;
}
function copperNodes(board: Board): CopperNode[] {
  const nodes: CopperNode[] = [];
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      if (!pad.netId) continue;
      const [x, y] = padPosition(fp, pad);
      nodes.push({
        key: `pad:${fp.reference}.${pad.number}`,
        netId: pad.netId,
        x,
        y,
        layer: padLayer(fp, pad),
        ref: `${fp.reference}.${pad.number}`,
      });
      if (pad.type === 'thru_hole')
        nodes.push({
          key: `padB:${fp.reference}.${pad.number}`,
          netId: pad.netId,
          x,
          y,
          layer: 'B.Cu',
          ref: `${fp.reference}.${pad.number}`,
        });
    }
  }
  board.tracks.forEach((track, i) => {
    nodes.push({
      key: `track${i}a`,
      netId: track.netId,
      x: track.start[0],
      y: track.start[1],
      layer: track.layer,
    });
    nodes.push({
      key: `track${i}b`,
      netId: track.netId,
      x: track.end[0],
      y: track.end[1],
      layer: track.layer,
    });
  });
  board.vias.forEach((via, i) => {
    for (const layer of via.layers)
      nodes.push({ key: `via${i}:${layer}`, netId: via.netId, x: via.x, y: via.y, layer });
  });
  return nodes;
}

const near = (a: CopperNode, b: CopperNode, tolerance = 0.35) =>
  Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;

/** Union-find over copper; returns pad groups still needing connection. */
export function ratsnest(board: Board): Array<{
  netId: number;
  net: string;
  from: [number, number];
  to: [number, number];
  fromRef: string;
  toRef: string;
}> {
  const nodes = copperNodes(board);
  const parent = new Map(nodes.map((node) => [node.key, node.key]));
  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root) as string;
    parent.set(key, root);
    return root;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  board.tracks.forEach((_, i) => {
    union(`track${i}a`, `track${i}b`);
  });
  board.vias.forEach((via, i) => {
    union(`via${i}:${via.layers[0]}`, `via${i}:${via.layers[1]}`);
  });
  for (const a of nodes) {
    for (const b of nodes) {
      if (a.key >= b.key || a.netId !== b.netId) continue;
      const sameSpot = near(a, b);
      const onTrack = board.tracks.some(
        (track) =>
          track.netId === a.netId &&
          track.layer === a.layer &&
          pointSegmentDistance(a.x, a.y, track.start, track.end) <=
            Math.max(0.35, track.width / 2) &&
          pointSegmentDistance(b.x, b.y, track.start, track.end) <= Math.max(0.35, track.width / 2),
      );
      if ((sameSpot && (a.layer === b.layer || a.key.startsWith('pad'))) || onTrack)
        union(a.key, b.key);
    }
  }
  const lines: ReturnType<typeof ratsnest> = [];
  const byNet = new Map<number, CopperNode[]>();
  for (const node of nodes.filter(
    (n) =>
      (n.ref && n.layer === 'F.Cu') ||
      (n.ref && !nodes.some((o) => o.ref === n.ref && o.layer === 'F.Cu')),
  )) {
    byNet.set(node.netId, [...(byNet.get(node.netId) ?? []), node]);
  }
  for (const [netId, pads] of byNet) {
    const groups = new Map<string, CopperNode[]>();
    for (const pad of pads) groups.set(find(pad.key), [...(groups.get(find(pad.key)) ?? []), pad]);
    const reps = [...groups.values()].map((group) => group[0] as CopperNode);
    for (let i = 1; i < reps.length; i++) {
      const from = reps[0] as CopperNode;
      const to = reps[i] as CopperNode;
      lines.push({
        netId,
        net: netName(board, netId),
        from: [from.x, from.y],
        to: [to.x, to.y],
        fromRef: from.ref ?? '',
        toRef: to.ref ?? '',
      });
    }
  }
  return lines;
}

// --- Geometry + DRC -----------------------------------------------------------
export function pointSegmentDistance(
  px: number,
  py: number,
  [ax, ay]: [number, number],
  [bx, by]: [number, number],
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function segmentDistance(a: Track, b: Track): number {
  return Math.min(
    pointSegmentDistance(a.start[0], a.start[1], b.start, b.end),
    pointSegmentDistance(a.end[0], a.end[1], b.start, b.end),
    pointSegmentDistance(b.start[0], b.start[1], a.start, a.end),
    pointSegmentDistance(b.end[0], b.end[1], a.start, a.end),
  );
}

export interface DrcMarker {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  x?: number | undefined;
  y?: number | undefined;
  net?: string | undefined;
}

export function runDrc(board: Board): DrcMarker[] {
  const markers: DrcMarker[] = [];
  const { clearance } = board.setup;
  for (const line of ratsnest(board)) {
    markers.push({
      severity: 'error',
      rule: 'unconnected',
      net: line.net,
      x: line.from[0],
      y: line.from[1],
      message: `Unconnected: ${line.fromRef} ↔ ${line.toRef} (${line.net})`,
    });
  }
  for (let i = 0; i < board.tracks.length; i++) {
    const a = board.tracks[i] as Track;
    if (a.width < 0.1)
      markers.push({
        severity: 'warning',
        rule: 'track_width',
        x: a.start[0],
        y: a.start[1],
        message: `Track width ${a.width}mm below 0.1mm minimum (${netName(board, a.netId)})`,
      });
    for (let j = i + 1; j < board.tracks.length; j++) {
      const b = board.tracks[j] as Track;
      if (a.layer !== b.layer || a.netId === b.netId) continue;
      const gap = segmentDistance(a, b) - (a.width + b.width) / 2;
      if (gap < clearance) {
        markers.push({
          severity: 'error',
          rule: gap < 0 ? 'shorting' : 'clearance',
          x: a.start[0],
          y: a.start[1],
          message: `${gap < 0 ? 'Short' : `Clearance ${gap.toFixed(2)}mm < ${clearance}mm`} between ${netName(board, a.netId)} and ${netName(board, b.netId)} on ${a.layer}`,
        });
      }
    }
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        if (!pad.netId || pad.netId === a.netId || padLayer(fp, pad) !== a.layer) continue;
        const [x, y] = padPosition(fp, pad);
        const gap =
          pointSegmentDistance(x, y, a.start, a.end) -
          a.width / 2 -
          Math.max(pad.width, pad.height) / 2;
        if (gap < clearance) {
          markers.push({
            severity: 'error',
            rule: gap < 0 ? 'shorting' : 'clearance',
            x,
            y,
            message: `${gap < 0 ? 'Short' : 'Clearance violation'}: track ${netName(board, a.netId)} to pad ${fp.reference}.${pad.number} (${netName(board, pad.netId)})`,
          });
        }
      }
    }
  }
  for (const via of board.vias) {
    if (via.drill >= via.size)
      markers.push({
        severity: 'error',
        rule: 'via_drill',
        x: via.x,
        y: via.y,
        message: `Via drill ${via.drill}mm ≥ size ${via.size}mm`,
      });
    if ((via.size - via.drill) / 2 < 0.1)
      markers.push({
        severity: 'warning',
        rule: 'annular_ring',
        x: via.x,
        y: via.y,
        message: `Via annular ring below 0.1mm at ${via.x},${via.y}`,
      });
  }
  for (let i = 0; i < board.footprints.length; i++) {
    for (let j = i + 1; j < board.footprints.length; j++) {
      const a = board.footprints[i] as FootprintInstance;
      const b = board.footprints[j] as FootprintInstance;
      if (a.layer !== b.layer) continue;
      if (
        Math.abs(a.x - b.x) < (a.courtyardWidth + b.courtyardWidth) / 2 &&
        Math.abs(a.y - b.y) < (a.courtyardHeight + b.courtyardHeight) / 2
      ) {
        markers.push({
          severity: 'warning',
          rule: 'courtyard_overlap',
          x: a.x,
          y: a.y,
          message: `Courtyards overlap: ${a.reference} / ${b.reference}`,
        });
      }
    }
  }
  const outline = board.graphics.filter((g) => g.layer === 'Edge.Cuts');
  if (board.footprints.length > 0 && outline.length === 0) {
    markers.push({
      severity: 'warning',
      rule: 'missing_outline',
      message: 'No board outline on Edge.Cuts',
    });
  }
  return markers;
}

/** 45° route points from start to end (KiCad corner mode). */
export function routePoints(
  start: [number, number],
  end: [number, number],
): Array<[number, number]> {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  if (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) return [start, end];
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  const corner: [number, number] = [
    start[0] + Math.sign(dx) * diagonal,
    start[1] + Math.sign(dy) * diagonal,
  ];
  return [start, corner, end];
}

// --- .kicad_pcb parse / serialise ---------------------------------------------
const num = (node: SList | undefined, index: number) => Number(node && scalarAt(node, index)) || 0;

const pointOf = (node: SList | undefined): [number, number] => [num(node, 1), num(node, 2)];

/** Parse one graphic/dimension/image/table node (slice 25). */
function parseGraphic(node: SList, head: string): BoardGraphic {
  const uuid = scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid();
  const layer = scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.SilkS';
  const stroke = childList(node, 'stroke');
  const width = num(childList(stroke ?? node, 'width'), 1) || 0.1;
  const strokeType = scalarAt(childList(stroke ?? node, 'type') ?? node, 1);
  const effects = childList(node, 'effects');
  const font = effects ? childList(effects, 'font') : undefined;
  const justifyNode = effects ? childList(effects, 'justify') : undefined;
  const justifyValues = justifyNode
    ? justifyNode.items.slice(1).map((n) => (n.kind === 'list' ? '' : n.value))
    : [];
  const textProps = {
    ...(font ? { fontSize: num(childList(font, 'size'), 1) || 1 } : {}),
    ...(font && childList(font, 'thickness')
      ? { thickness: num(childList(font, 'thickness'), 1) }
      : {}),
    ...(font && scalarAt(childList(font, 'bold') ?? font, 1) === 'yes' ? { bold: true } : {}),
    ...(font && scalarAt(childList(font, 'italic') ?? font, 1) === 'yes' ? { italic: true } : {}),
    ...(justifyValues.includes('left')
      ? { justify: 'left' as const }
      : justifyValues.includes('right')
        ? { justify: 'right' as const }
        : {}),
    ...(justifyValues.includes('mirror') ? { mirrored: true } : {}),
  };
  if (head === 'dimension') {
    const pts = childList(node, 'pts');
    const xy = pts ? childLists(pts, 'xy') : [];
    const format = childList(node, 'format');
    const style = childList(node, 'style');
    const kind = (scalarAt(childList(node, 'type') ?? node, 1) ?? 'aligned') as DimensionKind;
    return {
      uuid,
      kind: 'dimension',
      layer,
      width: num(childList(style ?? node, 'thickness'), 1) || 0.1,
      start: pointOf(xy[0]),
      end: pointOf(xy[1]),
      dimension: {
        kind: ['aligned', 'orthogonal', 'leader', 'radial', 'angular'].includes(kind)
          ? kind
          : 'aligned',
        height: num(childList(node, 'height'), 1),
        units: (['mm', 'mil', 'inch'].includes(
          scalarAt(childList(format ?? node, 'units') ?? node, 1) ?? '',
        )
          ? scalarAt(childList(format ?? node, 'units') ?? node, 1)
          : 'mm') as DimensionPayload['units'],
        precision: num(childList(format ?? node, 'precision'), 1),
        ...(scalarAt(childList(format ?? node, 'prefix') ?? node, 1)
          ? { prefix: scalarAt(childList(format ?? node, 'prefix') ?? node, 1) as string }
          : {}),
        ...(scalarAt(childList(format ?? node, 'suffix') ?? node, 1)
          ? { suffix: scalarAt(childList(format ?? node, 'suffix') ?? node, 1) as string }
          : {}),
        textPosition: (['middle', 'start', 'end'].includes(
          scalarAt(childList(style ?? node, 'text_position') ?? node, 1) ?? '',
        )
          ? scalarAt(childList(style ?? node, 'text_position') ?? node, 1)
          : 'middle') as DimensionPayload['textPosition'],
        arrowLength: num(childList(style ?? node, 'arrow_length'), 1) || 1,
        ...(scalarAt(childList(node, 'orientation') ?? node, 1) === 'vertical'
          ? { axis: 'y' as const }
          : {}),
        ...(xy[2] ? { third: pointOf(xy[2]) } : {}),
      },
      ...textProps,
    };
  }
  if (head === 'image') {
    const at = childList(node, 'at');
    const scale = num(childList(node, 'scale'), 1) || 1;
    return {
      uuid,
      kind: 'image',
      layer,
      width: 0,
      start: pointOf(at),
      end: [pointOf(at)[0] + 20 * scale, pointOf(at)[1] + 20 * scale],
      image: {
        dataUrl: scalarAt(childList(node, 'data') ?? node, 1) ?? '',
        opacity: num(childList(node, 'opacity'), 1) || 0.6,
      },
    };
  }
  if (head === 'table') {
    const at = childList(node, 'at');
    const columnCount = Math.max(1, num(childList(node, 'column_count'), 1) || 1);
    const cellsNode = childList(node, 'cells');
    const cells = cellsNode ? childLists(cellsNode, 'table_cell') : [];
    const rows: string[][] = [];
    cells.forEach((cell, index) => {
      const row = Math.floor(index / columnCount);
      rows[row] ??= [];
      (rows[row] as string[]).push(scalarAt(cell, 1) ?? '');
    });
    const widthsNode = childList(node, 'column_widths');
    return {
      uuid,
      kind: 'table',
      layer,
      width,
      start: pointOf(at),
      end: pointOf(childList(node, 'end')),
      table: {
        rows,
        columnWidths: widthsNode
          ? widthsNode.items.slice(1).map((n) => Number(n.kind === 'list' ? 0 : n.value) || 10)
          : Array.from({ length: columnCount }, () => 20),
        rowHeight: num(childList(node, 'row_height'), 1) || 5,
      },
      ...textProps,
    };
  }
  const locked = node.items.some((n) => n.kind === 'atom' && n.value === 'locked');
  const start = childList(node, 'start') ?? childList(node, 'center') ?? childList(node, 'at');
  const kind: BoardGraphicKind =
    head === 'gr_rect'
      ? 'rect'
      : head === 'gr_circle'
        ? 'circle'
        : head === 'gr_arc'
          ? 'arc'
          : head === 'gr_text_box'
            ? 'textbox'
            : head === 'gr_text'
              ? 'text'
              : 'line';
  return {
    uuid,
    kind,
    layer,
    width,
    start: pointOf(start),
    end: pointOf(childList(node, 'end')),
    ...(head === 'gr_arc' ? { mid: pointOf(childList(node, 'mid')) } : {}),
    ...(kind === 'text' || kind === 'textbox' ? { text: scalarAt(node, 1) ?? '' } : {}),
    ...(start && scalarAt(start, 3) ? { angle: num(start, 3) } : {}),
    ...(strokeType && strokeType !== 'solid'
      ? { strokeType: strokeType as BoardGraphic['strokeType'] }
      : {}),
    ...(scalarAt(childList(node, 'fill') ?? node, 1) === 'solid' ? { filled: true } : {}),
    ...(locked ? { locked: true } : {}),
    ...textProps,
  };
}

const KNOWN_HEADS = new Set([
  'version',
  'generator',
  'generator_version',
  'general',
  'paper',
  'title_block',
  'layers',
  'setup',
  'net',
  'footprint',
  'segment',
  'via',
  'zone',
  'gr_line',
  'gr_rect',
  'gr_circle',
  'gr_text',
  'gr_poly',
  'gr_arc',
  'gr_text_box',
  'dimension',
  'image',
  'table',
  'embedded_fonts',
  'group',
]);

export function parseBoard(text: string): Board {
  const root = parseSexpr(text);
  if (headOf(root) !== 'kicad_pcb') throw new Error('Not a KiCad board (.kicad_pcb)');
  const board = emptyBoard();
  const general = childList(root, 'general');
  if (general) board.thickness = num(childList(general, 'thickness'), 1) || 1.6;
  board.pageSetup = parsePageSetup(root);
  const layersNode = childList(root, 'layers');
  if (layersNode) {
    board.layers = layersNode.items
      .slice(1)
      .filter((n): n is SList => n.kind === 'list')
      .map((n) => ({ id: num(n, 0), name: scalarAt(n, 1) ?? '', type: scalarAt(n, 2) ?? 'user' }));
  }
  const setup = childList(root, 'setup');
  if (setup) {
    board.setupPreserved = setup.items
      .slice(1)
      .filter(
        (node) =>
          !['pad_to_mask_clearance', 'aux_axis_origin', 'grid_origin'].includes(headOf(node) ?? ''),
      );
    const aux = childList(setup, 'aux_axis_origin');
    const gridOrigin = childList(setup, 'grid_origin');
    if (aux || gridOrigin) board.origins = { board: pointOf(aux), drill: pointOf(gridOrigin) };
  }
  board.nets = [];
  for (const node of root.items.slice(1)) {
    const head = headOf(node);
    if (!head || !KNOWN_HEADS.has(head)) {
      board.preserved.push(node);
      continue;
    }
    if (node.kind !== 'list') continue;
    if (head === 'net') board.nets.push({ id: num(node, 1), name: scalarAt(node, 2) ?? '' });
    else if (head === 'footprint') board.footprints.push(parseFootprint(node));
    else if (head === 'segment') {
      const start = childList(node, 'start');
      const end = childList(node, 'end');
      board.tracks.push({
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        start: [num(start, 1), num(start, 2)],
        end: [num(end, 1), num(end, 2)],
        width: num(childList(node, 'width'), 1) || 0.25,
        layer: scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.Cu',
        netId: num(childList(node, 'net'), 1),
        ...(node.items.some((n) => n.kind === 'atom' && n.value === 'locked')
          ? { locked: true }
          : {}),
      });
    } else if (head === 'via') {
      const at = childList(node, 'at');
      const layers = childList(node, 'layers');
      board.vias.push({
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        x: num(at, 1),
        y: num(at, 2),
        size: num(childList(node, 'size'), 1) || 0.6,
        drill: num(childList(node, 'drill'), 1) || 0.3,
        layers: [scalarAt(layers ?? node, 1) ?? 'F.Cu', scalarAt(layers ?? node, 2) ?? 'B.Cu'],
        netId: num(childList(node, 'net'), 1),
        ...(node.items.some((n) => n.kind === 'atom' && n.value === 'locked')
          ? { locked: true }
          : {}),
      });
    } else if (head === 'group') {
      const membersNode = childList(node, 'members');
      board.groups = [
        ...(board.groups ?? []),
        {
          uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
          name: scalarAt(node, 1) ?? '',
          members: membersNode
            ? membersNode.items
                .slice(1)
                .map((n) => (n.kind === 'list' ? '' : n.value))
                .filter(Boolean)
            : [],
        },
      ];
    } else if (head === 'zone') {
      board.zones.push(parseZone(node));
    } else if (head === 'gr_poly') {
      const pts = childList(childList(node, 'pts') ? node : node, 'pts');
      const polygon = (pts ? childLists(pts, 'xy') : []).map(
        (xy) => [num(xy, 1), num(xy, 2)] as [number, number],
      );
      board.graphics.push({
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        kind: 'polygon',
        layer: scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.Cu',
        start: polygon[0] ?? [0, 0],
        end: polygon[1] ?? [0, 0],
        width: num(childList(childList(node, 'stroke') ?? node, 'width'), 1),
        polygon,
        filled: scalarAt(childList(node, 'fill') ?? node, 1) === 'solid',
        ...(node.items.some((n) => n.kind === 'atom' && n.value === 'locked')
          ? { locked: true }
          : {}),
      });
    } else if (
      head.startsWith('gr_') ||
      head === 'dimension' ||
      head === 'image' ||
      head === 'table'
    ) {
      board.graphics.push(parseGraphic(node, head));
    }
  }
  if (!board.nets.some((net) => net.id === 0)) board.nets.unshift({ id: 0, name: '' });
  return board;
}

function parseFootprint(node: SList): FootprintInstance {
  const at = childList(node, 'at');
  const properties = new Map<string, string>();
  const propertyUuids: Record<string, string> = {};
  for (const property of childLists(node, 'property')) {
    const key = scalarAt(property, 1);
    const value = scalarAt(property, 2);
    if (key && value !== null) properties.set(key, value);
    const uuid = scalarAt(childList(property, 'uuid') ?? property, 1);
    if (key && uuid) propertyUuids[key] = uuid;
  }
  const pads: Pad[] = childLists(node, 'pad').map((pad) => {
    const padAt = childList(pad, 'at');
    const size = childList(pad, 'size');
    const layers = childList(pad, 'layers');
    const net = childList(pad, 'net');
    return {
      number: scalarAt(pad, 1) ?? '',
      type: scalarAt(pad, 2) === 'thru_hole' ? 'thru_hole' : 'smd',
      shape: (['rect', 'circle', 'oval', 'roundrect'].includes(scalarAt(pad, 3) ?? '')
        ? scalarAt(pad, 3)
        : 'rect') as Pad['shape'],
      x: num(padAt, 1),
      y: num(padAt, 2),
      width: num(size, 1) || 1,
      height: num(size, 2) || 1,
      ...(childList(pad, 'drill') ? { drill: num(childList(pad, 'drill'), 1) } : {}),
      layers: layers
        ? layers.items
            .slice(1)
            .map((n) => (n.kind === 'list' ? '' : n.value))
            .filter(Boolean)
        : ['F.Cu'],
      netId: num(net, 1),
      uuid: scalarAt(childList(pad, 'uuid') ?? pad, 1) ?? newUuid(),
    };
  });
  const template = FOOTPRINT_LIBRARY[scalarAt(node, 1) ?? ''];
  const fields: Record<string, string> = {};
  for (const [key, value] of properties)
    if (key !== 'Reference' && key !== 'Value') fields[key] = value;
  const attr = childList(node, 'attr');
  const attrHas = (name: string) =>
    attr?.items.some((n) => n.kind === 'atom' && n.value === name) ?? false;
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    libId: scalarAt(node, 1) ?? '',
    reference: properties.get('Reference') ?? 'REF**',
    value: properties.get('Value') ?? '',
    x: num(at, 1),
    y: num(at, 2),
    angle: num(at, 3),
    layer: scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.Cu',
    locked: node.items.some((n) => n.kind === 'atom' && n.value === 'locked'),
    pads,
    courtyardWidth: template?.courtyard[0] ?? 4,
    courtyardHeight: template?.courtyard[1] ?? 4,
    ...(Object.keys(propertyUuids).length ? { propertyUuids } : {}),
    ...(scalarAt(childList(node, 'path') ?? node, 1)
      ? { symbolPath: scalarAt(childList(node, 'path') ?? node, 1) as string }
      : {}),
    ...(Object.keys(fields).length ? { fields } : {}),
    ...(attrHas('dnp') ? { dnp: true } : {}),
    ...(attrHas('exclude_from_bom') ? { excludeFromBom: true } : {}),
    ...(attrHas('exclude_from_pos_files') ? { excludeFromPos: true } : {}),
    ...(attrHas('exclude_from_sim') ? { excludeFromSim: true } : {}),
    ...(attrHas('board_only') ? { boardOnly: true } : {}),
  };
}

function parseZone(node: SList): Zone {
  const ptsOf = (parent: SList | undefined) => {
    const pts = parent ? childList(parent, 'pts') : undefined;
    return (pts ? childLists(pts, 'xy') : []).map(
      (xy) => [num(xy, 1), num(xy, 2)] as [number, number],
    );
  };
  const layersNode = childList(node, 'layers');
  const layers = layersNode
    ? layersNode.items
        .slice(1)
        .map((n) => (n.kind === 'list' ? '' : n.value))
        .filter(Boolean)
    : [scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.Cu'];
  const connect = childList(node, 'connect_pads');
  const connectKind = connect ? scalarAt(connect, 1) : null;
  const fill = childList(node, 'fill');
  const keepout = childList(node, 'keepout');
  const notAllowed = (key: string) =>
    keepout ? scalarAt(childList(keepout, key) ?? keepout, 1) === 'not_allowed' : false;
  const islandMode = num(childList(fill ?? node, 'island_removal_mode'), 1);
  const smoothing = fill ? scalarAt(childList(fill, 'smoothing') ?? fill, 1) : null;
  const hatch = childList(node, 'hatch');
  const name = scalarAt(childList(node, 'name') ?? node, 1);
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    netId: num(childList(node, 'net'), 1),
    layer: layers[0] ?? 'F.Cu',
    layers,
    ...(name ? { name } : {}),
    priority: num(childList(node, 'priority'), 1),
    clearance: num(childList(connect ?? node, 'clearance'), 1) || 0.5,
    padConnection:
      connectKind === 'yes'
        ? 'solid'
        : connectKind === 'no'
          ? 'none'
          : connectKind === 'thru_hole_only'
            ? 'thru-hole-thermal'
            : 'thermal',
    ...(hatch
      ? {
          hatch: (['none', 'edge', 'full'].includes(scalarAt(hatch, 1) ?? '')
            ? scalarAt(hatch, 1)
            : 'edge') as Zone['hatch'],
          hatchPitch: num(hatch, 2) || 0.5,
        }
      : {}),
    minThickness: num(childList(node, 'min_thickness'), 1) || 0.25,
    filledAreasThickness: scalarAt(childList(node, 'filled_areas_thickness') ?? node, 1) === 'yes',
    fillEnabled: fill ? scalarAt(fill, 1) !== 'no' : true,
    fillMode:
      fill && scalarAt(childList(fill, 'mode') ?? fill, 1) === 'hatch' ? 'hatched' : 'solid',
    thermalGap: num(childList(fill ?? node, 'thermal_gap'), 1) || 0.5,
    thermalBridgeWidth: num(childList(fill ?? node, 'thermal_bridge_width'), 1) || 0.5,
    ...(childList(fill ?? node, 'hatch_thickness')
      ? { hatchThickness: num(childList(fill ?? node, 'hatch_thickness'), 1) }
      : {}),
    ...(childList(fill ?? node, 'hatch_gap')
      ? { hatchGap: num(childList(fill ?? node, 'hatch_gap'), 1) }
      : {}),
    ...(childList(fill ?? node, 'hatch_orientation')
      ? { hatchOrientation: num(childList(fill ?? node, 'hatch_orientation'), 1) }
      : {}),
    smoothing: smoothing === 'chamfer' || smoothing === 'fillet' ? smoothing : 'none',
    smoothingRadius: num(childList(fill ?? node, 'radius'), 1),
    islandRemoval: islandMode === 1 ? 'never' : islandMode === 2 ? 'below-area' : 'always',
    islandAreaMin: num(childList(fill ?? node, 'island_area_min'), 1),
    ...(keepout
      ? {
          keepout: {
            tracks: notAllowed('tracks'),
            vias: notAllowed('vias'),
            pads: notAllowed('pads'),
            copperPour: notAllowed('copperpour'),
            footprints: notAllowed('footprints'),
          },
        }
      : {}),
    polygon: ptsOf(childList(node, 'polygon')),
    ...(childLists(node, 'filled_polygon').length
      ? {
          filledPolygons: childLists(node, 'filled_polygon').map((filled) => ({
            layer: scalarAt(childList(filled, 'layer') ?? filled, 1) ?? layers[0] ?? 'F.Cu',
            polygon: ptsOf(filled),
          })),
        }
      : {}),
  };
}

const f = formatNumber;

/** Serialise one graphic/dimension/image/table (slice 25). Barcodes expand
 * to their filled module polygons + caption so any KiCad plots them. */
function serializeGraphic(graphic: BoardGraphic): SExpr[] {
  const stroke = list(
    atom('stroke'),
    list(atom('width'), atom(f(graphic.width))),
    list(atom('type'), atom(graphic.strokeType ?? 'solid')),
  );
  const effects = list(
    atom('effects'),
    list(
      atom('font'),
      list(atom('size'), atom(f(graphic.fontSize ?? 1)), atom(f(graphic.fontSize ?? 1))),
      list(atom('thickness'), atom(f(graphic.thickness ?? 0.15))),
      ...(graphic.bold ? [list(atom('bold'), atom('yes'))] : []),
      ...(graphic.italic ? [list(atom('italic'), atom('yes'))] : []),
    ),
    ...(graphic.justify || graphic.mirrored
      ? [
          list(
            atom('justify'),
            ...(graphic.justify ? [atom(graphic.justify)] : []),
            ...(graphic.mirrored ? [atom('mirror')] : []),
          ),
        ]
      : []),
  );
  const layerUuid = [
    ...(graphic.locked ? [atom('locked')] : []),
    list(atom('layer'), str(graphic.layer)),
    list(atom('uuid'), str(graphic.uuid)),
  ];
  const xy = (name: string, point: [number, number]) =>
    list(atom(name), atom(f(point[0])), atom(f(point[1])));
  if (graphic.kind === 'barcode' && graphic.barcode?.modules) {
    const rows = graphic.barcode.modules;
    const moduleW = (graphic.end[0] - graphic.start[0]) / Math.max(1, rows[0]?.length ?? 1);
    const moduleH = (graphic.end[1] - graphic.start[1]) / Math.max(1, rows.length);
    const rects: SExpr[] = [];
    rows.forEach((row, y) => {
      let runStart = -1;
      for (let x = 0; x <= row.length; x += 1) {
        if (row[x] === '1' && runStart < 0) runStart = x;
        if (row[x] !== '1' && runStart >= 0) {
          const x1 = graphic.start[0] + runStart * moduleW;
          const x2 = graphic.start[0] + x * moduleW;
          const y1 = graphic.start[1] + y * moduleH;
          const y2 = y1 + moduleH;
          rects.push(
            list(
              atom('gr_poly'),
              list(
                atom('pts'),
                xy('xy', [x1, y1]),
                xy('xy', [x2, y1]),
                xy('xy', [x2, y2]),
                xy('xy', [x1, y2]),
              ),
              list(atom('stroke'), list(atom('width'), atom(0)), list(atom('type'), atom('solid'))),
              list(atom('fill'), atom('solid')),
              list(atom('layer'), str(graphic.layer)),
              list(atom('uuid'), str(newUuid())),
            ),
          );
          runStart = -1;
        }
      }
    });
    if (graphic.barcode.showText)
      rects.push(
        list(
          atom('gr_text'),
          str(graphic.barcode.content),
          list(
            atom('at'),
            atom(f((graphic.start[0] + graphic.end[0]) / 2)),
            atom(f(graphic.end[1] + 1.5)),
            atom(0),
          ),
          ...layerUuid,
          effects,
        ),
      );
    return rects;
  }
  if (graphic.kind === 'dimension' && graphic.dimension) {
    const d = graphic.dimension;
    return [
      list(
        atom('dimension'),
        list(atom('type'), atom(d.kind)),
        list(atom('layer'), str(graphic.layer)),
        list(atom('uuid'), str(graphic.uuid)),
        list(
          atom('pts'),
          xy('xy', graphic.start),
          xy('xy', graphic.end),
          ...(d.third ? [xy('xy', d.third)] : []),
        ),
        list(atom('height'), atom(f(d.height))),
        ...(d.axis === 'y' ? [list(atom('orientation'), atom('vertical'))] : []),
        list(
          atom('format'),
          list(atom('units'), atom(d.units)),
          list(atom('precision'), atom(d.precision)),
          ...(d.prefix ? [list(atom('prefix'), str(d.prefix))] : []),
          ...(d.suffix ? [list(atom('suffix'), str(d.suffix))] : []),
        ),
        list(
          atom('style'),
          list(atom('thickness'), atom(f(graphic.width))),
          list(atom('arrow_length'), atom(f(d.arrowLength))),
          list(atom('text_position'), atom(d.textPosition)),
        ),
        effects,
      ),
    ];
  }
  if (graphic.kind === 'image' && graphic.image) {
    return [
      list(
        atom('image'),
        xy('at', graphic.start),
        list(atom('scale'), atom(f(Math.max(0.01, (graphic.end[0] - graphic.start[0]) / 20)))),
        list(atom('opacity'), atom(f(graphic.image.opacity))),
        ...layerUuid,
        list(atom('data'), str(graphic.image.dataUrl)),
      ),
    ];
  }
  if (graphic.kind === 'table' && graphic.table) {
    const t = graphic.table;
    return [
      list(
        atom('table'),
        xy('at', graphic.start),
        xy('end', graphic.end),
        list(atom('column_count'), atom(t.rows[0]?.length ?? 1)),
        list(atom('column_widths'), ...t.columnWidths.map((w) => atom(f(w)))),
        list(atom('row_height'), atom(f(t.rowHeight))),
        stroke,
        ...layerUuid,
        list(
          atom('cells'),
          ...t.rows.flatMap((row) =>
            row.map((cell) => list(atom('table_cell'), str(cell), effects)),
          ),
        ),
      ),
    ];
  }
  if (graphic.kind === 'polygon') {
    return [
      list(
        atom('gr_poly'),
        list(atom('pts'), ...(graphic.polygon ?? []).map((point) => xy('xy', point))),
        stroke,
        list(atom('fill'), atom(graphic.filled ? 'solid' : 'none')),
        ...layerUuid,
      ),
    ];
  }
  if (graphic.kind === 'text' || graphic.kind === 'textbox') {
    return [
      list(
        atom(graphic.kind === 'textbox' ? 'gr_text_box' : 'gr_text'),
        str(graphic.text ?? ''),
        graphic.kind === 'textbox'
          ? list(atom('start'), atom(f(graphic.start[0])), atom(f(graphic.start[1])))
          : list(
              atom('at'),
              atom(f(graphic.start[0])),
              atom(f(graphic.start[1])),
              atom(f(graphic.angle ?? 0)),
            ),
        ...(graphic.kind === 'textbox' ? [xy('end', graphic.end), stroke] : []),
        ...layerUuid,
        effects,
      ),
    ];
  }
  const head =
    graphic.kind === 'rect'
      ? 'gr_rect'
      : graphic.kind === 'circle'
        ? 'gr_circle'
        : graphic.kind === 'arc'
          ? 'gr_arc'
          : 'gr_line';
  return [
    list(
      atom(head),
      xy(graphic.kind === 'circle' ? 'center' : 'start', graphic.start),
      ...(graphic.kind === 'arc' ? [xy('mid', graphic.mid ?? graphic.end)] : []),
      xy('end', graphic.end),
      stroke,
      list(atom('fill'), atom(graphic.filled ? 'solid' : 'none')),
      ...layerUuid,
    ),
  ];
}

export function serializeBoard(board: Board): string {
  const property = (key: string, value: string, layer: string, uuid?: string) =>
    list(
      atom('property'),
      str(key),
      str(value),
      list(atom('at'), atom(0), atom(0), atom(0)),
      list(atom('layer'), str(layer)),
      ...(uuid ? [list(atom('uuid'), str(uuid))] : []),
      list(
        atom('effects'),
        list(
          atom('font'),
          list(atom('size'), atom(1), atom(1)),
          list(atom('thickness'), atom('0.15')),
        ),
      ),
    );
  const root = list(
    atom('kicad_pcb'),
    list(atom('version'), atom(20240108)),
    list(atom('generator'), str('dockflow')),
    list(atom('generator_version'), str('9.0')),
    list(
      atom('general'),
      list(atom('thickness'), atom(f(board.thickness))),
      list(atom('legacy_teardrops'), atom('no')),
    ),
    ...pageSetupToSexpr(board.pageSetup ?? normalizePageSetup(undefined)).filter(
      (node) => headOf(node) === 'paper' || headOf(node) === 'title_block',
    ),
    list(
      atom('layers'),
      ...board.layers.map((layer) => list(atom(layer.id), str(layer.name), atom(layer.type))),
    ),
    list(
      atom('setup'),
      list(atom('pad_to_mask_clearance'), atom(0)),
      ...(board.origins
        ? [
            list(
              atom('aux_axis_origin'),
              atom(f(board.origins.board[0])),
              atom(f(board.origins.board[1])),
            ),
            list(
              atom('grid_origin'),
              atom(f(board.origins.drill[0])),
              atom(f(board.origins.drill[1])),
            ),
          ]
        : []),
      ...(board.setupPreserved ?? []),
    ),
    ...board.nets.map((net) => list(atom('net'), atom(net.id), str(net.name))),
    ...board.footprints.map((fp) =>
      list(
        atom('footprint'),
        str(fp.libId),
        ...(fp.locked ? [atom('locked')] : []),
        list(atom('layer'), str(fp.layer)),
        list(atom('uuid'), str(fp.uuid)),
        list(atom('at'), atom(f(fp.x)), atom(f(fp.y)), atom(f(fp.angle))),
        property(
          'Reference',
          fp.reference,
          fp.layer === 'B.Cu' ? 'B.SilkS' : 'F.SilkS',
          fp.propertyUuids?.Reference,
        ),
        property(
          'Value',
          fp.value,
          fp.layer === 'B.Cu' ? 'B.Fab' : 'F.Fab',
          fp.propertyUuids?.Value,
        ),
        ...(fp.symbolPath ? [list(atom('path'), str(fp.symbolPath))] : []),
        ...Object.entries(fp.fields ?? {}).map(([key, value]) =>
          property(key, value, fp.layer === 'B.Cu' ? 'B.Fab' : 'F.Fab', fp.propertyUuids?.[key]),
        ),
        list(
          atom('attr'),
          atom('smd'),
          ...(fp.dnp ? [atom('dnp')] : []),
          ...(fp.excludeFromBom ? [atom('exclude_from_bom')] : []),
          ...(fp.excludeFromPos ? [atom('exclude_from_pos_files')] : []),
          ...(fp.excludeFromSim ? [atom('exclude_from_sim')] : []),
          ...(fp.boardOnly ? [atom('board_only')] : []),
        ),
        ...fp.pads.map((pad) =>
          list(
            atom('pad'),
            str(pad.number),
            atom(pad.type),
            atom(pad.shape),
            list(atom('at'), atom(f(pad.x)), atom(f(pad.y))),
            list(atom('size'), atom(f(pad.width)), atom(f(pad.height))),
            ...(pad.drill ? [list(atom('drill'), atom(f(pad.drill)))] : []),
            list(atom('layers'), ...pad.layers.map((layer) => str(layer))),
            list(atom('net'), atom(pad.netId), str(netName(board, pad.netId))),
            list(atom('uuid'), str(pad.uuid ?? newUuid())),
          ),
        ),
      ),
    ),
    ...board.tracks.map((track) =>
      list(
        atom('segment'),
        ...(track.locked ? [atom('locked')] : []),
        list(atom('start'), atom(f(track.start[0])), atom(f(track.start[1]))),
        list(atom('end'), atom(f(track.end[0])), atom(f(track.end[1]))),
        list(atom('width'), atom(f(track.width))),
        list(atom('layer'), str(track.layer)),
        list(atom('net'), atom(track.netId)),
        list(atom('uuid'), str(track.uuid)),
      ),
    ),
    ...board.vias.map((via) =>
      list(
        atom('via'),
        ...(via.locked ? [atom('locked')] : []),
        list(atom('at'), atom(f(via.x)), atom(f(via.y))),
        list(atom('size'), atom(f(via.size))),
        list(atom('drill'), atom(f(via.drill))),
        list(atom('layers'), str(via.layers[0]), str(via.layers[1])),
        list(atom('net'), atom(via.netId)),
        list(atom('uuid'), str(via.uuid)),
      ),
    ),
    ...board.zones.map((zone) => {
      const zoneLayers = zone.layers?.length ? zone.layers : [zone.layer];
      const pts = (polygon: Array<[number, number]>) =>
        list(atom('pts'), ...polygon.map(([x, y]) => list(atom('xy'), atom(f(x)), atom(f(y)))));
      const connectKind =
        zone.padConnection === 'solid'
          ? 'yes'
          : zone.padConnection === 'none'
            ? 'no'
            : zone.padConnection === 'thru-hole-thermal'
              ? 'thru_hole_only'
              : null;
      return list(
        atom('zone'),
        list(atom('net'), atom(zone.netId)),
        list(atom('net_name'), str(netName(board, zone.netId))),
        ...(zoneLayers.length > 1
          ? [list(atom('layers'), ...zoneLayers.map((layer) => str(layer)))]
          : [list(atom('layer'), str(zoneLayers[0] ?? zone.layer))]),
        list(atom('uuid'), str(zone.uuid)),
        ...(zone.name ? [list(atom('name'), str(zone.name))] : []),
        list(atom('hatch'), atom(zone.hatch ?? 'edge'), atom(f(zone.hatchPitch ?? 0.5))),
        list(atom('priority'), atom(zone.priority)),
        list(
          atom('connect_pads'),
          ...(connectKind ? [atom(connectKind)] : []),
          list(atom('clearance'), atom(f(zone.clearance))),
        ),
        list(atom('min_thickness'), atom(f(zone.minThickness ?? 0.25))),
        list(atom('filled_areas_thickness'), atom(zone.filledAreasThickness ? 'yes' : 'no')),
        ...(zone.keepout
          ? [
              list(
                atom('keepout'),
                list(atom('tracks'), atom(zone.keepout.tracks ? 'not_allowed' : 'allowed')),
                list(atom('vias'), atom(zone.keepout.vias ? 'not_allowed' : 'allowed')),
                list(atom('pads'), atom(zone.keepout.pads ? 'not_allowed' : 'allowed')),
                list(atom('copperpour'), atom(zone.keepout.copperPour ? 'not_allowed' : 'allowed')),
                list(atom('footprints'), atom(zone.keepout.footprints ? 'not_allowed' : 'allowed')),
              ),
            ]
          : []),
        list(
          atom('fill'),
          atom(zone.fillEnabled === false ? 'no' : 'yes'),
          ...(zone.fillMode === 'hatched' ? [list(atom('mode'), atom('hatch'))] : []),
          list(atom('thermal_gap'), atom(f(zone.thermalGap ?? 0.5))),
          list(atom('thermal_bridge_width'), atom(f(zone.thermalBridgeWidth ?? 0.5))),
          ...(zone.smoothing && zone.smoothing !== 'none'
            ? [
                list(atom('smoothing'), atom(zone.smoothing)),
                list(atom('radius'), atom(f(zone.smoothingRadius ?? 0))),
              ]
            : []),
          list(
            atom('island_removal_mode'),
            atom(zone.islandRemoval === 'never' ? 1 : zone.islandRemoval === 'below-area' ? 2 : 0),
          ),
          list(atom('island_area_min'), atom(f(zone.islandAreaMin ?? 0))),
          ...(zone.fillMode === 'hatched'
            ? [
                list(atom('hatch_thickness'), atom(f(zone.hatchThickness ?? 0.5))),
                list(atom('hatch_gap'), atom(f(zone.hatchGap ?? 0.5))),
                list(atom('hatch_orientation'), atom(f(zone.hatchOrientation ?? 0))),
              ]
            : []),
        ),
        list(atom('polygon'), pts(zone.polygon)),
        ...(zone.filledPolygons ?? []).map((filled) =>
          list(atom('filled_polygon'), list(atom('layer'), str(filled.layer)), pts(filled.polygon)),
        ),
      );
    }),
    ...board.graphics.flatMap(serializeGraphic),
    ...(board.groups ?? []).map((group) =>
      list(
        atom('group'),
        str(group.name),
        list(atom('uuid'), str(group.uuid)),
        list(atom('members'), ...group.members.map((member) => str(member))),
      ),
    ),
    ...board.preserved,
    list(atom('embedded_fonts'), atom('no')),
  );
  return `${serializeSexpr(root)}\n`;
}
