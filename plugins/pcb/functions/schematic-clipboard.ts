/**
 * Schematic clipboard + drag-keep-connections engine (slice 43,
 * .agents/requirements/kicad-schematic-clipboard.md): versioned JSON
 * clipboard payload (the cross-sheet/cross-project transport is the
 * system clipboard text form), paste special keep/re-annotate, cut,
 * and selection dragging that stretches attached wires with elbows so
 * orthogonal wiring stays orthogonal. Pure functions over the schematic
 * document; the panel and the `kicad.schematicClipboard.*` procedures
 * (auto-MCP) share this engine.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  newUuid,
  nextReference,
  type PlacedSymbol,
  placedPins,
  type Schematic,
  type SchematicLabel,
  symbolDefFor,
  type Wire,
} from './schematic';
import { deleteSelection, moveSelection, selectionCentre } from './schematic-editor';
import { BUILTIN_SYMBOLS, type SymbolDef } from './symbol-library';

export const CLIPBOARD_FORMAT = 'dockflow.kicad.schematic-clipboard';
export const CLIPBOARD_VERSION = 1;
export const MAX_CLIPBOARD_TEXT = 4 * 1024 * 1024;
export const MAX_ITEMS = 10000;

export interface ClipboardCounts {
  symbols: number;
  wires: number;
  labels: number;
  junctions: number;
  noConnects: number;
  total: number;
}

export interface SchematicClipboard {
  format: typeof CLIPBOARD_FORMAT;
  version: typeof CLIPBOARD_VERSION;
  /** Selection bounds centre in source sheet mm; paste `at` lands here. */
  origin: [number, number];
  symbols: PlacedSymbol[];
  wires: Wire[];
  labels: SchematicLabel[];
  junctions: Array<{ uuid: string; x: number; y: number }>;
  noConnects: Array<{ uuid: string; x: number; y: number }>;
  /** Embedded definitions for copied libIds, for cross-project paste. */
  symbolDefs: SymbolDef[];
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function clipboardCounts(payload: SchematicClipboard): ClipboardCounts {
  const counts = {
    symbols: payload.symbols.length,
    wires: payload.wires.length,
    labels: payload.labels.length,
    junctions: payload.junctions.length,
    noConnects: payload.noConnects.length,
  };
  return { ...counts, total: Object.values(counts).reduce((sum, count) => sum + count, 0) };
}

export function copyToClipboard(
  schematic: Schematic,
  uuids: string[],
): { payload: SchematicClipboard; counts: ClipboardCounts } {
  const ids = new Set(uuids);
  const symbols = schematic.symbols.filter((placed) => ids.has(placed.uuid));
  const libIds = new Set(symbols.map((placed) => placed.libId));
  const symbolDefs = [...libIds]
    .map((libId) => symbolDefFor(schematic, libId))
    .filter((def): def is SymbolDef => def !== undefined);
  const payload: SchematicClipboard = {
    format: CLIPBOARD_FORMAT,
    version: CLIPBOARD_VERSION,
    origin: selectionCentre(schematic, uuids),
    symbols: clone(symbols),
    wires: clone(schematic.wires.filter((wire) => ids.has(wire.uuid))),
    labels: clone(schematic.labels.filter((label) => ids.has(label.uuid))),
    junctions: clone(schematic.junctions.filter((junction) => ids.has(junction.uuid))),
    noConnects: clone(schematic.noConnects.filter((nc) => ids.has(nc.uuid))),
    symbolDefs: clone(symbolDefs),
  };
  return { payload, counts: clipboardCounts(payload) };
}

export function cutToClipboard(
  schematic: Schematic,
  uuids: string[],
): { payload: SchematicClipboard; counts: ClipboardCounts; schematic: Schematic } {
  const { payload, counts } = copyToClipboard(schematic, uuids);
  return { payload, counts, schematic: deleteSelection(schematic, uuids) };
}

export function clipboardToText(payload: SchematicClipboard): string {
  return JSON.stringify(payload);
}

// --- Junk-tolerant payload parsing ------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const cappedString = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max;

