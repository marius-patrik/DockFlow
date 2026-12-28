/** Part 2 of 2 — split from ../schematic-editor.ts; entry re-exports all parts. */
import { placedPins, type Schematic } from '../schematic';
import type { Bounds, InspectorEditResult } from './part-01';
import { boundsOf, schematicBounds, schematicItems } from './part-01';

export function applyInspectorEdit(
  schematic: Schematic,
  uuid: string,
  key: string,
  rawValue: string,
): InspectorEditResult {
  const fail = (message: string): InspectorEditResult => ({
    schematic,
    applied: false,
    message,
  });
  const label = schematic.labels.find((entry) => entry.uuid === uuid);
  if (label) {
    if (key === 'text' && !rawValue.trim()) return fail('Label text must not be empty');
    const labels = schematic.labels.map((entry) => {
      if (entry.uuid !== uuid) return entry;
      if (key === 'text') return { ...entry, text: rawValue.trim() };
      if (key === 'x' || key === 'y') {
        const value = Number(rawValue);
        return Number.isFinite(value) ? { ...entry, [key]: value } : entry;
      }
      return entry;
    });
    return { schematic: { ...schematic, labels }, applied: true, message: 'Label updated' };
  }
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return fail('Item not found');
  if (key === 'reference') {
    const reference = rawValue.trim();
    if (!reference) return fail('Reference must not be empty');
    const duplicate = schematic.symbols.some(
      (symbol) => symbol.uuid !== uuid && symbol.reference === reference,
    );
    if (duplicate) return fail(`Reference ${reference} is already used`);
  }
  if (['x', 'y', 'angle', 'unit'].includes(key) && !Number.isFinite(Number(rawValue)))
    return fail(`${key} must be a number`);
  const symbols = schematic.symbols.map((symbol) => {
    if (symbol.uuid !== uuid) return symbol;
    const next = { ...symbol };
    if (key === 'reference') next.reference = rawValue.trim();
    else if (key === 'value') next.value = rawValue;
    else if (key === 'footprint') next.footprint = rawValue.trim();
    else if (key === 'datasheet') next.datasheet = rawValue.trim() || undefined;
    else if (key === 'libId') next.libId = rawValue.trim();
    else if (key === 'x') next.x = Number(rawValue);
    else if (key === 'y') next.y = Number(rawValue);
    else if (key === 'angle') next.angle = ((Number(rawValue) % 360) + 360) % 360;
    else if (key === 'unit') next.unit = Math.max(1, Math.min(64, Math.round(Number(rawValue))));
    else if (key === 'mirror')
      next.mirror = rawValue === 'x' || rawValue === 'y' ? rawValue : undefined;
    else if (key === 'dnp') next.dnp = rawValue === 'true' || undefined;
    else if (key === 'inBom') next.inBom = rawValue === 'true' ? undefined : false;
    else if (key === 'onBoard') next.onBoard = rawValue === 'true' ? undefined : false;
    else if (key === 'excludeFromSim') next.excludeFromSim = rawValue === 'true' || undefined;
    else if (key.startsWith('field:') && next.fields)
      next.fields = next.fields.map((field) =>
        field.name === key.slice(6) ? { ...field, value: rawValue } : field,
      );
    return next;
  });
  return { schematic: { ...schematic, symbols }, applied: true, message: 'Symbol updated' };
}

// --- Net highlight ----------------------------------------------------------

export interface NetHighlight {
  netName: string | null;
  symbolUuids: string[];
  wireUuids: string[];
  labelUuids: string[];
  junctionUuids: string[];
}

export const pointKey = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

export function onSegment(
  px: number,
  py: number,
  [ax, ay]: [number, number],
  [bx, by]: [number, number],
): boolean {
  const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  if (Math.abs(cross) > 0.001) return false;
  return (
    px >= Math.min(ax, bx) - 0.001 &&
    px <= Math.max(ax, bx) + 0.001 &&
    py >= Math.min(ay, by) - 0.001 &&
    py <= Math.max(ay, by) + 0.001
  );
}

/**
 * Items on the net at a point (or named net): flood over wire geometry
 * from the seed point, collecting touching wires/labels/junctions and
 * symbols with a pin on the net. Named nets seed from their labels.
 */
