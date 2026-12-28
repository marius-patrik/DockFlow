/** Part 1 of 2 — split from ../schematic-hierarchy.ts; entry re-exports all parts. */
import {
  compileNets,
  emptySchematic,
  newUuid,
  type PlacedSymbol,
  type Schematic,
  type SheetInstance,
  type SheetPin,
} from '../schematic';

export const clone = <T>(value: T): T => structuredClone(value);

export interface SheetTreeNode {
  /** Instance path, e.g. `/` root, `/<sheetUuid>` child. */
  path: string;
  name: string;
  file: string;
  page: string;
  depth: number;
  sheetUuid: string | null;
  pinCount: number;
  labelCount: number;
  symbolCount: number;
  /** Same file instantiated more than once in the project. */
  reused: boolean;
  missing: boolean;
  children: SheetTreeNode[];
}

export function fileUseCounts(root: Schematic): Map<string, number> {
  const counts = new Map<string, number>();
  const seen = new Set<Schematic>();
  const walk = (sheet: Schematic) => {
    if (seen.has(sheet)) return;
    seen.add(sheet);
    for (const instance of sheet.sheets) {
      counts.set(instance.file, (counts.get(instance.file) ?? 0) + 1);
      const sub = sheet.subsheets[instance.file];
      if (sub) walk(sub);
    }
  };
  walk(root);
  return counts;
}

/** Navigator tree for the whole hierarchy; search folds diacritics. */
export function sheetTree(root: Schematic, search = ''): SheetTreeNode {
  const counts = fileUseCounts(root);
  const build = (
    sheet: Schematic,
    path: string,
    name: string,
    file: string,
    page: string,
    depth: number,
    sheetUuid: string | null,
    ancestors: Set<string>,
  ): SheetTreeNode => ({
    path,
    name,
    file,
    page,
    depth,
    sheetUuid,
    pinCount: sheet.sheets.reduce((sum, instance) => sum + instance.pins.length, 0),
    labelCount: sheet.labels.length,
    symbolCount: sheet.symbols.length,
    reused: (counts.get(file) ?? 0) > 1,
    missing: false,
    children: sheet.sheets.map((instance) => {
      const sub = sheet.subsheets[instance.file];
      const childPath = path === '/' ? `/${instance.uuid}` : `${path}/${instance.uuid}`;
      if (!sub || ancestors.has(instance.file)) {
        return {
          path: childPath,
          name: instance.name,
          file: instance.file,
          page: instance.page ?? '',
          depth: depth + 1,
          sheetUuid: instance.uuid,
          pinCount: instance.pins.length,
          labelCount: 0,
          symbolCount: 0,
          reused: (counts.get(instance.file) ?? 0) > 1,
          missing: !sub,
          children: [],
        };
      }
      return build(
        sub,
        childPath,
        instance.name,
        instance.file,
        instance.page ?? '',
        depth + 1,
        instance.uuid,
        new Set([...ancestors, instance.file]),
      );
    }),
  });
  const tree = build(root, '/', 'Root', 'root.kicad_sch', '1', 0, null, new Set());
  const query = fold(search.trim());
  if (!query) return tree;
  const prune = (node: SheetTreeNode): SheetTreeNode | null => {
    const children = node.children
      .map(prune)
      .filter((child): child is SheetTreeNode => child !== null);
    if (fold(`${node.name} ${node.file}`).includes(query) || children.length) {
      return { ...node, children };
    }
    return null;
  };
  return prune(tree) ?? { ...tree, children: [] };
}

export const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface AddSheetInput {
  name: string;
  file?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  page?: string | undefined;
  /** Attach this document as the subsheet; absent creates an empty one. */
  document?: Schematic | undefined;
}

export const sheetFileName = (name: string) =>
  `${
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'sheet'
  }.kicad_sch`;

/** Place a hierarchical sheet box; creates/attaches its document. */
export function addSheet(
  schematic: Schematic,
  input: AddSheetInput,
): { schematic: Schematic; sheet: SheetInstance } {
  const next = clone(schematic);
  const name = input.name.trim() || 'Sheet';
  const file = input.file?.trim() || sheetFileName(name);
  const sheet: SheetInstance = {
    uuid: newUuid(),
    name,
    file,
    x: input.x ?? 25.4,
    y: input.y ?? 25.4,
    width: Math.max(12.7, input.width ?? 50.8),
    height: Math.max(12.7, input.height ?? 25.4),
    page: input.page ?? String(next.sheets.length + 2),
    pins: [],
  };
  next.sheets.push(sheet);
  if (!next.subsheets[file]) next.subsheets[file] = input.document ?? emptySchematic();
  else if (input.document) next.subsheets[file] = input.document;
  syncSheetPinsInPlace(next, sheet.uuid);
  return { schematic: next, sheet: next.sheets[next.sheets.length - 1] as SheetInstance };
}