function parseSymbol(value: unknown): PlacedSymbol | null {
  if (!isRecord(value)) return null;
  if (
    !cappedString(value.uuid, 64) ||
    !cappedString(value.libId, 200) ||
    !cappedString(value.reference, 64) ||
    !cappedString(value.value, 200) ||
    !cappedString(value.footprint, 300) ||
    !finite(value.x) ||
    !finite(value.y) ||
    !finite(value.angle)
  )
    return null;
  const placed: PlacedSymbol = {
    uuid: value.uuid,
    libId: value.libId,
    reference: value.reference,
    value: value.value,
    footprint: value.footprint,
    x: value.x,
    y: value.y,
    angle: value.angle,
  };
  if (value.mirror === 'x' || value.mirror === 'y') placed.mirror = value.mirror;
  if (cappedString(value.datasheet, 2000)) placed.datasheet = value.datasheet;
  if (Array.isArray(value.fields))
    placed.fields = value.fields
      .slice(0, 128)
      .filter(
        (field): field is { name: string; value: string; visible: boolean } =>
          isRecord(field) &&
          cappedString(field.name, 80) &&
          cappedString(field.value, 2000) &&
          typeof field.visible === 'boolean',
      )
      .map((field) => ({ name: field.name, value: field.value, visible: field.visible }));
  if (finite(value.unit)) placed.unit = Math.max(1, Math.min(64, Math.round(value.unit)));
  if (value.bodyStyle === 1 || value.bodyStyle === 2) placed.bodyStyle = value.bodyStyle;
  if (typeof value.dnp === 'boolean') placed.dnp = value.dnp;
  if (typeof value.inBom === 'boolean') placed.inBom = value.inBom;
  if (typeof value.onBoard === 'boolean') placed.onBoard = value.onBoard;
  if (typeof value.excludeFromSim === 'boolean') placed.excludeFromSim = value.excludeFromSim;
  if (isRecord(value.pinSwaps)) {
    const pinSwaps: Record<string, string> = {};
    for (const [from, to] of Object.entries(value.pinSwaps).slice(0, 256))
      if (from.length <= 32 && cappedString(to, 32)) pinSwaps[from] = to;
    if (Object.keys(pinSwaps).length > 0) placed.pinSwaps = pinSwaps;
  }
  return placed;
}

function parseWire(value: unknown): Wire | null {
  if (!isRecord(value) || !cappedString(value.uuid, 64) || !Array.isArray(value.points))
    return null;
  const points: Array<[number, number]> = [];
  for (const point of value.points.slice(0, 1000)) {
    if (!Array.isArray(point) || !finite(point[0]) || !finite(point[1])) return null;
    points.push([point[0], point[1]]);
  }
  if (points.length < 2) return null;
  const wire: Wire = { uuid: value.uuid, points };
  if (value.kind === 'wire' || value.kind === 'bus') wire.kind = value.kind;
  if (cappedString(value.color, 32)) wire.color = value.color;
  if (finite(value.width) && value.width >= 0 && value.width <= 10) wire.width = value.width;
  return wire;
}

export const LABEL_KINDS = [
  'label',
  'global_label',
  'hierarchical_label',
  'netclass_flag',
] as const;
export const LABEL_SHAPES = ['input', 'output', 'bidirectional', 'tri_state', 'passive'] as const;

function parseLabel(value: unknown): SchematicLabel | null {
  if (
    !isRecord(value) ||
    !cappedString(value.uuid, 64) ||
    !cappedString(value.text, 200) ||
    !finite(value.x) ||
    !finite(value.y) ||
    !LABEL_KINDS.includes(value.kind as (typeof LABEL_KINDS)[number])
  )
    return null;
  const label: SchematicLabel = {
    uuid: value.uuid,
    text: value.text,
    x: value.x,
    y: value.y,
    kind: value.kind as SchematicLabel['kind'],
  };
  if (cappedString(value.netClass, 200)) label.netClass = value.netClass;
  if (isRecord(value.ruleParams)) {
    const ruleParams: NonNullable<SchematicLabel['ruleParams']> = {};
    for (const key of [
      'clearance',
      'trackWidth',
      'viaDiameter',
      'viaDrill',
      'diffPairWidth',
      'diffPairGap',
      'priority',
    ] as const)
      if (finite(value.ruleParams[key])) ruleParams[key] = value.ruleParams[key];
    if (Object.keys(ruleParams).length > 0) label.ruleParams = ruleParams;
  }
  if (LABEL_SHAPES.includes(value.shape as (typeof LABEL_SHAPES)[number]))
    label.shape = value.shape as SchematicLabel['shape'];
  if (finite(value.angle)) label.angle = value.angle;
  if (value.justify === 'left' || value.justify === 'right' || value.justify === 'center')
    label.justify = value.justify;
  if (finite(value.fontSize)) label.fontSize = value.fontSize;
  if (typeof value.bold === 'boolean') label.bold = value.bold;
  if (typeof value.italic === 'boolean') label.italic = value.italic;
  if (cappedString(value.color, 32)) label.color = value.color;
  return label;
}

