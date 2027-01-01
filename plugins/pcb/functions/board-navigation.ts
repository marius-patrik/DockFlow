/**
 * Board navigation engine (slice 40, .agents/requirements/kicad-board-navigation.md):
 * item catalogue, selection filter, box select, click cycling, find,
 * measure with snap, net/length/clearance inspectors, zoom-to-fit and
 * visibility-toggle state. Pure over the board model; panel renders,
 * `kicad.navigation.*` procedures project it as MCP tools.
 */
import type { Board } from './board';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type BoardItemKind = 'footprint' | 'pad' | 'track' | 'via' | 'zone' | 'graphic' | 'text';

export const BOARD_ITEM_KINDS: BoardItemKind[] = [
  'footprint',
  'pad',
  'track',
  'via',
  'zone',
  'graphic',
  'text',
];

export interface BoardItem {
  uuid: string;
  kind: BoardItemKind;
  label: string;
  layer: string;
  netId?: number | undefined;
  bounds: Bounds;
  centre: [number, number];
}

const boundsOf = (points: Array<[number, number]>, pad = 0): Bounds => {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
};

const centreOf = (b: Bounds): [number, number] => [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
const areaOf = (b: Bounds) => Math.max(0, b.maxX - b.minX) * Math.max(0, b.maxY - b.minY);

const rotate = (x: number, y: number, angleDeg: number): [number, number] => {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [x * cos - y * sin, x * sin + y * cos];
};

/** Every selectable board item with bounds, in stable catalogue order. */
export function boardItems(board: Board): BoardItem[] {
  const items: BoardItem[] = [];
  const netName = new Map(board.nets.map((net) => [net.id, net.name]));
  for (const fp of board.footprints) {
    const hw = Math.max(fp.courtyardWidth, 0.1) / 2;
    const hh = Math.max(fp.courtyardHeight, 0.1) / 2;
    const corners = (
      [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh],
      ] as Array<[number, number]>
    ).map(([x, y]) => {
      const [rx, ry] = rotate(x, y, fp.angle || 0);
      return [fp.x + rx, fp.y + ry] as [number, number];
    });
    const bounds = boundsOf(corners);
    items.push({
      uuid: fp.uuid,
      kind: 'footprint',
      label: fp.reference,
      layer: fp.layer,
      bounds,
      centre: [fp.x, fp.y],
    });
    for (const pad of fp.pads) {
      const [rx, ry] = rotate(pad.x, pad.y, fp.angle || 0);
      const cx = fp.x + rx;
      const cy = fp.y + ry;
      const pb = boundsOf([[cx, cy]], Math.max(pad.width, pad.height) / 2);
      items.push({
        uuid: `${fp.uuid}:pad:${pad.number}`,
        kind: 'pad',
        label: `${fp.reference}.${pad.number}`,
        layer: pad.layers[0] ?? fp.layer,
        netId: pad.netId,
        bounds: pb,
        centre: [cx, cy],
      });
    }
  }
  for (const track of board.tracks) {
    const bounds = boundsOf([track.start, track.end], track.width / 2);
    items.push({
      uuid: track.uuid,
      kind: 'track',
      label: netName.get(track.netId) ?? `net ${track.netId}`,
      layer: track.layer,
      netId: track.netId,
      bounds,
      centre: centreOf(bounds),
    });
  }
  for (const via of board.vias) {
    const bounds = boundsOf([[via.x, via.y]], via.size / 2);
    items.push({
      uuid: via.uuid,
      kind: 'via',
      label: netName.get(via.netId) ?? `net ${via.netId}`,
      layer: via.layers[0],
      netId: via.netId,
      bounds,
      centre: [via.x, via.y],
    });
  }
  for (const zone of board.zones) {
    const bounds = boundsOf(zone.polygon);
    items.push({
      uuid: zone.uuid,
      kind: 'zone',
      label: zone.name ?? netName.get(zone.netId) ?? `net ${zone.netId}`,
      layer: zone.layer,
      netId: zone.netId,
      bounds,
      centre: centreOf(bounds),
    });
  }
  for (const graphic of board.graphics) {
    const points = graphic.polygon?.length ? graphic.polygon : [graphic.start, graphic.end];
    const bounds = boundsOf(points, Math.max(graphic.width, 0.05) / 2);
    const isText = graphic.kind === 'text' || graphic.kind === 'textbox';
    items.push({
      uuid: graphic.uuid,
      kind: isText ? 'text' : 'graphic',
      label: graphic.text ?? graphic.kind,
      layer: graphic.layer,
      ...(graphic.netId !== undefined ? { netId: graphic.netId } : {}),
      bounds,
      centre: centreOf(bounds),
    });
  }
  return items;
}

