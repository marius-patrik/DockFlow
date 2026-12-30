/**
 * Schematic design blocks + cleanup + grid alignment (slice 34).
 * A design block captures a selection (symbols, wires, labels,
 * junctions, no-connects, graphics) origin-normalised with the symbol
 * definitions it needs, so it can be placed repeatedly — each instance
 * re-annotated and carrying its own field overrides. Cleanup removes
 * dangling wires/labels and orphan markers with a full report; grid
 * alignment reports and snaps off-grid items. Pure functions over the
 * Schematic model; coordinates are KiCad millimetres.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  newUuid,
  nextReference,
  type PlacedSymbol,
  placedPins,
  type Schematic,
  type SchematicGraphic,
  type SchematicLabel,
  symbolDefFor,
  type Wire,
} from './schematic';
import type { SymbolDef } from './symbol-library';

export type DesignBlockScope = 'project' | 'account';

export interface DesignBlock {
  id: string;
  name: string;
  description: string;
  scope: DesignBlockScope;
  createdAt: string;
  bounds: { width: number; height: number };
  symbols: PlacedSymbol[];
  wires: Wire[];
  labels: SchematicLabel[];
  junctions: Array<{ uuid: string; x: number; y: number }>;
  noConnects: Array<{ uuid: string; x: number; y: number }>;
  graphics: SchematicGraphic[];
  embeddedSymbols: SymbolDef[];
  /** Template reference → field names a placement may override. */
  instanceFields: Record<string, string[]>;
  previewSvg: string;
}

const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function shiftGraphic(graphic: SchematicGraphic, dx: number, dy: number): SchematicGraphic {
  const copy = structuredClone(graphic) as unknown as Record<string, unknown>;
  if (typeof copy.x === 'number') copy.x += dx;
  if (typeof copy.y === 'number') copy.y += dy;
  if (Array.isArray(copy.points))
    copy.points = (copy.points as Array<[number, number]>).map(([x, y]) => [x + dx, y + dy]);
  for (const key of ['start', 'mid', 'end']) {
    const point = copy[key] as [number, number] | undefined;
    if (Array.isArray(point)) copy[key] = [point[0] + dx, point[1] + dy];
  }
  return copy as unknown as SchematicGraphic;
}

function blockPreview(block: Omit<DesignBlock, 'previewSvg'>): string {
  const width = Math.max(block.bounds.width, 10);
  const height = Math.max(block.bounds.height, 10);
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${width + 4} ${height + 4}">`,
    `<rect x="-2" y="-2" width="${width + 4}" height="${height + 4}" fill="white"/>`,
  ];
  for (const wire of block.wires)
    parts.push(
      `<polyline points="${wire.points.map(([x, y]) => `${x},${y}`).join(' ')}" fill="none" stroke="#008000" stroke-width="0.3"/>`,
    );
  for (const symbol of block.symbols)
    parts.push(
      `<rect x="${symbol.x - 3}" y="${symbol.y - 3}" width="6" height="6" fill="#ffffc2" stroke="#840000" stroke-width="0.3"/>` +
        `<text x="${symbol.x + 3.5}" y="${symbol.y}" font-size="2.4" fill="#840000">${esc(symbol.reference)}</text>` +
        `<text x="${symbol.x + 3.5}" y="${symbol.y + 3}" font-size="2.4" fill="#006464">${esc(symbol.value)}</text>`,
    );
  for (const label of block.labels)
    parts.push(
      `<text x="${label.x}" y="${label.y}" font-size="2.4" fill="#000000">${esc(label.text)}</text>`,
    );
  parts.push('</svg>');
  return parts.join('');
}

