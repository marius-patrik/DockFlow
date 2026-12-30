/**
 * PCB placement operations (slice 10): align/distribute, grid/circle
 * arrange, linear/grid/circular arrays with reference numbering,
 * duplicate-with-next-reference, lock handling, exact position edits and
 * connected-track drag (move a footprint, its connected track endpoints
 * follow; the canvas drives it through `dragFootprintTo`).
 * Pure functions over the board model — the panel echoes locally and the
 * server (`kicad.placement.*`) is authoritative for agents (auto-MCP).
 * Locked footprints are never moved by group operations; they are
 * reported in `skippedLocked` instead of silently shifting.
 */
import { type Board, type FootprintInstance, padPosition } from './board';
import { newUuid } from './schematic';

export interface PlacementResult {
  board: Board;
  moved: string[];
  skippedLocked: string[];
  created: string[];
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
export const normalizeAngle = (angle: number) => round6(((angle % 360) + 360) % 360);

/** Courtyard bounds in board coordinates, rotation applied. */
export function footprintBounds(fp: FootprintInstance) {
  const radians = (fp.angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const width = fp.courtyardWidth * cos + fp.courtyardHeight * sin;
  const height = fp.courtyardWidth * sin + fp.courtyardHeight * cos;
  return {
    left: fp.x - width / 2,
    right: fp.x + width / 2,
    top: fp.y - height / 2,
    bottom: fp.y + height / 2,
    width,
    height,
    centerX: fp.x,
    centerY: fp.y,
  };
}

function targets(board: Board, uuids: string[]) {
  const wanted = new Set(uuids);
  const found = board.footprints.filter((fp) => wanted.has(fp.uuid));
  if (found.length === 0) throw new Error('no matching footprints');
  return {
    movable: found.filter((fp) => !fp.locked),
    skippedLocked: found.filter((fp) => fp.locked).map((fp) => fp.uuid),
  };
}

function applyPositions(
  board: Board,
  positions: Map<string, { x: number; y: number; angle?: number }>,
  skippedLocked: string[],
  created: FootprintInstance[] = [],
): PlacementResult {
  return {
    board: {
      ...board,
      footprints: [
        ...board.footprints.map((fp) => {
          const at = positions.get(fp.uuid);
          return at
            ? {
                ...fp,
                x: round6(at.x),
                y: round6(at.y),
                ...(at.angle === undefined ? {} : { angle: normalizeAngle(at.angle) }),
              }
            : fp;
        }),
        ...created,
      ],
    },
    moved: [...positions.keys()],
    skippedLocked,
    created: created.map((fp) => fp.uuid),
  };
}

export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

/** Align movable footprints to the extreme/centre courtyard edge of the group. */
export function alignFootprints(board: Board, uuids: string[], mode: AlignMode): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  if (movable.length < 2) throw new Error('align needs at least two unlocked footprints');
  const bounds = movable.map((fp) => ({ fp, box: footprintBounds(fp) }));
  const positions = new Map<string, { x: number; y: number }>();
  for (const { fp, box } of bounds) {
    let { x, y } = fp;
    if (mode === 'left') x += Math.min(...bounds.map((b) => b.box.left)) - box.left;
    if (mode === 'right') x += Math.max(...bounds.map((b) => b.box.right)) - box.right;
    if (mode === 'center-x')
      x =
        (Math.min(...bounds.map((b) => b.box.left)) + Math.max(...bounds.map((b) => b.box.right))) /
        2;
    if (mode === 'top') y += Math.min(...bounds.map((b) => b.box.top)) - box.top;
    if (mode === 'bottom') y += Math.max(...bounds.map((b) => b.box.bottom)) - box.bottom;
    if (mode === 'center-y')
      y =
        (Math.min(...bounds.map((b) => b.box.top)) + Math.max(...bounds.map((b) => b.box.bottom))) /
        2;
    positions.set(fp.uuid, { x, y });
  }
  return applyPositions(board, positions, skippedLocked);
}

/** Equal centre spacing along an axis; the two extreme footprints stay put. */
export function distributeFootprints(
  board: Board,
  uuids: string[],
  axis: 'horizontal' | 'vertical',
): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  if (movable.length < 3) throw new Error('distribute needs at least three unlocked footprints');
  const sorted = [...movable].sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  const first = sorted[0] as FootprintInstance;
  const last = sorted[sorted.length - 1] as FootprintInstance;
  const start = axis === 'horizontal' ? first.x : first.y;
  const step = ((axis === 'horizontal' ? last.x : last.y) - start) / (sorted.length - 1);
  const positions = new Map(
    sorted.map((fp, index) => [
      fp.uuid,
      axis === 'horizontal'
        ? { x: start + step * index, y: fp.y }
        : { x: fp.x, y: start + step * index },
    ]),
  );
  return applyPositions(board, positions, skippedLocked);
}