export function updateSheet(
  schematic: Schematic,
  sheetUuid: string,
  patch: Partial<
    Pick<SheetInstance, 'name' | 'file' | 'x' | 'y' | 'width' | 'height' | 'page' | 'fields'>
  >,
): Schematic {
  const next = clone(schematic);
  const sheet = next.sheets.find((candidate) => candidate.uuid === sheetUuid);
  if (!sheet) throw new Error('Sheet not found');
  const oldFile = sheet.file;
  Object.assign(sheet, patch);
  sheet.width = Math.max(12.7, sheet.width);
  sheet.height = Math.max(12.7, sheet.height);
  if (patch.file && patch.file !== oldFile) {
    const document = next.subsheets[oldFile];
    if (document && !next.subsheets[patch.file]) next.subsheets[patch.file] = document;
    if (!next.sheets.some((candidate) => candidate.file === oldFile)) {
      delete next.subsheets[oldFile];
    }
  }
  return next;
}

export function removeSheet(schematic: Schematic, sheetUuid: string): Schematic {
  const next = clone(schematic);
  const sheet = next.sheets.find((candidate) => candidate.uuid === sheetUuid);
  if (!sheet) throw new Error('Sheet not found');
  next.sheets = next.sheets.filter((candidate) => candidate.uuid !== sheetUuid);
  if (!next.sheets.some((candidate) => candidate.file === sheet.file)) {
    delete next.subsheets[sheet.file];
  }
  return next;
}

/** Attach a parsed schematic as a subsheet document + sheet box. */
export function importSheet(
  schematic: Schematic,
  document: Schematic,
  name: string,
  file?: string,
): { schematic: Schematic; sheet: SheetInstance } {
  return addSheet(schematic, { name, file, document });
}

/**
 * Move the selected symbols (and wires/labels touching only them) into
 * a new subsheet. Nets crossing the boundary gain a hierarchical label
 * inside and a sheet pin outside, wired to the original net name.
 */
export function createSheetFromSelection(
  schematic: Schematic,
  symbolUuids: string[],
  name: string,
): { schematic: Schematic; sheet: SheetInstance; moved: number } {
  const selected = schematic.symbols.filter((symbol) => symbolUuids.includes(symbol.uuid));
  if (!selected.length) throw new Error('Select at least one symbol');
  const nets = compileNets(schematic);
  const selectedRefs = new Set(selected.map((symbol) => symbol.reference));
  const crossing = nets.filter(
    (net) =>
      net.pins.some((pin) => selectedRefs.has(pin.reference)) &&
      net.pins.some((pin) => !selectedRefs.has(pin.reference)),
  );
  const sub = emptySchematic();
  sub.symbols = clone(selected);
  const minX = Math.min(...selected.map((symbol) => symbol.x));
  const minY = Math.min(...selected.map((symbol) => symbol.y));
  for (const symbol of sub.symbols) {
    symbol.x = symbol.x - minX + 50.8;
    symbol.y = symbol.y - minY + 50.8;
  }
  crossing.forEach((net, index) => {
    sub.labels.push({
      uuid: newUuid(),
      text: net.name,
      x: 25.4,
      y: 50.8 + index * 7.62,
      kind: 'hierarchical_label',
      shape: 'bidirectional',
    });
  });
  const { schematic: withSheet, sheet } = addSheet(schematic, {
    name,
    x: minX,
    y: minY,
    document: sub,
  });
  const next = clone(withSheet);
  next.symbols = next.symbols.filter((symbol) => !symbolUuids.includes(symbol.uuid));
  const placed = next.sheets.find((candidate) => candidate.uuid === sheet.uuid) as SheetInstance;
  crossing.forEach((net, index) => {
    const pinY = placed.y + 7.62 + index * 7.62;
    const existingPin = placed.pins.find((pin) => pin.name === net.name);
    if (existingPin) {
      existingPin.x = placed.x;
      existingPin.y = pinY;
    } else {
      placed.pins.push({
        uuid: newUuid(),
        name: net.name,
        shape: 'bidirectional',
        x: placed.x,
        y: pinY,
      });
    }
    next.labels.push({
      uuid: newUuid(),
      text: net.name,
      x: placed.x - 2.54,
      y: pinY,
      kind: 'label',
    });
  });
  return { schematic: next, sheet: placed, moved: selected.length };
}

export function findSheet(schematic: Schematic, sheetUuid: string): SheetInstance {
  const sheet = schematic.sheets.find((candidate) => candidate.uuid === sheetUuid);
  if (!sheet) throw new Error('Sheet not found');
  return sheet;
}

