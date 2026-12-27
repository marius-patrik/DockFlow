/**
 * Schematic editor depth engine (slice 26, docs/plans/kicad-schematic-editor.md):
 * item bounds, box selection with kind filter, find/replace, block
 * operations, align/distribute, inspector model, net highlight, view
 * fitting and named undo history. Pure functions over the schematic
 * document; the panel and the `kicad.schematicEditor.*` procedures
 * (auto-MCP) share this engine.
 */
import {
  compileNets,
  newUuid,
  nextReference,
  placedPins,
  type PlacedSymbol,
  type Schematic,
} from './schematic';

export type SchematicItemKind = 'symbol' | 'wire' | 'label' | 'junction' | 'noConnect';
export const SCHEMATIC_ITEM_KINDS: SchematicItemKind[] = [
  'symbol',
  'wire',
  'label',
  'junction',
  'noConnect',
];

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface SchematicItem {
  uuid: string;
  kind: SchematicItemKind;
  label: string;
  bounds: Bounds;
  centre: [number, number];
}

const boundsOf = (points: Array<[number, number]>, pad = 0): Bounds => ({
  minX: Math.min(...points.map(([x]) => x)) - pad,
  minY: Math.min(...points.map(([, y]) => y)) - pad,
  maxX: Math.max(...points.map(([x]) => x)) + pad,
  maxY: Math.max(...points.map(([, y]) => y)) + pad,
});

export function symbolBounds(schematic: Schematic, placed: PlacedSymbol): Bounds {
  const pins = placedPins(schematic, placed).map(
    (pin) => [pin.x, pin.y] as [number, number],
  );
  return boundsOf([[placed.x, placed.y], ...pins], 2.54);
}

export function schematicItems(schematic: Schematic): SchematicItem[] {
  const item = (
    uuid: string,
    kind: SchematicItemKind,
    label: string,
    bounds: Bounds,
  ): SchematicItem => ({
    uuid,
    kind,
    label,
    bounds,
    centre: [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2],
  });
  return [
    ...schematic.symbols.map((placed) =>
      item(
        placed.uuid,
        'symbol',
        `${placed.reference} ${placed.value}`.trim(),
        symbolBounds(schematic, placed),
      ),
    ),
    ...schematic.wires.map((wire) =>
      item(wire.uuid, 'wire', `Wire (${wire.points.length} pts)`, boundsOf(wire.points, 0.5)),
    ),
    ...schematic.labels.map((label) =>
      item(
        label.uuid,
        'label',
        label.text,
        boundsOf(
          [
            [label.x, label.y],
            [label.x + Math.max(2.54, label.text.length * 1.27), label.y - 1.27],
          ],
          0.5,
        ),
      ),
    ),
    ...schematic.junctions.map((junction) =>
      item(junction.uuid, 'junction', 'Junction', boundsOf([[junction.x, junction.y]], 0.75)),
    ),
    ...schematic.noConnects.map((nc) =>
      item(nc.uuid, 'noConnect', 'No-connect', boundsOf([[nc.x, nc.y]], 0.75)),
    ),
  ];
}

export function schematicBounds(schematic: Schematic): Bounds | null {
  const items = schematicItems(schematic);
  if (items.length === 0) return null;
  return boundsOf(items.flatMap((entry) => [
    [entry.bounds.minX, entry.bounds.minY] as [number, number],
    [entry.bounds.maxX, entry.bounds.maxY] as [number, number],
  ]));
}

/** Junk-tolerant selection filter; empty result means "all kinds". */
export function normalizeSelectionFilter(input: unknown): SchematicItemKind[] {
  if (!Array.isArray(input)) return [];
  const kinds = input.filter((entry): entry is SchematicItemKind =>
    SCHEMATIC_ITEM_KINDS.includes(entry as SchematicItemKind),
  );
  return [...new Set(kinds)];
}