export interface ArrangeGridOptions {
  columns: number;
  pitchX: number;
  pitchY: number;
  originX?: number | undefined;
  originY?: number | undefined;
  order?: 'selection' | 'reference' | undefined;
}

/** Arrange in a grid; default origin is the group's top-left footprint centre. */
export function arrangeGrid(
  board: Board,
  uuids: string[],
  options: ArrangeGridOptions,
): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  if (movable.length === 0) throw new Error('arrange needs at least one unlocked footprint');
  if (!Number.isInteger(options.columns) || options.columns < 1 || options.columns > 1000)
    throw new Error('columns must be an integer between 1 and 1000');
  const ordered =
    options.order === 'reference'
      ? [...movable].sort((a, b) =>
          a.reference.localeCompare(b.reference, undefined, { numeric: true }),
        )
      : uuids
          .map((uuid) => movable.find((fp) => fp.uuid === uuid))
          .filter((fp): fp is FootprintInstance => Boolean(fp));
  const originX = options.originX ?? Math.min(...ordered.map((fp) => fp.x));
  const originY = options.originY ?? Math.min(...ordered.map((fp) => fp.y));
  const positions = new Map(
    ordered.map((fp, index) => [
      fp.uuid,
      {
        x: originX + (index % options.columns) * options.pitchX,
        y: originY + Math.floor(index / options.columns) * options.pitchY,
      },
    ]),
  );
  return applyPositions(board, positions, skippedLocked);
}

export interface ArrangeCircleOptions {
  radius: number;
  centerX?: number | undefined;
  centerY?: number | undefined;
  startAngle?: number | undefined;
  /** Rotate each footprint to face outward (radial), along the ring (tangent), or keep. */
  orient?: 'keep' | 'radial' | 'tangent' | undefined;
}

/** Arrange evenly on a circle; default centre is the group centroid. */
export function arrangeCircle(
  board: Board,
  uuids: string[],
  options: ArrangeCircleOptions,
): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  if (movable.length === 0) throw new Error('arrange needs at least one unlocked footprint');
  if (!(options.radius > 0)) throw new Error('radius must be positive');
  const ordered = uuids
    .map((uuid) => movable.find((fp) => fp.uuid === uuid))
    .filter((fp): fp is FootprintInstance => Boolean(fp));
  const centerX = options.centerX ?? ordered.reduce((sum, fp) => sum + fp.x, 0) / ordered.length;
  const centerY = options.centerY ?? ordered.reduce((sum, fp) => sum + fp.y, 0) / ordered.length;
  const start = options.startAngle ?? -90;
  const positions = new Map(
    ordered.map((fp, index) => {
      const degrees = start + (360 / ordered.length) * index;
      const radians = (degrees * Math.PI) / 180;
      const angle =
        options.orient === 'radial'
          ? degrees + 90
          : options.orient === 'tangent'
            ? degrees + 180
            : undefined;
      return [
        fp.uuid,
        {
          x: centerX + options.radius * Math.cos(radians),
          y: centerY + options.radius * Math.sin(radians),
          ...(angle === undefined ? {} : { angle }),
        },
      ];
    }),
  );
  return applyPositions(board, positions, skippedLocked);
}