export interface SelectionFilter {
  kinds: BoardItemKind[];
  layers: string[];
}

/** Junk-tolerant filter normalisation; empty kinds/layers mean all. */
export function normalizeSelectionFilter(raw: unknown): SelectionFilter {
  const obj = (raw ?? {}) as { kinds?: unknown; layers?: unknown };
  const kinds = Array.isArray(obj.kinds)
    ? [
        ...new Set(
          obj.kinds.filter((k): k is BoardItemKind =>
            BOARD_ITEM_KINDS.includes(k as BoardItemKind),
          ),
        ),
      ]
    : [];
  const layers = Array.isArray(obj.layers)
    ? [
        ...new Set(obj.layers.filter((l): l is string => typeof l === 'string' && l.length > 0)),
      ].slice(0, 64)
    : [];
  return { kinds, layers };
}

export function filterItems(items: BoardItem[], filter: SelectionFilter): BoardItem[] {
  return items.filter(
    (item) =>
      (filter.kinds.length === 0 || filter.kinds.includes(item.kind)) &&
      (filter.layers.length === 0 || filter.layers.includes(item.layer)),
  );
}

export function itemCounts(items: BoardItem[]): Record<BoardItemKind, number> {
  const counts = Object.fromEntries(BOARD_ITEM_KINDS.map((k) => [k, 0])) as Record<
    BoardItemKind,
    number
  >;
  for (const item of items) counts[item.kind] += 1;
  return counts;
}

const intersects = (a: Bounds, b: Bounds) =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
const contains = (outer: Bounds, inner: Bounds) =>
  inner.minX >= outer.minX &&
  inner.maxX <= outer.maxX &&
  inner.minY >= outer.minY &&
  inner.maxY <= outer.maxY;

/** Drag-box selection; rect corners may arrive in any order. */
export function boxSelect(
  board: Board,
  rect: Bounds,
  filter: SelectionFilter,
  mode: 'intersect' | 'contain' = 'intersect',
): string[] {
  const box: Bounds = {
    minX: Math.min(rect.minX, rect.maxX),
    minY: Math.min(rect.minY, rect.maxY),
    maxX: Math.max(rect.minX, rect.maxX),
    maxY: Math.max(rect.minY, rect.maxY),
  };
  return filterItems(boardItems(board), filter)
    .filter((item) =>
      mode === 'contain' ? contains(box, item.bounds) : intersects(box, item.bounds),
    )
    .map((item) => item.uuid);
}

/** Overlapping items at a point, smallest first (pad before zone). */
export function itemsAtPoint(
  board: Board,
  point: [number, number],
  filter: SelectionFilter,
): BoardItem[] {
  return filterItems(boardItems(board), filter)
    .filter(
      (item) =>
        point[0] >= item.bounds.minX &&
        point[0] <= item.bounds.maxX &&
        point[1] >= item.bounds.minY &&
        point[1] <= item.bounds.maxY,
    )
    .sort((a, b) => areaOf(a.bounds) - areaOf(b.bounds) || a.uuid.localeCompare(b.uuid));
}

/** Next overlapping item after `currentUuid`, wrapping; null on a miss. */
export function cycleAtPoint(
  board: Board,
  point: [number, number],
  filter: SelectionFilter,
  currentUuid?: string | null,
): BoardItem | null {
  const hits = itemsAtPoint(board, point, filter);
  if (hits.length === 0) return null;
  const index = hits.findIndex((item) => item.uuid === currentUuid);
  return hits[(index + 1) % hits.length] ?? null;
}

const fold = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface FindHit {
  kind: 'footprint' | 'net' | 'text' | 'zone';
  label: string;
  detail: string;
  uuid?: string | undefined;
  netId?: number | undefined;
  centre: [number, number];
  bounds: Bounds;
  rank: number;
}