export function addSheetPin(
  schematic: Schematic,
  sheetUuid: string,
  input: { name: string; shape?: SheetPin['shape'] | undefined; side?: 'left' | 'right' },
): { schematic: Schematic; pin: SheetPin } {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  const name = input.name.trim();
  if (!name) throw new Error('Pin name is required');
  if (sheet.pins.some((pin) => pin.name === name)) throw new Error(`Pin ${name} already exists`);
  const pin: SheetPin = {
    uuid: newUuid(),
    name,
    shape: input.shape ?? 'bidirectional',
    x: input.side === 'right' ? sheet.x + sheet.width : sheet.x,
    y: sheet.y + 7.62 + sheet.pins.length * 7.62,
  };
  sheet.pins.push(pin);
  return { schematic: next, pin };
}

/** Rename a sheet pin; the matching hierarchical label follows. */
export function renameSheetPin(
  schematic: Schematic,
  sheetUuid: string,
  pinUuid: string,
  name: string,
): Schematic {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  const pin = sheet.pins.find((candidate) => candidate.uuid === pinUuid);
  if (!pin) throw new Error('Sheet pin not found');
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Pin name is required');
  const sub = next.subsheets[sheet.file];
  if (sub) {
    for (const label of sub.labels) {
      if (label.kind === 'hierarchical_label' && label.text === pin.name) label.text = trimmed;
    }
  }
  pin.name = trimmed;
  return next;
}

export function removeSheetPin(
  schematic: Schematic,
  sheetUuid: string,
  pinUuid: string,
): Schematic {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  sheet.pins = sheet.pins.filter((pin) => pin.uuid !== pinUuid);
  return next;
}

/** Reorder pins; positions re-stack down the sheet edge in order. */
export function reorderSheetPins(
  schematic: Schematic,
  sheetUuid: string,
  pinUuids: string[],
): Schematic {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  const byUuid = new Map(sheet.pins.map((pin) => [pin.uuid, pin]));
  const ordered = pinUuids
    .map((uuid) => byUuid.get(uuid))
    .filter((pin): pin is SheetPin => Boolean(pin));
  for (const pin of sheet.pins) if (!ordered.includes(pin)) ordered.push(pin);
  ordered.forEach((pin, index) => {
    pin.y = sheet.y + 7.62 + index * 7.62;
  });
  sheet.pins = ordered;
  return next;
}

export function syncSheetPinsInPlace(schematic: Schematic, sheetUuid: string): void {
  const sheet = schematic.sheets.find((candidate) => candidate.uuid === sheetUuid);
  const sub = sheet ? schematic.subsheets[sheet.file] : undefined;
  if (!sheet || !sub) return;
  const labels = sub.labels.filter((label) => label.kind === 'hierarchical_label');
  for (const label of labels) {
    if (!sheet.pins.some((pin) => pin.name === label.text)) {
      sheet.pins.push({
        uuid: newUuid(),
        name: label.text,
        shape: label.shape ?? 'bidirectional',
        x: sheet.x,
        y: sheet.y + 7.62 + sheet.pins.length * 7.62,
      });
    }
  }
}

/** Generate missing sheet pins from hierarchical labels; optionally prune orphans. */
export function syncSheetPins(
  schematic: Schematic,
  sheetUuid: string,
  pruneOrphans = false,
): { schematic: Schematic; added: string[]; removed: string[] } {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  const before = new Set(sheet.pins.map((pin) => pin.name));
  syncSheetPinsInPlace(next, sheetUuid);
  const added = sheet.pins.filter((pin) => !before.has(pin.name)).map((pin) => pin.name);
  const removed: string[] = [];
  if (pruneOrphans) {
    const sub = next.subsheets[sheet.file];
    const labelNames = new Set(
      (sub?.labels ?? [])
        .filter((label) => label.kind === 'hierarchical_label')
        .map((label) => label.text),
    );
    sheet.pins = sheet.pins.filter((pin) => {
      if (labelNames.has(pin.name)) return true;
      removed.push(pin.name);
      return false;
    });
  }
  return { schematic: next, added, removed };
}

/** Rename a hierarchical label; matching sheet pins in parents follow. */
export function renameHierarchicalLabel(
  root: Schematic,
  file: string,
  labelUuid: string,
  name: string,
): Schematic {
  const next = clone(root);
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Label name is required');
  const documents: Schematic[] = [next, ...Object.values(next.subsheets)];
  let oldName: string | null = null;
  for (const document of documents) {
    for (const label of document.labels) {
      if (label.uuid === labelUuid && label.kind === 'hierarchical_label') {
        oldName = label.text;
        label.text = trimmed;
      }
    }
  }
  if (oldName === null) throw new Error('Hierarchical label not found');
  for (const document of documents) {
    for (const sheet of document.sheets) {
      if (sheet.file !== file) continue;
      for (const pin of sheet.pins) if (pin.name === oldName) pin.name = trimmed;
    }
  }
  return next;
}