/** Next free reference for a prefix: R7 -> R8 (skipping taken numbers), LED -> LED1. */
export function nextReference(board: Board, reference: string, taken = new Set<string>()): string {
  const match = /^(.*?)(\d+)$/.exec(reference);
  const prefix = match ? (match[1] as string) : reference;
  let index = match ? Number(match[2]) + 1 : 1;
  const used = new Set([...board.footprints.map((fp) => fp.reference), ...taken]);
  while (used.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}

function cloneFootprint(
  source: FootprintInstance,
  reference: string,
  x: number,
  y: number,
  angle: number,
): FootprintInstance {
  return {
    ...source,
    uuid: newUuid(),
    reference,
    x: round6(x),
    y: round6(y),
    angle: normalizeAngle(angle),
    locked: false,
    pads: source.pads.map((pad) => ({ ...pad, layers: [...pad.layers] })),
  };
}

function sourceFootprint(board: Board, uuid: string): FootprintInstance {
  const source = board.footprints.find((fp) => fp.uuid === uuid);
  if (!source) throw new Error('footprint not found');
  return source;
}

/** Duplicate one footprint with the next free reference (pads keep their nets). */
export function duplicateFootprint(
  board: Board,
  uuid: string,
  offsetX = 5,
  offsetY = 0,
): PlacementResult {
  const source = sourceFootprint(board, uuid);
  const copy = cloneFootprint(
    source,
    nextReference(board, source.reference),
    source.x + offsetX,
    source.y + offsetY,
    source.angle,
  );
  return applyPositions(board, new Map(), [], [copy]);
}

export type ArrayOptions =
  | {
      kind: 'linear';
      count: number;
      pitchX: number;
      pitchY: number;
      angleStep?: number | undefined;
    }
  | { kind: 'grid'; rows: number; columns: number; pitchX: number; pitchY: number }
  | {
      kind: 'circular';
      count: number;
      radius: number;
      startAngle?: number | undefined;
      angleStep?: number | undefined;
      orient?: 'keep' | 'radial' | 'tangent' | undefined;
    };

/**
 * Array copies of one footprint (the original is instance 1). References
 * number sequentially from the next free value; copies keep pad nets so a
 * repeated block stays connected exactly like KiCad's array tool.
 */
export function arrayFootprint(board: Board, uuid: string, options: ArrayOptions): PlacementResult {
  const source = sourceFootprint(board, uuid);
  const spots: Array<{ x: number; y: number; angle: number }> = [];
  if (options.kind === 'linear') {
    if (!Number.isInteger(options.count) || options.count < 2 || options.count > 1000)
      throw new Error('count must be an integer between 2 and 1000');
    for (let i = 1; i < options.count; i++)
      spots.push({
        x: source.x + options.pitchX * i,
        y: source.y + options.pitchY * i,
        angle: source.angle + (options.angleStep ?? 0) * i,
      });
  } else if (options.kind === 'grid') {
    const { rows, columns } = options;
    if (
      !Number.isInteger(rows) ||
      !Number.isInteger(columns) ||
      rows < 1 ||
      columns < 1 ||
      rows * columns < 2 ||
      rows * columns > 1000
    )
      throw new Error('grid must hold between 2 and 1000 instances');
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < columns; col++) {
        if (row === 0 && col === 0) continue;
        spots.push({
          x: source.x + options.pitchX * col,
          y: source.y + options.pitchY * row,
          angle: source.angle,
        });
      }
  } else {
    if (!Number.isInteger(options.count) || options.count < 2 || options.count > 1000)
      throw new Error('count must be an integer between 2 and 1000');
    if (!(options.radius > 0)) throw new Error('radius must be positive');
    const start = options.startAngle ?? -90;
    const step = options.angleStep ?? 360 / options.count;
    for (let i = 1; i < options.count; i++) {
      const degrees = start + step * i;
      const radians = (degrees * Math.PI) / 180;
      spots.push({
        x: source.x + options.radius * Math.cos(radians),
        y: source.y + options.radius * Math.sin(radians),
        angle:
          options.orient === 'radial'
            ? degrees + 90
            : options.orient === 'tangent'
              ? degrees + 180
              : source.angle,
      });
    }
  }
  const taken = new Set<string>();
  const created = spots.map((spot) => {
    const reference = nextReference(board, source.reference, taken);
    taken.add(reference);
    return cloneFootprint(source, reference, spot.x, spot.y, spot.angle);
  });
  return applyPositions(board, new Map(), [], created);
}

export interface FootprintPosition {
  x?: number | undefined;
  y?: number | undefined;
  angle?: number | undefined;
  layer?: string | undefined;
  locked?: boolean | undefined;
}

/** Exact position edit (the Position dialog) — arbitrary angle, side, lock flag. */
export function setFootprintPosition(
  board: Board,
  uuid: string,
  position: FootprintPosition,
): PlacementResult {
  const source = sourceFootprint(board, uuid);
  if (
    source.locked &&
    position.locked !== false &&
    (position.x !== undefined ||
      position.y !== undefined ||
      position.angle !== undefined ||
      position.layer !== undefined)
  )
    throw new Error(`${source.reference} is locked`);
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) =>
        fp.uuid === uuid
          ? {
              ...fp,
              ...(position.x === undefined ? {} : { x: round6(position.x) }),
              ...(position.y === undefined ? {} : { y: round6(position.y) }),
              ...(position.angle === undefined ? {} : { angle: normalizeAngle(position.angle) }),
              ...(position.layer === undefined ? {} : { layer: position.layer }),
              ...(position.locked === undefined ? {} : { locked: position.locked }),
            }
          : fp,
      ),
    },
    moved: [uuid],
    skippedLocked: [],
    created: [],
  };
}

