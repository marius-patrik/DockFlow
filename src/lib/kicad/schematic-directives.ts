/**
 * Schematic pin/group editing + directives (slice 38, parity §2):
 * pin swapping within a placed unit, auto-placement of remaining
 * package units, net-class directive labels with custom rule
 * parameters, and SPICE-vs-net directive distinction. Pure functions
 * over the schematic model; panel and server (auto-MCP) share them.
 */
import {
  compileNets,
  type NetClassRuleParams,
  newUuid,
  type PlacedSymbol,
  type Schematic,
  type SchematicLabel,
  symbolDefFor,
} from './schematic';
import { remainingUnits, unitSuffix } from './schematic-symbols';
import { symbolPinsFor, symbolUnitCount } from './symbol-library';

export interface SwappablePinGroup {
  electricalType: string;
  pins: Array<{ number: string; effectiveNumber: string; name: string }>;
}

/** Pins of the placed unit that may swap: same electrical type, visible. */
export function swappablePinGroups(schematic: Schematic, uuid: string): SwappablePinGroup[] {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return [];
  const def = symbolDefFor(schematic, placed.libId);
  if (!def) return [];
  const groups = new Map<string, SwappablePinGroup['pins']>();
  for (const pin of symbolPinsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1)) {
    if (pin.hidden) continue;
    const pins = groups.get(pin.electricalType) ?? [];
    pins.push({
      number: pin.number,
      effectiveNumber: placed.pinSwaps?.[pin.number] ?? pin.number,
      name: pin.name,
    });
    groups.set(pin.electricalType, pins);
  }
  return [...groups.entries()]
    .filter(([, pins]) => pins.length >= 2)
    .map(([electricalType, pins]) => ({ electricalType, pins }))
    .sort((a, b) => a.electricalType.localeCompare(b.electricalType));
}

export interface PinSwapResult {
  schematic: Schematic;
  swapped: boolean;
  message: string;
  pinSwaps: Record<string, string>;
}

/**
 * Swap two physical pins of a placed unit. The remap composes with any
 * existing swaps; swapping the same pair again restores identity.
 */
export function swapPins(
  schematic: Schematic,
  uuid: string,
  pinA: string,
  pinB: string,
): PinSwapResult {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  const fail = (message: string): PinSwapResult => ({
    schematic,
    swapped: false,
    message,
    pinSwaps: placed?.pinSwaps ?? {},
  });
  if (!placed) return fail('Symbol not found.');
  if (pinA === pinB) return fail('Choose two different pins to swap.');
  const def = symbolDefFor(schematic, placed.libId);
  if (!def) return fail(`No definition for ${placed.libId}.`);
  const pins = symbolPinsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1);
  const a = pins.find((pin) => pin.number === pinA);
  const b = pins.find((pin) => pin.number === pinB);
  if (!a || !b)
    return fail(
      `Pins ${pinA} and ${pinB} must both belong to ${placed.reference}${unitSuffix(placed.unit ?? 1)}.`,
    );
  if (a.hidden || b.hidden) return fail('Hidden pins cannot be swapped.');
  if (a.electricalType !== b.electricalType)
    return fail(
      `Pin ${pinA} (${a.electricalType}) and pin ${pinB} (${b.electricalType}) have different electrical types.`,
    );
  const current = { ...(placed.pinSwaps ?? {}) };
  const effectiveA = current[pinA] ?? pinA;
  const effectiveB = current[pinB] ?? pinB;
  const setSwap = (physical: string, effective: string) => {
    if (physical === effective) delete current[physical];
    else current[physical] = effective;
  };
  setSwap(pinA, effectiveB);
  setSwap(pinB, effectiveA);
  const nextPlaced: PlacedSymbol = { ...placed };
  if (Object.keys(current).length) nextPlaced.pinSwaps = current;
  else delete nextPlaced.pinSwaps;
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) => (symbol.uuid === uuid ? nextPlaced : symbol)),
    },
    swapped: true,
    message:
      Object.keys(current).length === 0
        ? `Pins ${pinA} and ${pinB} of ${placed.reference} restored to their original numbers.`
        : `Swapped pins ${pinA} and ${pinB} of ${placed.reference} (now ${effectiveB} and ${effectiveA}).`,
    pinSwaps: current,
  };
}