function parsePointItem(value: unknown): { uuid: string; x: number; y: number } | null {
  if (!isRecord(value) || !cappedString(value.uuid, 64) || !finite(value.x) || !finite(value.y))
    return null;
  return { uuid: value.uuid, x: value.x, y: value.y };
}

function parseSymbolDef(value: unknown): SymbolDef | null {
  if (
    !isRecord(value) ||
    !cappedString(value.libId, 200) ||
    !cappedString(value.name, 200) ||
    !Array.isArray(value.pins) ||
    !Array.isArray(value.graphics) ||
    value.pins.length > 4096 ||
    value.graphics.length > 8192
  )
    return null;
  // Pins/graphics are plain JSON data from a Dockflow copy; keep them
  // verbatim once the envelope shape checks out.
  return clone(value) as unknown as SymbolDef;
}

const parseList = <T>(value: unknown, parse: (entry: unknown) => T | null): T[] =>
  Array.isArray(value)
    ? value
        .slice(0, MAX_ITEMS)
        .map(parse)
        .filter((entry): entry is T => entry !== null)
    : [];

/** Parse system-clipboard text; null for anything that is not a payload. */
export function parseClipboardText(text: string): SchematicClipboard | null {
  if (!text || text.length > MAX_CLIPBOARD_TEXT) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse schematic clipboard',
      error,
      'non-payload clipboard text reads as no schematic payload',
    );
    return null;
  }
  if (!isRecord(raw) || raw.format !== CLIPBOARD_FORMAT || raw.version !== CLIPBOARD_VERSION)
    return null;
  const origin: [number, number] =
    Array.isArray(raw.origin) && finite(raw.origin[0]) && finite(raw.origin[1])
      ? [raw.origin[0], raw.origin[1]]
      : [0, 0];
  const payload: SchematicClipboard = {
    format: CLIPBOARD_FORMAT,
    version: CLIPBOARD_VERSION,
    origin,
    symbols: parseList(raw.symbols, parseSymbol),
    wires: parseList(raw.wires, parseWire),
    labels: parseList(raw.labels, parseLabel),
    junctions: parseList(raw.junctions, parsePointItem),
    noConnects: parseList(raw.noConnects, parsePointItem),
    symbolDefs: parseList(raw.symbolDefs, parseSymbolDef),
  };
  return clipboardCounts(payload).total > 0 ? payload : null;
}

// --- Paste special ------------------------------------------------------------

export type PasteAnnotation = 'keep' | 'reannotate';

export interface PasteResult {
  schematic: Schematic;
  newUuids: string[];
  counts: ClipboardCounts;
  /** Source reference -> pasted reference, per distinct source package. */
  referenceMap: Record<string, string>;
  warnings: string[];
}