export interface ProjectNet {
  name: string;
  pins: Array<{ reference: string; pin: string; path: string; sheet: string }>;
  labels: Array<{ text: string; kind: string; path: string; sheet: string }>;
}

export interface FlatSheet {
  path: string;
  name: string;
  file: string;
  page: string;
  sheet: Schematic;
  parentPath: string | null;
  instance: SheetInstance | null;
}

export function flatten(root: Schematic): FlatSheet[] {
  const out: FlatSheet[] = [];
  const walk = (
    sheet: Schematic,
    path: string,
    name: string,
    file: string,
    page: string,
    parentPath: string | null,
    instance: SheetInstance | null,
    ancestors: Set<string>,
  ) => {
    out.push({ path, name, file, page, sheet, parentPath, instance });
    for (const child of sheet.sheets) {
      const sub = sheet.subsheets[child.file];
      if (!sub || ancestors.has(child.file)) continue;
      walk(
        sub,
        path === '/' ? `/${child.uuid}` : `${path}/${child.uuid}`,
        child.name,
        child.file,
        child.page ?? '',
        path,
        child,
        new Set([...ancestors, child.file]),
      );
    }
  };
  walk(root, '/', 'Root', 'root.kicad_sch', '1', null, null, new Set());
  return out;
}

export function instanceReference(symbol: PlacedSymbol, path: string): string {
  return symbol.instanceRefs?.[path] ?? symbol.reference;
}

/**
 * Project-wide connectivity: hierarchical labels join the parent net on
 * the matching sheet pin, globals join everywhere, locals stay scoped.
 */
export function compileProjectNets(root: Schematic): ProjectNet[] {
  const flat = flatten(root);
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    if (!parent.has(id)) parent.set(id, id);
    let rootId = id;
    while (parent.get(rootId) !== rootId) rootId = parent.get(rootId) as string;
    parent.set(id, rootId);
    return rootId;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  const nets = new Map<string, ProjectNet>();
  const netFor = (id: string): ProjectNet => {
    const rootId = find(id);
    let net = nets.get(rootId);
    if (!net) {
      net = { name: '', pins: [], labels: [] };
      nets.set(rootId, net);
    }
    return net;
  };
  // Per-sheet nets first (geometry + labels + sheet pins via compileNets
  // naming), keyed path+name, then join across the hierarchy.
  const sheetNetId = (path: string, name: string) => `${path}\0${name}`;
  for (const entry of flat) {
    for (const net of compileNets(entry.sheet)) {
      const id = sheetNetId(entry.path, net.name);
      const target = netFor(id);
      target.name = net.name;
      for (const pin of net.pins) {
        const symbol = entry.sheet.symbols.find(
          (candidate) => candidate.reference === pin.reference,
        );
        target.pins.push({
          reference: symbol ? instanceReference(symbol, entry.path) : pin.reference,
          pin: pin.pin,
          path: entry.path,
          sheet: entry.name,
        });
      }
      for (const label of entry.sheet.labels) {
        if (net.labels.includes(label.text)) {
          target.labels.push({
            text: label.text,
            kind: label.kind,
            path: entry.path,
            sheet: entry.name,
          });
        }
      }
    }
  }
  // Global labels + power nets join by name across sheets.
  const globalIds = new Map<string, string>();
  for (const entry of flat) {
    for (const label of entry.sheet.labels) {
      if (label.kind !== 'global_label') continue;
      const id = sheetNetId(entry.path, label.text);
      const existing = globalIds.get(label.text);
      if (existing) union(id, existing);
      else globalIds.set(label.text, id);
    }
    for (const symbol of entry.sheet.symbols) {
      if (!symbol.libId.startsWith('power:') || symbol.libId === 'power:PWR_FLAG') continue;
      const name = symbol.value || symbol.libId.slice(6);
      const id = sheetNetId(entry.path, name);
      const existing = globalIds.get(name);
      if (existing) union(id, existing);
      else globalIds.set(name, id);
    }
  }
  // Hierarchical label ↔ sheet pin.
  for (const entry of flat) {
    if (!entry.instance || entry.parentPath === null) continue;
    for (const pin of entry.instance.pins) {
      union(sheetNetId(entry.parentPath, pin.name), sheetNetId(entry.path, pin.name));
    }
  }
  const folded = new Map<string, ProjectNet>();
  for (const [id, net] of nets) {
    const rootId = find(id);
    const target = folded.get(rootId) ?? { name: net.name, pins: [], labels: [] };
    target.pins.push(...net.pins);
    target.labels.push(...net.labels);
    if (!target.name) target.name = net.name;
    folded.set(rootId, target);
  }
  return [...folded.values()]
    .filter((net) => net.pins.length || net.labels.length)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface HierarchyIssue {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  sheet: string;
}