/** Find footprint / net / text / zone, ranked exact > prefix > substring. */
export function findOnBoard(board: Board, query: string, cap = 100): FindHit[] {
  const q = fold(query.trim());
  if (!q) return [];
  const items = boardItems(board);
  const hits: FindHit[] = [];
  const rankOf = (label: string) => {
    const folded = fold(label);
    if (folded === q) return 0;
    if (folded.startsWith(q)) return 1;
    if (folded.includes(q)) return 2;
    return -1;
  };
  for (const fp of board.footprints) {
    const rank = Math.min(
      ...[fp.reference, fp.value, fp.libId].map((s) => {
        const r = rankOf(s);
        return r < 0 ? 99 : r;
      }),
    );
    if (rank > 2) continue;
    const item = items.find((i) => i.uuid === fp.uuid);
    if (!item) continue;
    hits.push({
      kind: 'footprint',
      label: fp.reference,
      detail: `${fp.value} · ${fp.libId}`,
      uuid: fp.uuid,
      centre: item.centre,
      bounds: item.bounds,
      rank,
    });
  }
  for (const net of board.nets) {
    if (!net.name) continue;
    const rank = rankOf(net.name);
    if (rank < 0) continue;
    const members = items.filter((i) => i.netId === net.id);
    const bounds = members.length
      ? boundsOf(
          members.flatMap(
            (i) =>
              [
                [i.bounds.minX, i.bounds.minY],
                [i.bounds.maxX, i.bounds.maxY],
              ] as Array<[number, number]>,
          ),
        )
      : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    hits.push({
      kind: 'net',
      label: net.name,
      detail: `${members.length} items`,
      netId: net.id,
      centre: centreOf(bounds),
      bounds,
      rank,
    });
  }
  for (const item of items) {
    if (item.kind !== 'text' && item.kind !== 'zone') continue;
    const rank = rankOf(item.label);
    if (rank < 0) continue;
    hits.push({
      kind: item.kind,
      label: item.label,
      detail: item.layer,
      uuid: item.uuid,
      ...(item.netId !== undefined ? { netId: item.netId } : {}),
      centre: item.centre,
      bounds: item.bounds,
      rank,
    });
  }
  return hits
    .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label))
    .slice(0, Math.max(1, Math.min(cap, 500)));
}

export interface SnapResult {
  point: [number, number];
  snappedTo: string | null;
}

/** Snap to nearest pad/track-end/via centre within threshold, else grid. */
export function snapPoint(
  board: Board,
  point: [number, number],
  options: { gridMm?: number; thresholdMm?: number } = {},
): SnapResult {
  const threshold = options.thresholdMm ?? 1;
  let best: { point: [number, number]; label: string; dist: number } | null = null;
  const consider = (candidate: [number, number], label: string) => {
    const dist = Math.hypot(candidate[0] - point[0], candidate[1] - point[1]);
    if (dist <= threshold && (!best || dist < best.dist)) best = { point: candidate, label, dist };
  };
  for (const item of boardItems(board)) {
    if (item.kind === 'pad' || item.kind === 'via') consider(item.centre, item.label);
  }
  for (const track of board.tracks) {
    consider(track.start, 'track end');
    consider(track.end, 'track end');
  }
  if (best)
    return {
      point: (best as { point: [number, number] }).point,
      snappedTo: (best as { label: string }).label,
    };
  const grid = options.gridMm ?? 0;
  if (grid > 0) {
    return {
      point: [Math.round(point[0] / grid) * grid, Math.round(point[1] / grid) * grid],
      snappedTo: `grid ${grid}mm`,
    };
  }
  return { point, snappedTo: null };
}

export interface Measurement {
  from: SnapResult;
  to: SnapResult;
  distance: number;
  dx: number;
  dy: number;
  angleDeg: number;
}

