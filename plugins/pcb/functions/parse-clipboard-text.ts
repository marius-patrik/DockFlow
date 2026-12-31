import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { clipboardCounts } from './clipboard-counts';
import type { PlacedSymbol, SchematicLabel, Wire } from './schematic';
import {
  CLIPBOARD_FORMAT,
  CLIPBOARD_VERSION,
  LABEL_KINDS,
  LABEL_SHAPES,
  MAX_CLIPBOARD_TEXT,
  MAX_ITEMS,
  type SchematicClipboard,
} from './schematic-clipboard';
import { cappedString } from './schematic-clipboard-capped-string';
import { clone } from './schematic-clipboard-clone';
import { finite } from './schematic-clipboard-finite';
import { isRecord } from './schematic-clipboard-is-record';
import type { SymbolDef } from './symbol-library';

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