export function pasteClipboard(
  target: Schematic,
  payload: SchematicClipboard,
  options: {
    annotation?: PasteAnnotation;
    at?: [number, number];
    dx?: number;
    dy?: number;
  } = {},
): PasteResult {
  const annotation = options.annotation ?? 'reannotate';
  const dx = options.at ? options.at[0] - payload.origin[0] : (options.dx ?? 5.08);
  const dy = options.at ? options.at[1] - payload.origin[1] : (options.dy ?? 5.08);
  const warnings: string[] = [];
  const newUuids: string[] = [];

  const embeddedSymbols = [...target.embeddedSymbols];
  for (const def of payload.symbolDefs) {
    if (embeddedSymbols.some((entry) => entry.libId === def.libId)) continue;
    if (BUILTIN_SYMBOLS.some((entry) => entry.libId === def.libId)) continue;
    embeddedSymbols.push(clone(def));
  }
  let working: Schematic = { ...target, embeddedSymbols, symbols: [...target.symbols] };

  const referenceMap: Record<string, string> = {};
  const packages = new Map<string, { reference: string; units: Set<number> }>();
  const symbols: PlacedSymbol[] = [];
  for (const source of payload.symbols) {
    const uuid = newUuid();
    newUuids.push(uuid);
    let reference = source.reference;
    if (annotation === 'reannotate' && !source.reference.startsWith('#')) {
      const unit = source.unit ?? 1;
      const key = `${source.libId}|${source.reference}`;
      const group = packages.get(key);
      if (group && !group.units.has(unit)) {
        group.units.add(unit);
        reference = group.reference;
      } else {
        reference = nextReference(working, source.reference.replace(/\d+$/, '') || 'U');
        packages.set(key, { reference, units: new Set([unit]) });
      }
    } else if (
      annotation === 'keep' &&
      !source.reference.startsWith('#') &&
      target.symbols.some((placed) => placed.reference === source.reference) &&
      !warnings.some((warning) => warning.includes(` ${source.reference} `))
    ) {
      warnings.push(`Reference ${source.reference} already exists in target (kept)`);
    }
    if (!(source.reference in referenceMap)) referenceMap[source.reference] = reference;
    const placed: PlacedSymbol = {
      ...clone(source),
      uuid,
      reference,
      x: source.x + dx,
      y: source.y + dy,
      instanceRefs: undefined,
    };
    symbols.push(placed);
    working = { ...working, symbols: [...working.symbols, placed] };
    if (!symbolDefFor(working, placed.libId))
      warnings.push(`No symbol definition for ${placed.libId} (${reference})`);
  }

  const wires = payload.wires.map((wire) => {
    const uuid = newUuid();
    newUuids.push(uuid);
    return {
      ...clone(wire),
      uuid,
      points: wire.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
    };
  });
  const labels = payload.labels.map((label) => {
    const uuid = newUuid();
    newUuids.push(uuid);
    return { ...clone(label), uuid, x: label.x + dx, y: label.y + dy };
  });
  const junctions = payload.junctions.map((junction) => {
    const uuid = newUuid();
    newUuids.push(uuid);
    return { uuid, x: junction.x + dx, y: junction.y + dy };
  });
  const noConnects = payload.noConnects.map((nc) => {
    const uuid = newUuid();
    newUuids.push(uuid);
    return { uuid, x: nc.x + dx, y: nc.y + dy };
  });

  return {
    schematic: {
      ...target,
      embeddedSymbols,
      symbols: [...target.symbols, ...symbols],
      wires: [...target.wires, ...wires],
      labels: [...target.labels, ...labels],
      junctions: [...target.junctions, ...junctions],
      noConnects: [...target.noConnects, ...noConnects],
    },
    newUuids,
    counts: clipboardCounts(payload),
    referenceMap,
    warnings,
  };
}

// --- Drag keeping connections -------------------------------------------------

export interface DragResult {
  schematic: Schematic;
  stretchedWireUuids: string[];
  followed: { junctions: number; labels: number; noConnects: number };
}

const pointKey = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
const samePoint = (a: [number, number], b: [number, number]) =>
  Math.abs(a[0] - b[0]) < 0.001 && Math.abs(a[1] - b[1]) < 0.001;

/** Elbow keeping a stretched segment on its original horizontal/vertical run. */
function elbowForSegment(
  px: number,
  py: number,
  x: number,
  y: number,
  prev: [number, number],
  point: [number, number],
  anchored: boolean,
): [number, number] | null {
  if (Math.abs(py - y) < 0.001 && Math.abs(prev[1] - point[1]) >= 0.001)
    return anchored ? [prev[0], point[1]] : [point[0], prev[1]];
  if (Math.abs(px - x) < 0.001 && Math.abs(prev[0] - point[0]) >= 0.001)
    return anchored ? [point[0], prev[1]] : [prev[0], point[1]];
  return null;
}