export function measure(
  board: Board,
  from: [number, number],
  to: [number, number],
  options: { gridMm?: number; thresholdMm?: number; snap?: boolean } = {},
): Measurement {
  const a =
    options.snap === false ? { point: from, snappedTo: null } : snapPoint(board, from, options);
  const b = options.snap === false ? { point: to, snappedTo: null } : snapPoint(board, to, options);
  const dx = b.point[0] - a.point[0];
  const dy = b.point[1] - a.point[1];
  return {
    from: a,
    to: b,
    distance: Math.hypot(dx, dy),
    dx,
    dy,
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

const trackLength = (t: Board['tracks'][number]) =>
  Math.hypot(t.end[0] - t.start[0], t.end[1] - t.start[1]);

export interface NetInspection {
  netId: number;
  name: string;
  pads: string[];
  trackCount: number;
  trackLengthMm: number;
  lengthByLayer: Record<string, number>;
  viaCount: number;
  zoneCount: number;
  bounds: Bounds | null;
}

export function inspectNet(board: Board, netId: number): NetInspection {
  const items = boardItems(board).filter((i) => i.netId === netId);
  const tracks = board.tracks.filter((t) => t.netId === netId);
  const lengthByLayer: Record<string, number> = {};
  for (const track of tracks) {
    lengthByLayer[track.layer] = (lengthByLayer[track.layer] ?? 0) + trackLength(track);
  }
  return {
    netId,
    name: board.nets.find((n) => n.id === netId)?.name ?? '',
    pads: items.filter((i) => i.kind === 'pad').map((i) => i.label),
    trackCount: tracks.length,
    trackLengthMm: tracks.reduce((sum, t) => sum + trackLength(t), 0),
    lengthByLayer,
    viaCount: board.vias.filter((v) => v.netId === netId).length,
    zoneCount: board.zones.filter((z) => z.netId === netId).length,
    bounds: items.length
      ? boundsOf(
          items.flatMap(
            (i) =>
              [
                [i.bounds.minX, i.bounds.minY],
                [i.bounds.maxX, i.bounds.maxY],
              ] as Array<[number, number]>,
          ),
        )
      : null,
  };
}

export interface NetLength {
  netId: number;
  name: string;
  totalMm: number;
  byLayer: Record<string, number>;
  byWidth: Record<string, number>;
}

export function inspectLengths(board: Board): { nets: NetLength[]; totalMm: number } {
  const nets = board.nets
    .map((net) => {
      const tracks = board.tracks.filter((t) => t.netId === net.id);
      const byLayer: Record<string, number> = {};
      const byWidth: Record<string, number> = {};
      for (const track of tracks) {
        byLayer[track.layer] = (byLayer[track.layer] ?? 0) + trackLength(track);
        const key = String(track.width);
        byWidth[key] = (byWidth[key] ?? 0) + trackLength(track);
      }
      return {
        netId: net.id,
        name: net.name,
        totalMm: tracks.reduce((sum, t) => sum + trackLength(t), 0),
        byLayer,
        byWidth,
      };
    })
    .filter((n) => n.totalMm > 0)
    .sort((a, b) => b.totalMm - a.totalMm);
  return { nets, totalMm: nets.reduce((sum, n) => sum + n.totalMm, 0) };
}

const boundsGap = (a: Bounds, b: Bounds) => {
  const dx = Math.max(b.minX - a.maxX, a.minX - b.maxX, 0);
  const dy = Math.max(b.minY - a.maxY, a.minY - b.maxY, 0);
  return Math.hypot(dx, dy);
};

/**
 * Bounds-based clearance from an item to the nearest other-net item.
 * Zones are excluded: their outline bounds contain the board, so a
 * bounds gap would always read 0 — zone clearance is DRC's job.
 */
export function inspectClearance(
  board: Board,
  uuid: string,
): {
  uuid: string;
  nearest: { uuid: string; label: string; kind: BoardItemKind; gapMm: number } | null;
} {
  const items = boardItems(board);
  const self = items.find((i) => i.uuid === uuid);
  if (!self) return { uuid, nearest: null };
  let nearest: { uuid: string; label: string; kind: BoardItemKind; gapMm: number } | null = null;
  for (const item of items) {
    if (item.uuid === uuid) continue;
    if (self.netId !== undefined && item.netId === self.netId) continue;
    if (item.uuid.startsWith(`${uuid}:pad:`)) continue;
    if (uuid.startsWith(`${item.uuid}:pad:`)) continue;
    if (item.kind === 'zone') continue;
    const gapMm = boundsGap(self.bounds, item.bounds);
    if (!nearest || gapMm < nearest.gapMm) {
      nearest = { uuid: item.uuid, label: item.label, kind: item.kind, gapMm };
    }
  }
  return { uuid, nearest };
}

export function boardCatalogueBounds(board: Board): Bounds | null {
  const items = boardItems(board);
  if (items.length === 0) return null;
  return boundsOf(
    items.flatMap(
      (i) =>
        [
          [i.bounds.minX, i.bounds.minY],
          [i.bounds.maxX, i.bounds.maxY],
        ] as Array<[number, number]>,
    ),
  );
}

/** View fitting bounds into a viewport (px) with margin, scale clamped. */
export function zoomFit(
  bounds: Bounds,
  viewport: { width: number; height: number },
  marginPx = 24,
): { x: number; y: number; scale: number } {
  const w = Math.max(bounds.maxX - bounds.minX, 0.1);
  const h = Math.max(bounds.maxY - bounds.minY, 0.1);
  const scale = Math.min(
    Math.max((viewport.width - marginPx * 2) / w, 0.1),
    Math.max((viewport.height - marginPx * 2) / h, 0.1),
    100,
  );
  const [cx, cy] = centreOf(bounds);
  return { x: viewport.width / 2 - cx * scale, y: viewport.height / 2 - cy * scale, scale };
}

export interface BoardVisibility {
  ratsnest: boolean;
  zoneFill: boolean;
  footprintText: boolean;
}

export function normalizeBoardVisibility(raw: unknown): BoardVisibility {
  const obj = (raw ?? {}) as Partial<Record<keyof BoardVisibility, unknown>>;
  return {
    ratsnest: obj.ratsnest !== false,
    zoneFill: obj.zoneFill !== false,
    footprintText: obj.footprintText !== false,
  };
}
