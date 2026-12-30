/** Part 1 of 3 — split from ../board.ts; entry re-exports all parts. */
import { compileNets, newUuid, type Schematic } from '../schematic';
import type { PageSetup } from '../schematic-graphics';
import type { SExpr } from '../sexpr';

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
export interface FootprintTemplate {
  pads: Array<Omit<Pad, 'netId'>>;
  courtyard: [number, number];
}
export const smd = (
  number: string,
  x: number,
  y: number,
  w: number,
  h: number,
): Omit<Pad, 'netId'> => ({
  number,
  type: 'smd',
  shape: 'roundrect',
  x,
  y,
  width: w,
  height: h,
  layers: ['F.Cu', 'F.Paste', 'F.Mask'],
});
export const twoPad = (pitch: number, w: number, h: number): FootprintTemplate => ({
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
export interface CopperNode {
  key: string;
  netId: number;
  x: number;
  y: number;
  layer: string;
  ref?: string | undefined;
}
export function copperNodes(board: Board): CopperNode[] {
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

export const near = (a: CopperNode, b: CopperNode, tolerance = 0.35) =>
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
export function segmentDistance(a: Track, b: Track): number {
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