export function netHighlight(
  schematic: Schematic,
  seed: { x: number; y: number } | { netName: string },
): NetHighlight {
  const empty: NetHighlight = {
    netName: null,
    symbolUuids: [],
    wireUuids: [],
    labelUuids: [],
    junctionUuids: [],
  };
  const seeds: Array<[number, number]> = [];
  if ('netName' in seed) {
    for (const label of schematic.labels)
      if (label.text === seed.netName) seeds.push([label.x, label.y]);
    for (const placed of schematic.symbols)
      if (placed.libId.startsWith('power:') && placed.value === seed.netName)
        for (const pin of placedPins(schematic, placed)) seeds.push([pin.x, pin.y]);
    if (seeds.length === 0) return empty;
  } else seeds.push([seed.x, seed.y]);

  const wireUuids = new Set<string>();
  const reached = new Set<string>(seeds.map(([x, y]) => pointKey(x, y)));
  let changed = true;
  while (changed) {
    changed = false;
    for (const wire of schematic.wires) {
      if (wireUuids.has(wire.uuid)) continue;
      const touches = wire.points.some(
        (point, index) =>
          reached.has(pointKey(point[0], point[1])) ||
          [...reached].some((key) => {
            const [rx, ry] = key.split(',').map((part) => Number(part) / 1000) as [number, number];
            return (
              index > 0 && onSegment(rx, ry, wire.points[index - 1] as [number, number], point)
            );
          }),
      );
      if (touches) {
        wireUuids.add(wire.uuid);
        for (const point of wire.points) reached.add(pointKey(point[0], point[1]));
        changed = true;
      }
    }
  }
  const onNet = (x: number, y: number) =>
    reached.has(pointKey(x, y)) ||
    schematic.wires.some(
      (wire) =>
        wireUuids.has(wire.uuid) &&
        wire.points.some(
          (point, index) =>
            index > 0 && onSegment(x, y, wire.points[index - 1] as [number, number], point),
        ),
    );
  const labelUuids = schematic.labels
    .filter((label) => onNet(label.x, label.y))
    .map((label) => label.uuid);
  const junctionUuids = schematic.junctions
    .filter((junction) => onNet(junction.x, junction.y))
    .map((junction) => junction.uuid);
  const symbolUuids = schematic.symbols
    .filter((placed) => placedPins(schematic, placed).some((pin) => onNet(pin.x, pin.y)))
    .map((placed) => placed.uuid);
  const netName =
    schematic.labels.find((label) => labelUuids.includes(label.uuid))?.text ??
    ('netName' in seed ? seed.netName : null);
  if (wireUuids.size === 0 && labelUuids.length === 0 && symbolUuids.length === 0) return empty;
  return {
    netName,
    symbolUuids,
    wireUuids: [...wireUuids],
    labelUuids,
    junctionUuids,
  };
}

// --- View + grid ------------------------------------------------------------

export interface SchematicView {
  x: number;
  y: number;
  scale: number;
}

export const MIN_SCALE = 0.5;
export const MAX_SCALE = 40;
export const clampScale = (scale: number) =>
  Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number.isFinite(scale) ? scale : 4));

export function fitView(
  bounds: Bounds | null,
  viewport: { width: number; height: number },
  padding = 40,
): SchematicView {
  if (!bounds || viewport.width <= 0 || viewport.height <= 0)
    return { x: padding, y: padding, scale: 4 };
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const scale = clampScale(
    Math.min((viewport.width - padding * 2) / width, (viewport.height - padding * 2) / height),
  );
  return {
    scale,
    x: (viewport.width - width * scale) / 2 - bounds.minX * scale,
    y: (viewport.height - height * scale) / 2 - bounds.minY * scale,
  };
}

export function zoomPreset(
  preset: 'fitSheet' | 'fitSelection' | 'actualSize' | 'in' | 'out',
  schematic: Schematic,
  selectionUuids: string[],
  viewport: { width: number; height: number },
  current: SchematicView,
): SchematicView {
  if (preset === 'in') return { ...current, scale: clampScale(current.scale * 1.25) };
  if (preset === 'out') return { ...current, scale: clampScale(current.scale * 0.8) };
  if (preset === 'actualSize') {
    // 100%: 1 mm = 96/25.4 px.
    const scale = 96 / 25.4;
    const centreX = (viewport.width / 2 - current.x) / current.scale;
    const centreY = (viewport.height / 2 - current.y) / current.scale;
    return {
      scale,
      x: viewport.width / 2 - centreX * scale,
      y: viewport.height / 2 - centreY * scale,
    };
  }
  if (preset === 'fitSelection' && selectionUuids.length > 0) {
    const items = schematicItems(schematic).filter((entry) => selectionUuids.includes(entry.uuid));
    if (items.length > 0)
      return fitView(
        boundsOf(
          items.flatMap((entry) => [
            [entry.bounds.minX, entry.bounds.minY] as [number, number],
            [entry.bounds.maxX, entry.bounds.maxY] as [number, number],
          ]),
        ),
        viewport,
      );
  }
  return fitView(schematicBounds(schematic), viewport);
}

export function gridSnapPoint(
  x: number,
  y: number,
  gridMm: number,
  snapEnabled: boolean,
  override = false,
): [number, number] {
  if (!snapEnabled || override || !(gridMm > 0)) return [x, y];
  return [Math.round(x / gridMm) * gridMm, Math.round(y / gridMm) * gridMm];
}

// --- Named history ----------------------------------------------------------

export interface HistoryStep {
  label: string;
  schematic: Schematic;
}

export interface SchematicHistory {
  steps: HistoryStep[];
  index: number;
}

export const HISTORY_CAP = 100;

export function emptyHistory(schematic: Schematic, label = 'Open schematic'): SchematicHistory {
  return { steps: [{ label, schematic }], index: 0 };
}

export function pushHistory(
  history: SchematicHistory,
  label: string,
  schematic: Schematic,
): SchematicHistory {
  const steps = [...history.steps.slice(0, history.index + 1), { label, schematic }];
  const trimmed = steps.length > HISTORY_CAP ? steps.slice(steps.length - HISTORY_CAP) : steps;
  return { steps: trimmed, index: trimmed.length - 1 };
}

export function undoHistory(history: SchematicHistory): SchematicHistory {
  return history.index > 0 ? { ...history, index: history.index - 1 } : history;
}

export function redoHistory(history: SchematicHistory): SchematicHistory {
  return history.index < history.steps.length - 1
    ? { ...history, index: history.index + 1 }
    : history;
}

export function historyState(history: SchematicHistory): {
  label: string;
  canUndo: boolean;
  canRedo: boolean;
  labels: string[];
  index: number;
} {
  return {
    label: history.steps[history.index]?.label ?? '',
    canUndo: history.index > 0,
    canRedo: history.index < history.steps.length - 1,
    labels: history.steps.map((step) => step.label),
    index: history.index,
  };
}