export function clearPinSwaps(schematic: Schematic, uuid: string): PinSwapResult {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return { schematic, swapped: false, message: 'Symbol not found.', pinSwaps: {} };
  const nextPlaced: PlacedSymbol = { ...placed };
  delete nextPlaced.pinSwaps;
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) => (symbol.uuid === uuid ? nextPlaced : symbol)),
    },
    swapped: Boolean(placed.pinSwaps),
    message: placed.pinSwaps
      ? `Cleared pin swaps on ${placed.reference}.`
      : `${placed.reference} has no pin swaps.`,
    pinSwaps: {},
  };
}

export interface AutoPlaceResult {
  schematic: Schematic;
  placed: Array<{ uuid: string; unit: number; x: number; y: number }>;
  message: string;
}

const snap127 = (value: number) => Math.round(value / 1.27) * 1.27;

/**
 * Place every unplaced unit of a package in a row/column grid anchored
 * at its first placed unit, skipping cells occupied by other symbols.
 */
export function autoPlaceRemainingUnits(
  schematic: Schematic,
  reference: string,
  options: { direction?: 'row' | 'column' | undefined; columns?: number | undefined } = {},
): AutoPlaceResult {
  const units = schematic.symbols.filter((symbol) => symbol.reference === reference);
  const anchor = units[0];
  if (!anchor)
    return { schematic, placed: [], message: `No placed unit of ${reference} to anchor to.` };
  const def = symbolDefFor(schematic, anchor.libId);
  if (!def) return { schematic, placed: [], message: `No definition for ${anchor.libId}.` };
  if (symbolUnitCount(def) <= 1)
    return { schematic, placed: [], message: `${reference} is a single-unit package.` };
  const remaining = remainingUnits(schematic, def, reference);
  if (!remaining.length)
    return { schematic, placed: [], message: `All units of ${reference} are already placed.` };
  const pins = symbolPinsFor(def, anchor.unit ?? 1, anchor.bodyStyle ?? 1);
  const extentX = Math.max(12.7, ...pins.map((pin) => Math.abs(pin.x) * 2));
  const extentY = Math.max(12.7, ...pins.map((pin) => Math.abs(pin.y) * 2));
  const pitchX = snap127(extentX + 5.08);
  const pitchY = snap127(extentY + 5.08);
  const columns = Math.max(
    1,
    Math.floor(options.columns ?? (options.direction === 'column' ? 1 : remaining.length)),
  );
  const occupied = schematic.symbols.map((symbol) => ({ x: symbol.x, y: symbol.y }));
  const isFree = (x: number, y: number) =>
    occupied.every(
      (cell) => Math.abs(cell.x - x) > pitchX / 2 || Math.abs(cell.y - y) > pitchY / 2,
    );
  const placed: AutoPlaceResult['placed'] = [];
  const symbols = [...schematic.symbols];
  let cell = 1;
  for (const unit of remaining) {
    let x = anchor.x;
    let y = anchor.y;
    for (;;) {
      const col = cell % columns;
      const row = Math.floor(cell / columns);
      x = snap127(anchor.x + col * pitchX);
      y = snap127(anchor.y + row * pitchY);
      cell++;
      if (isFree(x, y)) break;
    }
    const symbol: PlacedSymbol = {
      ...anchor,
      uuid: newUuid(),
      x,
      y,
      ...(unit > 1 ? { unit } : {}),
    };
    if (unit === 1) delete symbol.unit;
    delete symbol.pinSwaps;
    symbols.push(symbol);
    occupied.push({ x, y });
    placed.push({ uuid: symbol.uuid, unit, x, y });
  }
  return {
    schematic: { ...schematic, symbols },
    placed,
    message: `Placed ${placed.map((entry) => `${reference}${unitSuffix(entry.unit)}`).join(', ')}.`,
  };
}

