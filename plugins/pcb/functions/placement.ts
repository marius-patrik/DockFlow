import type { Board, FootprintInstance } from './board';
import { normalizeAngle } from './normalize-angle';
import { applyPositions } from './placement-apply-positions';
import { round6 } from './placement-round6';
import { targets } from './placement-targets';
import { newUuid } from './schematic/new-uuid';

export interface PlacementResult {
  board: Board;
  moved: string[];
  skippedLocked: string[];
  created: string[];
}

export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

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
export const CONNECT_EPSILON_MM = 0.001;
export { alignFootprints } from './align-footprints';
export { distributeFootprints } from './distribute-footprints';
export { dragFootprintTo } from './drag-footprint-to';
export { dragFootprintWithConnectedTracks } from './drag-footprint-with-connected-tracks';
export { normalizeAngle } from './normalize-angle';
export { footprintBounds } from './placement-footprint-bounds';