/** Lock or unlock a set of footprints (tracks/graphics lock with their items). */
export function setFootprintsLocked(
  board: Board,
  uuids: string[],
  locked: boolean,
): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  void movable;
  void skippedLocked;
  const wanted = new Set(uuids);
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) => (wanted.has(fp.uuid) ? { ...fp, locked } : fp)),
    },
    moved: uuids.filter((uuid) => board.footprints.some((fp) => fp.uuid === uuid)),
    skippedLocked: [],
    created: [],
  };
}

export interface ConnectedDragResult extends PlacementResult {
  /** Track endpoints that followed the footprint, in board track order. */
  movedTrackEndpoints: Array<{ trackUuid: string; end: 'start' | 'end' }>;
  /** Connected tracks left behind because they are locked. */
  skippedLockedTracks: string[];
}

/** Endpoint-to-pad-centre coincidence tolerance for a connected track, mm. */
const CONNECT_EPSILON_MM = 0.001;

/**
 * Drag one footprint by (dx, dy) with its connected tracks (KiCad move
 * with connected tracks): a track endpoint coincident with a pad centre
 * of the footprint, on the pad's net and copper layer (through-hole pads
 * connect on every layer), follows by the same delta; the far endpoint
 * stays, so the track stretches. Endpoints on other nets/layers, vias
 * and graphics do not move. A locked footprint refuses by name; locked
 * connected tracks stay and are reported, never silently stretched.
 */
export function dragFootprintWithConnectedTracks(
  board: Board,
  uuid: string,
  dx: number,
  dy: number,
): ConnectedDragResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new Error('drag delta must be finite');
  const source = sourceFootprint(board, uuid);
  if (source.locked) throw new Error(`${source.reference} is locked`);
  const pads = source.pads.map((pad) => ({
    at: padPosition(source, pad),
    netId: pad.netId,
    layer: pad.type === 'thru_hole' ? null : source.layer,
  }));
  const connected = (point: [number, number], netId: number, layer: string) =>
    pads.some(
      (pad) =>
        pad.netId === netId &&
        (pad.layer === null || pad.layer === layer) &&
        Math.abs(pad.at[0] - point[0]) <= CONNECT_EPSILON_MM &&
        Math.abs(pad.at[1] - point[1]) <= CONNECT_EPSILON_MM,
    );
  const movedTrackEndpoints: ConnectedDragResult['movedTrackEndpoints'] = [];
  const skippedLockedTracks: string[] = [];
  const tracks = board.tracks.map((track) => {
    const startHit = connected(track.start, track.netId, track.layer);
    const endHit = connected(track.end, track.netId, track.layer);
    if (!startHit && !endHit) return track;
    if (track.locked) {
      skippedLockedTracks.push(track.uuid);
      return track;
    }
    if (startHit) movedTrackEndpoints.push({ trackUuid: track.uuid, end: 'start' });
    if (endHit) movedTrackEndpoints.push({ trackUuid: track.uuid, end: 'end' });
    return {
      ...track,
      start: startHit
        ? ([round6(track.start[0] + dx), round6(track.start[1] + dy)] as [number, number])
        : track.start,
      end: endHit
        ? ([round6(track.end[0] + dx), round6(track.end[1] + dy)] as [number, number])
        : track.end,
    };
  });
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) =>
        fp.uuid === uuid ? { ...fp, x: round6(fp.x + dx), y: round6(fp.y + dy) } : fp,
      ),
      tracks,
    },
    moved: [uuid],
    skippedLocked: [],
    created: [],
    movedTrackEndpoints,
    skippedLockedTracks,
  };
}

/**
 * Canvas-drag step: move one footprint so its centre lands on the absolute
 * board point (x, y), connected track endpoints following. Pointer-move
 * handlers call this once per event with the cursor-derived target, so
 * successive steps compose — endpoints that followed stay coincident with
 * their pads and keep following, and a step onto the current position is
 * a no-op that reports no moved endpoints.
 */
export function dragFootprintTo(
  board: Board,
  uuid: string,
  x: number,
  y: number,
): ConnectedDragResult {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('drag target must be finite');
  const source = sourceFootprint(board, uuid);
  const dx = round6(x - source.x);
  const dy = round6(y - source.y);
  if (dx === 0 && dy === 0) {
    if (source.locked) throw new Error(`${source.reference} is locked`);
    return {
      board,
      moved: [uuid],
      skippedLocked: [],
      created: [],
      movedTrackEndpoints: [],
      skippedLockedTracks: [],
    };
  }
  return dragFootprintWithConnectedTracks(board, uuid, dx, dy);
}