export function createDesignBlock(
  schematic: Schematic,
  uuids: string[],
  options: { name: string; description?: string; scope?: DesignBlockScope },
): DesignBlock {
  const ids = new Set(uuids);
  const all = ids.size === 0;
  const pick = <T extends { uuid: string }>(items: T[]) =>
    all ? items : items.filter((item) => ids.has(item.uuid));
  const symbols = pick(schematic.symbols);
  const wires = pick(schematic.wires);
  const labels = pick(schematic.labels);
  const junctions = pick(schematic.junctions);
  const noConnects = pick(schematic.noConnects);
  const graphics = pick(schematic.graphics);
  const points: Array<[number, number]> = [
    ...symbols.map((s) => [s.x, s.y] as [number, number]),
    ...wires.flatMap((w) => w.points),
    ...labels.map((l) => [l.x, l.y] as [number, number]),
    ...junctions.map((j) => [j.x, j.y] as [number, number]),
  ];
  const minX = points.length ? Math.min(...points.map(([x]) => x)) : 0;
  const minY = points.length ? Math.min(...points.map(([, y]) => y)) : 0;
  const maxX = points.length ? Math.max(...points.map(([x]) => x)) : 0;
  const maxY = points.length ? Math.max(...points.map(([, y]) => y)) : 0;
  const embeddedSymbols: SymbolDef[] = [];
  for (const symbol of symbols) {
    const def = symbolDefFor(schematic, symbol.libId);
    if (def && !embeddedSymbols.some((entry) => entry.libId === def.libId))
      embeddedSymbols.push(structuredClone(def));
  }
  const instanceFields: Record<string, string[]> = {};
  for (const symbol of symbols)
    instanceFields[symbol.reference] = [
      'Value',
      'Footprint',
      'Datasheet',
      ...(symbol.fields ?? []).map((field) => field.name),
    ];
  const block: Omit<DesignBlock, 'previewSvg'> = {
    id: newUuid(),
    name: options.name.trim() || 'Design block',
    description: options.description ?? '',
    scope: options.scope ?? 'project',
    createdAt: new Date().toISOString(),
    bounds: { width: maxX - minX, height: maxY - minY },
    symbols: symbols.map((s) => ({
      ...structuredClone(s),
      x: s.x - minX,
      y: s.y - minY,
    })),
    wires: wires.map((w) => ({
      ...structuredClone(w),
      points: w.points.map(([x, y]) => [x - minX, y - minY] as [number, number]),
    })),
    labels: labels.map((l) => ({ ...structuredClone(l), x: l.x - minX, y: l.y - minY })),
    junctions: junctions.map((j) => ({ ...j, x: j.x - minX, y: j.y - minY })),
    noConnects: noConnects.map((n) => ({ ...n, x: n.x - minX, y: n.y - minY })),
    graphics: graphics.map((g) => shiftGraphic(g, -minX, -minY)),
    embeddedSymbols,
    instanceFields,
  };
  return { ...block, previewSvg: blockPreview(block) };
}

export interface PlaceDesignBlockResult {
  schematic: Schematic;
  newUuids: string[];
  referenceMap: Record<string, string>;
}

export function placeDesignBlock(
  schematic: Schematic,
  block: DesignBlock,
  options: {
    x?: number;
    y?: number;
    keepAnnotation?: boolean;
    /** Template reference → field name → value for this instance. */
    instanceFields?: Record<string, Record<string, string>>;
  } = {},
): PlaceDesignBlockResult {
  const dx = options.x ?? 25.4;
  const dy = options.y ?? 25.4;
  const newUuids: string[] = [];
  const referenceMap: Record<string, string> = {};
  let working: Schematic = { ...schematic, symbols: [...schematic.symbols] };
  const symbols: PlacedSymbol[] = [];
  for (const template of block.symbols) {
    const uuid = newUuid();
    newUuids.push(uuid);
    const reference =
      options.keepAnnotation || template.reference.startsWith('#')
        ? template.reference
        : nextReference(working, template.reference.replace(/\d+$/, '') || 'U');
    referenceMap[template.reference] = reference;
    const copy: PlacedSymbol = {
      ...structuredClone(template),
      uuid,
      reference,
      x: template.x + dx,
      y: template.y + dy,
    };
    const overrides = options.instanceFields?.[template.reference] ?? {};
    for (const [field, value] of Object.entries(overrides)) {
      if (field === 'Value') copy.value = value;
      else if (field === 'Footprint') copy.footprint = value;
      else if (field === 'Datasheet') copy.datasheet = value;
      else {
        copy.fields = [...(copy.fields ?? [])];
        const existing = copy.fields.find((entry) => entry.name === field);
        if (existing) existing.value = value;
        else copy.fields.push({ name: field, value, visible: false });
      }
    }
    symbols.push(copy);
    working = { ...working, symbols: [...working.symbols, copy] };
  }
  const remap = <T extends { uuid: string }>(items: T[], shift: (item: T) => T): T[] =>
    items.map((item) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return { ...shift(structuredClone(item)), uuid };
    });
  const wires = remap(block.wires, (wire) => ({
    ...wire,
    points: wire.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
  }));
  const labels = remap(block.labels, (label) => ({ ...label, x: label.x + dx, y: label.y + dy }));
  const junctions = remap(block.junctions, (j) => ({ ...j, x: j.x + dx, y: j.y + dy }));
  const noConnects = remap(block.noConnects, (n) => ({ ...n, x: n.x + dx, y: n.y + dy }));
  const graphics = remap(block.graphics, (g) => shiftGraphic(g, dx, dy));
  const embeddedSymbols = [...schematic.embeddedSymbols];
  for (const def of block.embeddedSymbols)
    if (!embeddedSymbols.some((entry) => entry.libId === def.libId))
      embeddedSymbols.push(structuredClone(def));
  return {
    schematic: {
      ...schematic,
      symbols: [...schematic.symbols, ...symbols],
      wires: [...schematic.wires, ...wires],
      labels: [...schematic.labels, ...labels],
      junctions: [...schematic.junctions, ...junctions],
      noConnects: [...schematic.noConnects, ...noConnects],
      graphics: [...schematic.graphics, ...graphics],
      embeddedSymbols,
    },
    newUuids,
    referenceMap,
  };
}