export interface DirectiveInput {
  x: number;
  y: number;
  netClass: string;
  ruleParams?: NetClassRuleParams | undefined;
  angle?: number | undefined;
}

const cleanRuleParams = (
  params: NetClassRuleParams | undefined,
): NetClassRuleParams | undefined => {
  if (!params) return undefined;
  const cleaned: NetClassRuleParams = {};
  for (const key of [
    'clearance',
    'trackWidth',
    'viaDiameter',
    'viaDrill',
    'diffPairWidth',
    'diffPairGap',
  ] as const) {
    const value = params[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) cleaned[key] = value;
  }
  if (typeof params.priority === 'number' && Number.isFinite(params.priority))
    cleaned.priority = Math.round(params.priority);
  return Object.keys(cleaned).length ? cleaned : undefined;
};

export function placeNetClassDirective(
  schematic: Schematic,
  input: DirectiveInput,
): { schematic: Schematic; directive: SchematicLabel | null; message: string } {
  const netClass = input.netClass.trim();
  if (!netClass)
    return { schematic, directive: null, message: 'Net class name must not be empty.' };
  const ruleParams = cleanRuleParams(input.ruleParams);
  const directive: SchematicLabel = {
    uuid: newUuid(),
    text: netClass,
    x: input.x,
    y: input.y,
    kind: 'netclass_flag',
    netClass,
    ...(ruleParams ? { ruleParams } : {}),
    ...(input.angle ? { angle: input.angle } : {}),
  };
  return {
    schematic: { ...schematic, labels: [...schematic.labels, directive] },
    directive,
    message: `Placed ${netClass} directive.`,
  };
}

export function updateNetClassDirective(
  schematic: Schematic,
  uuid: string,
  patch: Partial<DirectiveInput>,
): { schematic: Schematic; updated: boolean; message: string } {
  const existing = schematic.labels.find(
    (label) => label.uuid === uuid && label.kind === 'netclass_flag',
  );
  if (!existing) return { schematic, updated: false, message: 'Directive not found.' };
  const netClass = (patch.netClass ?? existing.netClass ?? existing.text).trim();
  if (!netClass) return { schematic, updated: false, message: 'Net class name must not be empty.' };
  const ruleParams =
    patch.ruleParams === undefined ? existing.ruleParams : cleanRuleParams(patch.ruleParams);
  const next: SchematicLabel = {
    ...existing,
    text: netClass,
    netClass,
    x: patch.x ?? existing.x,
    y: patch.y ?? existing.y,
  };
  if (ruleParams) next.ruleParams = ruleParams;
  else delete next.ruleParams;
  return {
    schematic: {
      ...schematic,
      labels: schematic.labels.map((label) => (label.uuid === uuid ? next : label)),
    },
    updated: true,
    message: `Updated ${netClass} directive.`,
  };
}

export function removeNetClassDirective(
  schematic: Schematic,
  uuid: string,
): { schematic: Schematic; removed: boolean; message: string } {
  const existing = schematic.labels.find(
    (label) => label.uuid === uuid && label.kind === 'netclass_flag',
  );
  if (!existing) return { schematic, removed: false, message: 'Directive not found.' };
  return {
    schematic: { ...schematic, labels: schematic.labels.filter((label) => label.uuid !== uuid) },
    removed: true,
    message: `Removed ${existing.netClass ?? existing.text} directive.`,
  };
}

export interface NetClassAssignment {
  net: string;
  netClass: string | null;
  ruleParams: NetClassRuleParams;
  directiveUuids: string[];
  conflicts: string[];
}