export function boxSelect(
  schematic: Schematic,
  rect: Bounds,
  mode: 'contain' | 'intersect' = 'contain',
  filter: SchematicItemKind[] = [],
): string[] {
  const box: Bounds = {
    minX: Math.min(rect.minX, rect.maxX),
    minY: Math.min(rect.minY, rect.maxY),
    maxX: Math.max(rect.minX, rect.maxX),
    maxY: Math.max(rect.minY, rect.maxY),
  };
  return schematicItems(schematic)
    .filter((entry) => filter.length === 0 || filter.includes(entry.kind))
    .filter((entry) =>
      mode === 'contain'
        ? entry.bounds.minX >= box.minX &&
          entry.bounds.maxX <= box.maxX &&
          entry.bounds.minY >= box.minY &&
          entry.bounds.maxY <= box.maxY
        : entry.bounds.minX <= box.maxX &&
          entry.bounds.maxX >= box.minX &&
          entry.bounds.minY <= box.maxY &&
          entry.bounds.maxY >= box.minY,
    )
    .map((entry) => entry.uuid);
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export interface FindHit {
  uuid: string;
  kind: SchematicItemKind | 'net';
  label: string;
  matchedField: string;
  matchedValue: string;
  x: number;
  y: number;
  score: number;
}

export function findInSchematic(schematic: Schematic, query: string): FindHit[] {
  const needle = fold(query.trim());
  if (!needle) return [];
  const hits: FindHit[] = [];
  const consider = (
    uuid: string,
    kind: FindHit['kind'],
    label: string,
    field: string,
    value: string,
    x: number,
    y: number,
  ) => {
    const folded = fold(value);
    const index = folded.indexOf(needle);
    if (index < 0) return;
    const score = folded === needle ? 0 : index === 0 ? 1 : 2;
    hits.push({ uuid, kind, label, matchedField: field, matchedValue: value, x, y, score });
  };
  for (const placed of schematic.symbols) {
    const label = `${placed.reference} ${placed.value}`.trim();
    consider(placed.uuid, 'symbol', label, 'Reference', placed.reference, placed.x, placed.y);
    consider(placed.uuid, 'symbol', label, 'Value', placed.value, placed.x, placed.y);
    consider(placed.uuid, 'symbol', label, 'Footprint', placed.footprint, placed.x, placed.y);
    if (placed.datasheet)
      consider(placed.uuid, 'symbol', label, 'Datasheet', placed.datasheet, placed.x, placed.y);
    for (const field of placed.fields ?? [])
      consider(placed.uuid, 'symbol', label, field.name, field.value, placed.x, placed.y);
  }
  for (const label of schematic.labels)
    consider(label.uuid, 'label', label.text, 'Label', label.text, label.x, label.y);
  for (const net of compileNets(schematic)) {
    const anchor = schematic.labels.find((label) => net.labels.includes(label.text));
    consider(
      anchor?.uuid ?? net.name,
      'net',
      net.name,
      'Net',
      net.name,
      anchor?.x ?? 0,
      anchor?.y ?? 0,
    );
  }
  const best = new Map<string, FindHit>();
  for (const hit of hits) {
    const key = `${hit.kind}:${hit.uuid}`;
    const existing = best.get(key);
    if (!existing || hit.score < existing.score) best.set(key, hit);
  }
  return [...best.values()].sort(
    (a, b) => a.score - b.score || a.label.localeCompare(b.label),
  );
}

export interface ReplaceResult {
  schematic: Schematic;
  count: number;
  changedUuids: string[];
}

export function replaceFieldValues(
  schematic: Schematic,
  options: { field: string; find: string; replace: string; regex?: boolean },
): ReplaceResult {
  if (!options.find) return { schematic, count: 0, changedUuids: [] };
  let pattern: RegExp;
  try {
    pattern = options.regex
      ? new RegExp(options.find, 'g')
      : new RegExp(options.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
  } catch (error) {
    throw new Error(
      `Invalid regular expression: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  let count = 0;
  const changedUuids: string[] = [];
  const rewrite = (value: string): string => {
    const next = value.replace(pattern, options.replace);
    if (next !== value) count += 1;
    return next;
  };
  const symbols = schematic.symbols.map((placed) => {
    const before = count;
    const next = { ...placed };
    if (options.field === 'Value') next.value = rewrite(placed.value);
    else if (options.field === 'Footprint') next.footprint = rewrite(placed.footprint);
    else if (options.field === 'Datasheet' && placed.datasheet)
      next.datasheet = rewrite(placed.datasheet);
    else if (placed.fields)
      next.fields = placed.fields.map((field) =>
        field.name === options.field ? { ...field, value: rewrite(field.value) } : field,
      );
    if (count > before) changedUuids.push(placed.uuid);
    return next;
  });
  return { schematic: { ...schematic, symbols }, count, changedUuids };
}

// --- Block operations -------------------------------------------------------

const selected = (uuids: string[]) => new Set(uuids);

export function selectionCentre(schematic: Schematic, uuids: string[]): [number, number] {
  const items = schematicItems(schematic).filter((entry) => uuids.includes(entry.uuid));
  if (items.length === 0) return [0, 0];
  const bounds = boundsOf(
    items.flatMap((entry) => [
      [entry.bounds.minX, entry.bounds.minY] as [number, number],
      [entry.bounds.maxX, entry.bounds.maxY] as [number, number],
    ]),
  );
  return [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2];
}

type PointTransform = (x: number, y: number) => [number, number];

function transformSelection(
  schematic: Schematic,
  uuids: string[],
  transform: PointTransform,
  symbolAngleDelta = 0,
  mirrorAxis?: 'x' | 'y',
): Schematic {
  const ids = selected(uuids);
  return {
    ...schematic,
    symbols: schematic.symbols.map((placed) => {
      if (!ids.has(placed.uuid)) return placed;
      const [x, y] = transform(placed.x, placed.y);
      const mirror =
        mirrorAxis === undefined
          ? placed.mirror
          : placed.mirror === mirrorAxis
            ? undefined
            : placed.mirror === undefined
              ? mirrorAxis
              : placed.mirror;
      return {
        ...placed,
        x,
        y,
        angle: ((placed.angle + symbolAngleDelta) % 360 + 360) % 360,
        ...(mirror ? { mirror } : { mirror: undefined }),
      };
    }),
    wires: schematic.wires.map((wire) =>
      ids.has(wire.uuid)
        ? { ...wire, points: wire.points.map(([x, y]) => transform(x, y)) }
        : wire,
    ),
    labels: schematic.labels.map((label) => {
      if (!ids.has(label.uuid)) return label;
      const [x, y] = transform(label.x, label.y);
      return { ...label, x, y };
    }),
    junctions: schematic.junctions.map((junction) => {
      if (!ids.has(junction.uuid)) return junction;
      const [x, y] = transform(junction.x, junction.y);
      return { ...junction, x, y };
    }),
    noConnects: schematic.noConnects.map((nc) => {
      if (!ids.has(nc.uuid)) return nc;
      const [x, y] = transform(nc.x, nc.y);
      return { ...nc, x, y };
    }),
  };
}

export function moveSelection(
  schematic: Schematic,
  uuids: string[],
  dx: number,
  dy: number,
): Schematic {
  return transformSelection(schematic, uuids, (x, y) => [x + dx, y + dy]);
}

export function rotateSelection(
  schematic: Schematic,
  uuids: string[],
  degrees = 90,
): Schematic {
  const [cx, cy] = selectionCentre(schematic, uuids);
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return transformSelection(
    schematic,
    uuids,
    (x, y) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos],
    degrees,
  );
}

export function mirrorSelection(
  schematic: Schematic,
  uuids: string[],
  axis: 'x' | 'y',
): Schematic {
  const [cx, cy] = selectionCentre(schematic, uuids);
  return transformSelection(
    schematic,
    uuids,
    axis === 'x' ? (x, y) => [x, 2 * cy - y] : (x, y) => [2 * cx - x, y],
    0,
    axis,
  );
}

export interface CopyResult {
  schematic: Schematic;
  newUuids: string[];
}

export function copySelection(
  schematic: Schematic,
  uuids: string[],
  options: { dx?: number; dy?: number; keepAnnotation?: boolean } = {},
): CopyResult {
  const ids = selected(uuids);
  const dx = options.dx ?? 5.08;
  const dy = options.dy ?? 5.08;
  const newUuids: string[] = [];
  let working: Schematic = { ...schematic, symbols: [...schematic.symbols] };
  const symbols: PlacedSymbol[] = [];
  for (const placed of schematic.symbols) {
    if (!ids.has(placed.uuid)) continue;
    const uuid = newUuid();
    newUuids.push(uuid);
    const reference = options.keepAnnotation
      ? placed.reference
      : placed.reference.startsWith('#')
        ? placed.reference
        : nextReference(working, placed.reference.replace(/\d+$/, '') || 'U');
    const copy: PlacedSymbol = {
      ...placed,
      uuid,
      reference,
      x: placed.x + dx,
      y: placed.y + dy,
      ...(placed.fields ? { fields: placed.fields.map((field) => ({ ...field })) } : {}),
    };
    symbols.push(copy);
    working = { ...working, symbols: [...working.symbols, copy] };
  }
  const wires = schematic.wires
    .filter((wire) => ids.has(wire.uuid))
    .map((wire) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return {
        uuid,
        points: wire.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
      };
    });
  const labels = schematic.labels
    .filter((label) => ids.has(label.uuid))
    .map((label) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return { ...label, uuid, x: label.x + dx, y: label.y + dy };
    });
  const junctions = schematic.junctions
    .filter((junction) => ids.has(junction.uuid))
    .map((junction) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return { uuid, x: junction.x + dx, y: junction.y + dy };
    });
  const noConnects = schematic.noConnects
    .filter((nc) => ids.has(nc.uuid))
    .map((nc) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return { uuid, x: nc.x + dx, y: nc.y + dy };
    });
  return {
    schematic: {
      ...schematic,
      symbols: [...schematic.symbols, ...symbols],
      wires: [...schematic.wires, ...wires],
      labels: [...schematic.labels, ...labels],
      junctions: [...schematic.junctions, ...junctions],
      noConnects: [...schematic.noConnects, ...noConnects],
    },
    newUuids,
  };
}

export function deleteSelection(schematic: Schematic, uuids: string[]): Schematic {
  const ids = selected(uuids);
  return {
    ...schematic,
    symbols: schematic.symbols.filter((placed) => !ids.has(placed.uuid)),
    wires: schematic.wires.filter((wire) => !ids.has(wire.uuid)),
    labels: schematic.labels.filter((label) => !ids.has(label.uuid)),
    junctions: schematic.junctions.filter((junction) => !ids.has(junction.uuid)),
    noConnects: schematic.noConnects.filter((nc) => !ids.has(nc.uuid)),
  };
}

export type AlignMode = 'left' | 'centreX' | 'right' | 'top' | 'centreY' | 'bottom';

export function alignSelection(
  schematic: Schematic,
  uuids: string[],
  mode: AlignMode,
): Schematic {
  const items = schematicItems(schematic).filter((entry) => uuids.includes(entry.uuid));
  if (items.length < 2) return schematic;
  const target =
    mode === 'left'
      ? Math.min(...items.map((entry) => entry.bounds.minX))
      : mode === 'right'
        ? Math.max(...items.map((entry) => entry.bounds.maxX))
        : mode === 'centreX'
          ? items.reduce((sum, entry) => sum + entry.centre[0], 0) / items.length
          : mode === 'top'
            ? Math.min(...items.map((entry) => entry.bounds.minY))
            : mode === 'bottom'
              ? Math.max(...items.map((entry) => entry.bounds.maxY))
              : items.reduce((sum, entry) => sum + entry.centre[1], 0) / items.length;
  let result = schematic;
  for (const entry of items) {
    const dx =
      mode === 'left'
        ? target - entry.bounds.minX
        : mode === 'right'
          ? target - entry.bounds.maxX
          : mode === 'centreX'
            ? target - entry.centre[0]
            : 0;
    const dy =
      mode === 'top'
        ? target - entry.bounds.minY
        : mode === 'bottom'
          ? target - entry.bounds.maxY
          : mode === 'centreY'
            ? target - entry.centre[1]
            : 0;
    if (dx !== 0 || dy !== 0) result = moveSelection(result, [entry.uuid], dx, dy);
  }
  return result;
}

export function distributeSelection(
  schematic: Schematic,
  uuids: string[],
  axis: 'horizontal' | 'vertical',
): Schematic {
  const items = schematicItems(schematic)
    .filter((entry) => uuids.includes(entry.uuid))
    .sort((a, b) =>
      axis === 'horizontal' ? a.centre[0] - b.centre[0] : a.centre[1] - b.centre[1],
    );
  if (items.length < 3) return schematic;
  const index = axis === 'horizontal' ? 0 : 1;
  const first = (items[0] as SchematicItem).centre[index];
  const last = (items[items.length - 1] as SchematicItem).centre[index];
  const step = (last - first) / (items.length - 1);
  let result = schematic;
  items.forEach((entry, position) => {
    const delta = first + step * position - entry.centre[index];
    if (delta !== 0)
      result = moveSelection(
        result,
        [entry.uuid],
        axis === 'horizontal' ? delta : 0,
        axis === 'vertical' ? delta : 0,
      );
  });
  return result;
}

// --- Inspector --------------------------------------------------------------

export interface InspectorRow {
  key: string;
  label: string;
  value: string;
  editable: boolean;
  kind: 'text' | 'number' | 'boolean' | 'select';
  options?: string[];
}

export function inspectItem(schematic: Schematic, uuid: string): InspectorRow[] {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (placed) {
    const row = (
      key: string,
      label: string,
      value: string | number | boolean,
      kind: InspectorRow['kind'] = 'text',
      options?: string[],
    ): InspectorRow => ({
      key,
      label,
      value: String(value),
      editable: true,
      kind,
      ...(options ? { options } : {}),
    });
    return [
      row('reference', 'Reference', placed.reference),
      row('value', 'Value', placed.value),
      row('footprint', 'Footprint', placed.footprint),
      row('datasheet', 'Datasheet', placed.datasheet ?? ''),
      row('libId', 'Library symbol', placed.libId),
      row('x', 'X (mm)', placed.x, 'number'),
      row('y', 'Y (mm)', placed.y, 'number'),
      row('angle', 'Angle (°)', placed.angle, 'number'),
      row('mirror', 'Mirror', placed.mirror ?? 'none', 'select', ['none', 'x', 'y']),
      row('unit', 'Unit', placed.unit ?? 1, 'number'),
      row('dnp', 'Do not populate', placed.dnp ?? false, 'boolean'),
      row('inBom', 'In BOM', placed.inBom ?? true, 'boolean'),
      row('onBoard', 'On board', placed.onBoard ?? true, 'boolean'),
      row('excludeFromSim', 'Exclude from simulation', placed.excludeFromSim ?? false, 'boolean'),
      ...(placed.fields ?? []).map((field) =>
        row(`field:${field.name}`, field.name, field.value),
      ),
    ];
  }
  const label = schematic.labels.find((entry) => entry.uuid === uuid);
  if (label)
    return [
      { key: 'text', label: 'Label', value: label.text, editable: true, kind: 'text' },
      { key: 'kind', label: 'Kind', value: label.kind, editable: false, kind: 'text' },
      { key: 'x', label: 'X (mm)', value: String(label.x), editable: true, kind: 'number' },
      { key: 'y', label: 'Y (mm)', value: String(label.y), editable: true, kind: 'number' },
    ];
  const wire = schematic.wires.find((entry) => entry.uuid === uuid);
  if (wire)
    return [
      {
        key: 'points',
        label: 'Points',
        value: wire.points.map(([x, y]) => `${x},${y}`).join(' → '),
        editable: false,
        kind: 'text',
      },
    ];
  return [];
}

export interface InspectorEditResult {
  schematic: Schematic;
  applied: boolean;
  message: string;
}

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
    else if (key === 'unit')
      next.unit = Math.max(1, Math.min(64, Math.round(Number(rawValue))));
    else if (key === 'mirror')
      next.mirror = rawValue === 'x' || rawValue === 'y' ? rawValue : undefined;
    else if (key === 'dnp') next.dnp = rawValue === 'true' || undefined;
    else if (key === 'inBom') next.inBom = rawValue === 'true' ? undefined : false;
    else if (key === 'onBoard') next.onBoard = rawValue === 'true' ? undefined : false;
    else if (key === 'excludeFromSim')
      next.excludeFromSim = rawValue === 'true' || undefined;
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

const pointKey = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

function onSegment(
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
            const [rx, ry] = key.split(',').map((part) => Number(part) / 1000) as [
              number,
              number,
            ];
            return (
              index > 0 &&
              onSegment(rx, ry, wire.points[index - 1] as [number, number], point)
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
            index > 0 &&
            onSegment(x, y, wire.points[index - 1] as [number, number], point),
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
  if (wireUuids.size === 0 && labelUuids.length === 0 && symbolUuids.length === 0)
    return empty;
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
    const items = schematicItems(schematic).filter((entry) =>
      selectionUuids.includes(entry.uuid),
    );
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