export function upsertDesignBlock(library: DesignBlock[], block: DesignBlock): DesignBlock[] {
  const rest = library.filter(
    (entry) => !(entry.scope === block.scope && fold(entry.name) === fold(block.name)),
  );
  return [...rest, block].sort((a, b) => a.name.localeCompare(b.name));
}

export function removeDesignBlock(library: DesignBlock[], id: string): DesignBlock[] {
  return library.filter((entry) => entry.id !== id);
}

export function searchDesignBlocks(library: DesignBlock[], query: string): DesignBlock[] {
  const needle = fold(query.trim());
  if (!needle) return library;
  return library.filter((entry) =>
    fold(
      `${entry.name} ${entry.description} ${entry.symbols.map((s) => s.reference).join(' ')}`,
    ).includes(needle),
  );
}

export function serializeDesignBlockLibrary(library: DesignBlock[]): string {
  return JSON.stringify({ format: 'dockflow-design-blocks', version: 1, blocks: library }, null, 2);
}

export function parseDesignBlockLibrary(text: string): DesignBlock[] {
  try {
    const parsed = JSON.parse(text) as { blocks?: unknown };
    const blocks = Array.isArray(parsed?.blocks)
      ? parsed.blocks
      : Array.isArray(parsed)
        ? parsed
        : [];
    return blocks.filter(
      (block): block is DesignBlock =>
        Boolean(block) &&
        typeof (block as DesignBlock).name === 'string' &&
        Array.isArray((block as DesignBlock).symbols) &&
        Array.isArray((block as DesignBlock).wires),
    );
  } catch (error) {
    ignoreCaughtError(
      'parse design block library',
      error,
      'a non-JSON library reads as no design blocks',
    );
    return [];
  }
}

/* ---------------- Cleanup + grid alignment ---------------- */

export interface CleanupReport {
  removedWires: string[];
  removedLabels: string[];
  removedJunctions: number;
  removedNoConnects: number;
  removedEmbeddedSymbols: string[];
}

const keyOf = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

function onSegment(px: number, py: number, [ax, ay]: [number, number], [bx, by]: [number, number]) {
  const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  if (Math.abs(cross) > 0.001) return false;
  return (
    px >= Math.min(ax, bx) - 0.001 &&
    px <= Math.max(ax, bx) + 0.001 &&
    py >= Math.min(ay, by) - 0.001 &&
    py <= Math.max(ay, by) + 0.001
  );
}