/** Resolve directive flags to nets: highest priority wins, conflicts stated. */
export function netClassAssignments(schematic: Schematic): NetClassAssignment[] {
  const flags = new Map(
    schematic.labels
      .filter((label) => label.kind === 'netclass_flag')
      .map((label) => [label.uuid, label]),
  );
  return compileNets(schematic).map((net) => {
    const directives = (net.directiveUuids ?? [])
      .map((uuid) => flags.get(uuid))
      .filter((label): label is SchematicLabel => Boolean(label));
    if (!directives.length)
      return { net: net.name, netClass: null, ruleParams: {}, directiveUuids: [], conflicts: [] };
    const priorityOf = (label: SchematicLabel) => label.ruleParams?.priority ?? 0;
    const topPriority = Math.max(...directives.map(priorityOf));
    const winners = directives.filter((label) => priorityOf(label) === topPriority);
    const winner = winners[0] as SchematicLabel;
    const conflicts = [
      ...new Set(
        winners
          .map((label) => label.netClass ?? label.text)
          .filter((name) => name !== (winner.netClass ?? winner.text)),
      ),
    ];
    const ruleParams: NetClassRuleParams = {};
    for (const directive of [...directives].sort((a, b) => priorityOf(a) - priorityOf(b)))
      Object.assign(ruleParams, directive.ruleParams ?? {});
    return {
      net: net.name,
      netClass: winner.netClass ?? winner.text,
      ruleParams,
      directiveUuids: directives.map((label) => label.uuid),
      conflicts,
    };
  });
}

const SPICE_DIRECTIVES = new Set([
  'tran',
  'ac',
  'dc',
  'op',
  'model',
  'subckt',
  'ends',
  'param',
  'ic',
  'nodeset',
  'save',
  'probe',
  'options',
  'temp',
  'step',
  'mc',
  'noise',
  'tf',
  'pz',
  'sens',
  'four',
  'disto',
  'lib',
  'include',
  'end',
  'global',
  'func',
  'meas',
  'measure',
]);

export type SchematicTextKind = 'spice' | 'netclass' | 'text';

/** SPICE directives and net directives are distinct kinds, never conflated. */
export function classifySchematicText(text: string): SchematicTextKind {
  const trimmed = text.trim();
  if (/^netclass\s*[:=]/i.test(trimmed)) return 'netclass';
  const spice = /^\.([a-z]+)\b/i.exec(trimmed);
  if (spice && SPICE_DIRECTIVES.has((spice[1] as string).toLowerCase())) return 'spice';
  return 'text';
}

export interface DirectiveInventory {
  netClassDirectives: Array<{
    uuid: string;
    netClass: string;
    net: string | null;
    ruleParams: NetClassRuleParams;
    x: number;
    y: number;
  }>;
  spiceDirectives: Array<{ uuid: string; text: string; x: number; y: number }>;
  plainTexts: Array<{ uuid: string; text: string; x: number; y: number }>;
}

export function directiveInventory(schematic: Schematic): DirectiveInventory {
  const assignments = netClassAssignments(schematic);
  const netByDirective = new Map<string, string>();
  for (const assignment of assignments)
    for (const uuid of assignment.directiveUuids) netByDirective.set(uuid, assignment.net);
  const inventory: DirectiveInventory = {
    netClassDirectives: schematic.labels
      .filter((label) => label.kind === 'netclass_flag')
      .map((label) => ({
        uuid: label.uuid,
        netClass: label.netClass ?? label.text,
        net: netByDirective.get(label.uuid) ?? null,
        ruleParams: label.ruleParams ?? {},
        x: label.x,
        y: label.y,
      })),
    spiceDirectives: [],
    plainTexts: [],
  };
  for (const graphic of schematic.graphics) {
    if (graphic.kind !== 'text' && graphic.kind !== 'text_box') continue;
    const entry = { uuid: graphic.uuid, text: graphic.text, x: graphic.x, y: graphic.y };
    const kind = classifySchematicText(graphic.text);
    if (kind === 'spice') inventory.spiceDirectives.push(entry);
    else if (kind === 'text') inventory.plainTexts.push(entry);
    else
      inventory.netClassDirectives.push({
        uuid: graphic.uuid,
        netClass: graphic.text.replace(/^netclass\s*[:=]\s*/i, '').trim(),
        net: null,
        ruleParams: {},
        x: graphic.x,
        y: graphic.y,
      });
  }
  return inventory;
}