/** Stretch one wire: anchored points follow the delta, elbows keep runs orthogonal. */
function stretchWirePoints(
  original: Array<[number, number]>,
  onAnchor: (x: number, y: number) => boolean,
  dx: number,
  dy: number,
): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  original.forEach(([x, y], index) => {
    const anchored = onAnchor(x, y);
    const point: [number, number] = anchored ? [x + dx, y + dy] : [x, y];
    if (index > 0) {
      const [px, py] = original[index - 1] as [number, number];
      const prev = points[points.length - 1] as [number, number];
      if (anchored !== onAnchor(px, py)) {
        const elbow = elbowForSegment(px, py, x, y, prev, point, anchored);
        if (elbow && !samePoint(elbow, prev) && !samePoint(elbow, point)) points.push(elbow);
      }
    }
    if (points.length === 0 || !samePoint(points[points.length - 1] as [number, number], point))
      points.push(point);
  });
  return points;
}

/**
 * Move a selection and stretch unselected wires touching moved anchors
 * (selected symbol pins, selected wire points, selected
 * label/junction/no-connect positions). An elbow is inserted wherever
 * a stretched segment would leave its original horizontal/vertical
 * run; unselected junctions/labels/no-connects on a moved anchor
 * follow it. Unselected symbols stay put — their wires stretch.
 */
export function dragSelection(
  schematic: Schematic,
  uuids: string[],
  dx: number,
  dy: number,
): DragResult {
  const empty: DragResult = {
    schematic,
    stretchedWireUuids: [],
    followed: { junctions: 0, labels: 0, noConnects: 0 },
  };
  if ((dx === 0 && dy === 0) || uuids.length === 0) return empty;
  const ids = new Set(uuids);
  const anchors = new Set<string>();
  for (const placed of schematic.symbols)
    if (ids.has(placed.uuid))
      for (const pin of placedPins(schematic, placed)) anchors.add(pointKey(pin.x, pin.y));
  for (const wire of schematic.wires)
    if (ids.has(wire.uuid)) for (const [x, y] of wire.points) anchors.add(pointKey(x, y));
  for (const item of [...schematic.labels, ...schematic.junctions, ...schematic.noConnects])
    if (ids.has(item.uuid)) anchors.add(pointKey(item.x, item.y));
  const anchorSegments: Array<[[number, number], [number, number]]> = [];
  for (const wire of schematic.wires)
    if (ids.has(wire.uuid))
      for (let index = 1; index < wire.points.length; index++)
        anchorSegments.push([
          wire.points[index - 1] as [number, number],
          wire.points[index] as [number, number],
        ]);
  const onAnchor = (x: number, y: number) =>
    anchors.has(pointKey(x, y)) ||
    anchorSegments.some(([[ax, ay], [bx, by]]) => {
      const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
      return (
        Math.abs(cross) <= 0.001 &&
        x >= Math.min(ax, bx) - 0.001 &&
        x <= Math.max(ax, bx) + 0.001 &&
        y >= Math.min(ay, by) - 0.001 &&
        y <= Math.max(ay, by) + 0.001
      );
    });

  const moved = moveSelection(schematic, uuids, dx, dy);
  const stretchedWireUuids: string[] = [];
  const wires = moved.wires.map((wire) => {
    if (ids.has(wire.uuid)) return wire;
    const original = schematic.wires.find((entry) => entry.uuid === wire.uuid) ?? wire;
    if (!original.points.some(([x, y]) => onAnchor(x, y))) return wire;
    stretchedWireUuids.push(wire.uuid);
    return { ...wire, points: stretchWirePoints(original.points, onAnchor, dx, dy) };
  });

  let followedJunctions = 0;
  let followedLabels = 0;
  let followedNoConnects = 0;
  const junctions = moved.junctions.map((junction) => {
    if (ids.has(junction.uuid) || !onAnchor(junction.x, junction.y)) return junction;
    followedJunctions += 1;
    return { ...junction, x: junction.x + dx, y: junction.y + dy };
  });
  const labels = moved.labels.map((label) => {
    if (ids.has(label.uuid) || !onAnchor(label.x, label.y)) return label;
    followedLabels += 1;
    return { ...label, x: label.x + dx, y: label.y + dy };
  });
  const noConnects = moved.noConnects.map((nc) => {
    if (ids.has(nc.uuid) || !onAnchor(nc.x, nc.y)) return nc;
    followedNoConnects += 1;
    return { ...nc, x: nc.x + dx, y: nc.y + dy };
  });

  return {
    schematic: { ...moved, wires, junctions, labels, noConnects },
    stretchedWireUuids,
    followed: {
      junctions: followedJunctions,
      labels: followedLabels,
      noConnects: followedNoConnects,
    },
  };
}