export function cleanupSchematic(
  schematic: Schematic,
  options: { dryRun?: boolean } = {},
): { schematic: Schematic; report: CleanupReport } {
  const pinPoints = new Set<string>();
  for (const placed of schematic.symbols)
    for (const pin of placedPins(schematic, placed)) pinPoints.add(keyOf(pin.x, pin.y));
  const labelPoints = new Set(schematic.labels.map((label) => keyOf(label.x, label.y)));
  const junctionPoints = new Set(schematic.junctions.map((j) => keyOf(j.x, j.y)));
  const endpointConnected = (wire: Wire, [x, y]: [number, number]) => {
    const key = keyOf(x, y);
    if (pinPoints.has(key) || labelPoints.has(key) || junctionPoints.has(key)) return true;
    return schematic.wires.some(
      (other) =>
        other.uuid !== wire.uuid &&
        other.points.some(
          (point, index) =>
            keyOf(point[0], point[1]) === key ||
            (index > 0 && onSegment(x, y, other.points[index - 1] as [number, number], point)),
        ),
    );
  };
  const removedWires = schematic.wires
    .filter(
      (wire) =>
        wire.kind !== 'bus' &&
        wire.points.length >= 2 &&
        !endpointConnected(wire, wire.points[0] as [number, number]) &&
        !endpointConnected(wire, wire.points[wire.points.length - 1] as [number, number]),
    )
    .map((wire) => wire.uuid);
  const keptWires = schematic.wires.filter((wire) => !removedWires.includes(wire.uuid));
  const labelNameCounts = new Map<string, number>();
  for (const label of schematic.labels)
    labelNameCounts.set(label.text, (labelNameCounts.get(label.text) ?? 0) + 1);
  const removedLabels = schematic.labels
    .filter((label) => {
      if (label.kind !== 'label') return false;
      if ((labelNameCounts.get(label.text) ?? 0) > 1) return false;
      if (pinPoints.has(keyOf(label.x, label.y))) return false;
      return !keptWires.some((wire) =>
        wire.points.some(
          (point, index) =>
            index > 0 &&
            onSegment(label.x, label.y, wire.points[index - 1] as [number, number], point),
        ),
      );
    })
    .map((label) => label.uuid);
  const wirePointKeys = new Set(keptWires.flatMap((w) => w.points.map(([x, y]) => keyOf(x, y))));
  const keptJunctions = schematic.junctions.filter((j) => wirePointKeys.has(keyOf(j.x, j.y)));
  const keptNoConnects = schematic.noConnects.filter((n) => pinPoints.has(keyOf(n.x, n.y)));
  const usedLibIds = new Set(schematic.symbols.map((symbol) => symbol.libId));
  const removedEmbeddedSymbols = schematic.embeddedSymbols
    .filter((def) => !usedLibIds.has(def.libId))
    .map((def) => def.libId);
  const report: CleanupReport = {
    removedWires,
    removedLabels,
    removedJunctions: schematic.junctions.length - keptJunctions.length,
    removedNoConnects: schematic.noConnects.length - keptNoConnects.length,
    removedEmbeddedSymbols,
  };
  if (options.dryRun) return { schematic, report };
  return {
    schematic: {
      ...schematic,
      wires: keptWires,
      labels: schematic.labels.filter((label) => !removedLabels.includes(label.uuid)),
      junctions: keptJunctions,
      noConnects: keptNoConnects,
      embeddedSymbols: schematic.embeddedSymbols.filter((def) => usedLibIds.has(def.libId)),
    },
    report,
  };
}

export interface OffGridItem {
  kind: 'symbol' | 'wire' | 'label' | 'junction' | 'noConnect';
  uuid: string;
  label: string;
  x: number;
  y: number;
  snappedX: number;
  snappedY: number;
}

const snap = (value: number, gridMm: number) => Math.round(value / gridMm) * gridMm;
const offGrid = (value: number, gridMm: number) => Math.abs(value - snap(value, gridMm)) > 0.001;

export function gridAlignmentReport(schematic: Schematic, gridMm = 1.27): OffGridItem[] {
  const grid = gridMm > 0 ? gridMm : 1.27;
  const items: OffGridItem[] = [];
  const add = (kind: OffGridItem['kind'], uuid: string, label: string, x: number, y: number) => {
    if (offGrid(x, grid) || offGrid(y, grid))
      items.push({ kind, uuid, label, x, y, snappedX: snap(x, grid), snappedY: snap(y, grid) });
  };
  for (const symbol of schematic.symbols)
    add('symbol', symbol.uuid, symbol.reference, symbol.x, symbol.y);
  for (const wire of schematic.wires) {
    const point = wire.points.find(([x, y]) => offGrid(x, grid) || offGrid(y, grid));
    if (point) add('wire', wire.uuid, 'Wire', point[0], point[1]);
  }
  for (const label of schematic.labels) add('label', label.uuid, label.text, label.x, label.y);
  for (const junction of schematic.junctions)
    add('junction', junction.uuid, 'Junction', junction.x, junction.y);
  for (const nc of schematic.noConnects) add('noConnect', nc.uuid, 'No-connect', nc.x, nc.y);
  return items;
}

export function alignSchematicToGrid(
  schematic: Schematic,
  gridMm = 1.27,
): { schematic: Schematic; moved: OffGridItem[] } {
  const grid = gridMm > 0 ? gridMm : 1.27;
  const moved = gridAlignmentReport(schematic, grid);
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((s) => ({ ...s, x: snap(s.x, grid), y: snap(s.y, grid) })),
      wires: schematic.wires.map((w) => ({
        ...w,
        points: w.points.map(([x, y]) => [snap(x, grid), snap(y, grid)] as [number, number]),
      })),
      labels: schematic.labels.map((l) => ({ ...l, x: snap(l.x, grid), y: snap(l.y, grid) })),
      junctions: schematic.junctions.map((j) => ({ ...j, x: snap(j.x, grid), y: snap(j.y, grid) })),
      noConnects: schematic.noConnects.map((n) => ({
        ...n,
        x: snap(n.x, grid),
        y: snap(n.y, grid),
      })),
    },
    moved,
  };
}
