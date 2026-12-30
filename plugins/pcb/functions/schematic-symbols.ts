/**
 * Schematic symbol operations (slice 27, parity §2 Symbols): chooser
 * ranking/recents/favourites, multi-unit placement and unit/gate swap,
 * pin table, change-symbol and update-from-library with field merge
 * modes, library link status, and the symbol properties contract.
 * Pure functions over the schematic model; panel and server (auto-MCP)
 * call the same code.
 */
import {
  compileNets,
  duplicateReferences,
  newUuid,
  nextReference,
  type PlacedSymbol,
  placedPins,
  type Schematic,
  type SymbolField,
  symbolDefFor,
} from './schematic';
import {
  BUILTIN_SYMBOLS,
  type SymbolDef,
  symbolBodyStyles,
  symbolPinsFor,
  symbolUnitCount,
} from './symbol-library';

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface SymbolChooserState {
  recents: string[];
  favourites: string[];
}

export function normalizeSymbolChooserState(raw: unknown): SymbolChooserState {
  const source = (raw ?? {}) as Partial<SymbolChooserState>;
  const clean = (value: unknown, cap: number) =>
    Array.isArray(value)
      ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string'))].slice(
          0,
          cap,
        )
      : [];
  return { recents: clean(source.recents, 24), favourites: clean(source.favourites, 128) };
}

export function recordRecentSymbol(state: SymbolChooserState, libId: string): SymbolChooserState {
  return {
    ...state,
    recents: [libId, ...state.recents.filter((entry) => entry !== libId)].slice(0, 24),
  };
}

export function toggleFavouriteSymbol(
  state: SymbolChooserState,
  libId: string,
): SymbolChooserState {
  return {
    ...state,
    favourites: state.favourites.includes(libId)
      ? state.favourites.filter((entry) => entry !== libId)
      : [...state.favourites, libId],
  };
}

export interface ChooserEntry {
  def: SymbolDef;
  score: number;
  recent: boolean;
  favourite: boolean;
  unitCount: number;
  bodyStyles: Array<1 | 2>;
  pinCount: number;
}

/** Ranked chooser search: exact/prefix/name/keyword, favourites first on ties. */
export function chooserEntries(
  library: SymbolDef[],
  query: string,
  state: SymbolChooserState = { recents: [], favourites: [] },
): ChooserEntry[] {
  const q = fold(query.trim());
  const entries: ChooserEntry[] = [];
  for (const def of library) {
    let score = 0;
    if (q) {
      const libId = fold(def.libId);
      const name = fold(def.name);
      const haystack = fold(`${def.libId} ${def.description} ${def.keywords}`);
      if (libId === q || name === q) score = 100;
      else if (name.startsWith(q) || libId.startsWith(q)) score = 80;
      else if (name.includes(q)) score = 60;
      else if (q.split(/\s+/).every((word) => haystack.includes(word))) score = 40;
      else continue;
    }
    entries.push({
      def,
      score,
      recent: state.recents.includes(def.libId),
      favourite: state.favourites.includes(def.libId),
      unitCount: symbolUnitCount(def),
      bodyStyles: symbolBodyStyles(def),
      pinCount: symbolPinsFor(def, 1, 1).length,
    });
  }
  const recentRank = (entry: ChooserEntry) => {
    const index = state.recents.indexOf(entry.def.libId);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  return entries.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.favourite) - Number(a.favourite) ||
      recentRank(a) - recentRank(b) ||
      a.def.libId.localeCompare(b.def.libId),
  );
}

/** Unit suffix letter: 1→A … 26→Z, 27→AA. */
export function unitSuffix(unit: number): string {
  let value = Math.max(1, Math.floor(unit));
  let suffix = '';
  while (value > 0) {
    value--;
    suffix = String.fromCharCode(65 + (value % 26)) + suffix;
    value = Math.floor(value / 26);
  }
  return suffix;
}

/** Display reference with unit suffix for multi-unit packages (U1A). */
export function displayReference(
  schematic: Schematic,
  placed: PlacedSymbol,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
): string {
  const def =
    schematic.embeddedSymbols.find((entry) => entry.libId === placed.libId) ??
    library.find((entry) => entry.libId === placed.libId);
  if (!def || symbolUnitCount(def) <= 1 || placed.reference.startsWith('#'))
    return placed.reference;
  return `${placed.reference}${unitSuffix(placed.unit ?? 1)}`;
}

/** Units of a package reference not yet placed on the sheet. */
export function remainingUnits(schematic: Schematic, def: SymbolDef, reference: string): number[] {
  const placed = new Set(
    schematic.symbols
      .filter((symbol) => symbol.libId === def.libId && symbol.reference === reference)
      .map((symbol) => symbol.unit ?? 1),
  );
  return Array.from({ length: symbolUnitCount(def) }, (_, index) => index + 1).filter(
    (unit) => !placed.has(unit),
  );
}

export interface PlaceSymbolOptions {
  x: number;
  y: number;
  unit?: number | undefined;
  bodyStyle?: 1 | 2 | undefined;
  /** Existing package reference to place another unit of. */
  reference?: string | undefined;
  value?: string | undefined;
  angle?: number | undefined;
}

export function placeSymbolUnit(
  schematic: Schematic,
  def: SymbolDef,
  options: PlaceSymbolOptions,
): { schematic: Schematic; placed: PlacedSymbol; nextUnit: number | null } {
  const unitCount = symbolUnitCount(def);
  const unit = Math.min(unitCount, Math.max(1, Math.floor(options.unit ?? 1)));
  const bodyStyle = symbolBodyStyles(def).includes(options.bodyStyle ?? 1)
    ? (options.bodyStyle ?? 1)
    : 1;
  const reference =
    options.reference ??
    (def.referencePrefix.startsWith('#')
      ? `${def.referencePrefix}${schematic.symbols.filter((s) => s.libId === def.libId).length + 1}`
      : nextReference(schematic, def.referencePrefix));
  const placed: PlacedSymbol = {
    uuid: newUuid(),
    libId: def.libId,
    reference,
    value: options.value ?? def.name,
    footprint: def.footprint,
    x: options.x,
    y: options.y,
    angle: options.angle ?? 0,
    ...(def.datasheet ? { datasheet: def.datasheet } : {}),
    ...(unit > 1 ? { unit } : {}),
    ...(bodyStyle === 2 ? { bodyStyle } : {}),
  };
  const next = {
    ...schematic,
    symbols: [...schematic.symbols, placed],
    embeddedSymbols: schematic.embeddedSymbols.some((entry) => entry.libId === def.libId)
      ? schematic.embeddedSymbols
      : [...schematic.embeddedSymbols, def],
  };
  const remaining = remainingUnits(next, def, reference);
  return { schematic: next, placed, nextUnit: remaining[0] ?? null };
}

/**
 * Swap the unit assignment of two placed units. Both must be units of
 * the same package (same library symbol + reference); positions, fields
 * and body styles stay with the placement, only the unit changes.
 */
export function swapUnits(
  schematic: Schematic,
  uuidA: string,
  uuidB: string,
): { schematic: Schematic; swapped: boolean; message: string } {
  const a = schematic.symbols.find((symbol) => symbol.uuid === uuidA);
  const b = schematic.symbols.find((symbol) => symbol.uuid === uuidB);
  if (!a || !b) return { schematic, swapped: false, message: 'Select two placed units to swap.' };
  if (a.libId !== b.libId || a.reference !== b.reference)
    return {
      schematic,
      swapped: false,
      message: `${a.reference} and ${b.reference} are not units of one package.`,
    };
  if ((a.unit ?? 1) === (b.unit ?? 1))
    return { schematic, swapped: false, message: 'Both placements are the same unit.' };
  const withUnit = (symbol: PlacedSymbol, unit: number): PlacedSymbol => {
    const { unit: _old, ...rest } = symbol;
    return unit > 1 ? { ...rest, unit } : rest;
  };
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) =>
        symbol.uuid === uuidA
          ? withUnit(symbol, b.unit ?? 1)
          : symbol.uuid === uuidB
            ? withUnit(symbol, a.unit ?? 1)
            : symbol,
      ),
    },
    swapped: true,
    message: `Swapped ${a.reference}${unitSuffix(a.unit ?? 1)} and ${b.reference}${unitSuffix(b.unit ?? 1)}.`,
  };
}

/** Gate swap by package reference + unit numbers. */
export function swapGates(
  schematic: Schematic,
  reference: string,
  unitA: number,
  unitB: number,
): { schematic: Schematic; swapped: boolean; message: string } {
  const a = schematic.symbols.find(
    (symbol) => symbol.reference === reference && (symbol.unit ?? 1) === unitA,
  );
  const b = schematic.symbols.find(
    (symbol) => symbol.reference === reference && (symbol.unit ?? 1) === unitB,
  );
  if (!a || !b)
    return {
      schematic,
      swapped: false,
      message: `Units ${unitSuffix(unitA)} and ${unitSuffix(unitB)} of ${reference} must both be placed.`,
    };
  return swapUnits(schematic, a.uuid, b.uuid);
}

export interface PinTableRow {
  number: string;
  name: string;
  electricalType: string;
  graphicStyle: string;
  hidden: boolean;
  alternates: string[];
  x: number;
  y: number;
  net: string | null;
  noConnect: boolean;
}

/** Pin table for a placed symbol: definition data + compiled net per pin. */
export function pinTable(schematic: Schematic, uuid: string): PinTableRow[] {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return [];
  const def = symbolDefFor(schematic, placed.libId);
  if (!def) return [];
  const nets = compileNets(schematic);
  const sheetPins = new Map(placedPins(schematic, placed).map((pin) => [pin.number, pin]));
  const noConnects = new Set(
    schematic.noConnects.map((nc) => `${Math.round(nc.x * 1000)},${Math.round(nc.y * 1000)}`),
  );
  return symbolPinsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1).map((pin) => {
    const sheet = sheetPins.get(pin.number);
    const net = nets.find((candidate) =>
      candidate.pins.some(
        (entry) => entry.reference === placed.reference && entry.pin === pin.number,
      ),
    );
    return {
      number: pin.number,
      name: pin.name,
      electricalType: pin.electricalType,
      graphicStyle: pin.graphicStyle ?? 'line',
      hidden: pin.hidden ?? false,
      alternates: pin.alternates ?? [],
      x: sheet?.x ?? placed.x,
      y: sheet?.y ?? placed.y,
      net: net && (net.pins.length > 1 || net.labels.length > 0) ? net.name : null,
      noConnect: sheet
        ? noConnects.has(`${Math.round(sheet.x * 1000)},${Math.round(sheet.y * 1000)}`)
        : false,
    };
  });
}

export type FieldMergeMode = 'keep' | 'library' | 'reset';

function mergedFields(
  placed: PlacedSymbol,
  def: SymbolDef,
  mode: FieldMergeMode,
): Pick<PlacedSymbol, 'value' | 'footprint' | 'datasheet' | 'fields'> {
  if (mode === 'reset')
    return {
      value: def.name,
      footprint: def.footprint,
      ...(def.datasheet ? { datasheet: def.datasheet } : {}),
    };
  if (mode === 'library')
    return {
      value: def.name,
      footprint: def.footprint || placed.footprint,
      ...(def.datasheet
        ? { datasheet: def.datasheet }
        : placed.datasheet
          ? { datasheet: placed.datasheet }
          : {}),
      ...(placed.fields?.length ? { fields: placed.fields } : {}),
    };
  return {
    value: placed.value,
    footprint: placed.footprint || def.footprint,
    ...(placed.datasheet
      ? { datasheet: placed.datasheet }
      : def.datasheet
        ? { datasheet: def.datasheet }
        : {}),
    ...(placed.fields?.length ? { fields: placed.fields } : {}),
  };
}

/**
 * Change the library symbol of a placement, keeping reference,
 * position, orientation, unit (clamped), body style (clamped) and
 * flags; fields merge per mode.
 */
export function changeSymbol(
  schematic: Schematic,
  uuid: string,
  def: SymbolDef,
  mode: FieldMergeMode = 'keep',
): { schematic: Schematic; changed: boolean; message: string } {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return { schematic, changed: false, message: 'Symbol not found.' };
  const unit = Math.min(placed.unit ?? 1, symbolUnitCount(def));
  const bodyStyle = symbolBodyStyles(def).includes(placed.bodyStyle ?? 1)
    ? (placed.bodyStyle ?? 1)
    : 1;
  const { unit: _unit, bodyStyle: _body, datasheet: _ds, fields: _fields, ...rest } = placed;
  const next: PlacedSymbol = {
    ...rest,
    libId: def.libId,
    ...mergedFields(placed, def, mode),
    ...(unit > 1 ? { unit } : {}),
    ...(bodyStyle === 2 ? { bodyStyle } : {}),
  };
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) => (symbol.uuid === uuid ? next : symbol)),
      embeddedSymbols: [
        ...schematic.embeddedSymbols.filter((entry) => entry.libId !== def.libId),
        def,
      ],
    },
    changed: true,
    message: `Changed ${placed.reference} to ${def.libId}.`,
  };
}

const defFingerprint = (def: SymbolDef) =>
  JSON.stringify({
    referencePrefix: def.referencePrefix,
    description: def.description,
    keywords: def.keywords,
    footprint: def.footprint,
    datasheet: def.datasheet ?? '',
    pins: def.pins,
    graphics: def.graphics,
  });

export interface SymbolLinkStatus {
  uuid: string;
  reference: string;
  libId: string;
  status: 'current' | 'changed' | 'missing' | 'embedded-only';
}

/** Library link status per placed symbol vs the supplied library. */
export function symbolLinkStatus(
  schematic: Schematic,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
): SymbolLinkStatus[] {
  return schematic.symbols.map((placed) => {
    const embedded = schematic.embeddedSymbols.find((entry) => entry.libId === placed.libId);
    const current = library.find((entry) => entry.libId === placed.libId);
    const status: SymbolLinkStatus['status'] = !current
      ? embedded
        ? 'embedded-only'
        : 'missing'
      : embedded && defFingerprint(embedded) !== defFingerprint(current)
        ? 'changed'
        : 'current';
    return { uuid: placed.uuid, reference: placed.reference, libId: placed.libId, status };
  });
}

/**
 * Update embedded definitions (and optionally fields) from the library,
 * for one placement or every symbol. Missing library symbols are
 * reported, never dropped.
 */
export function updateSymbolsFromLibrary(
  schematic: Schematic,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
  options: { uuid?: string | undefined; mode?: FieldMergeMode | undefined } = {},
): {
  schematic: Schematic;
  updated: string[];
  unchanged: string[];
  missing: string[];
} {
  const mode = options.mode ?? 'keep';
  const targets = schematic.symbols.filter(
    (symbol) => !options.uuid || symbol.uuid === options.uuid,
  );
  const updated: string[] = [];
  const unchanged: string[] = [];
  const missing: string[] = [];
  let next = schematic;
  for (const placed of targets) {
    const def = library.find((entry) => entry.libId === placed.libId);
    if (!def) {
      missing.push(placed.libId);
      continue;
    }
    const embedded = next.embeddedSymbols.find((entry) => entry.libId === def.libId);
    const fieldsDiffer =
      mode !== 'keep' &&
      JSON.stringify(mergedFields(placed, def, mode)) !==
        JSON.stringify({
          value: placed.value,
          footprint: placed.footprint,
          ...(placed.datasheet ? { datasheet: placed.datasheet } : {}),
          ...(placed.fields?.length ? { fields: placed.fields } : {}),
        });
    if (embedded && defFingerprint(embedded) === defFingerprint(def) && !fieldsDiffer) {
      unchanged.push(placed.libId);
      continue;
    }
    next = changeSymbol(next, placed.uuid, def, mode).schematic;
    updated.push(placed.libId);
  }
  return {
    schematic: next,
    updated: [...new Set(updated)],
    unchanged: [...new Set(unchanged)],
    missing: [...new Set(missing)],
  };
}

export interface SymbolProperties {
  uuid: string;
  libId: string;
  reference: string;
  value: string;
  footprint: string;
  datasheet: string;
  x: number;
  y: number;
  angle: number;
  mirror: 'x' | 'y' | null;
  unit: number;
  unitCount: number;
  bodyStyle: 1 | 2;
  bodyStyles: Array<1 | 2>;
  dnp: boolean;
  inBom: boolean;
  onBoard: boolean;
  excludeFromSim: boolean;
  fields: SymbolField[];
}

export function symbolProperties(
  schematic: Schematic,
  uuid: string,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
): SymbolProperties | null {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return null;
  const def =
    schematic.embeddedSymbols.find((entry) => entry.libId === placed.libId) ??
    library.find((entry) => entry.libId === placed.libId);
  return {
    uuid: placed.uuid,
    libId: placed.libId,
    reference: placed.reference,
    value: placed.value,
    footprint: placed.footprint,
    datasheet: placed.datasheet ?? '',
    x: placed.x,
    y: placed.y,
    angle: placed.angle,
    mirror: placed.mirror ?? null,
    unit: placed.unit ?? 1,
    unitCount: def ? symbolUnitCount(def) : 1,
    bodyStyle: placed.bodyStyle ?? 1,
    bodyStyles: def ? symbolBodyStyles(def) : [1],
    dnp: placed.dnp ?? false,
    inBom: placed.inBom ?? true,
    onBoard: placed.onBoard ?? true,
    excludeFromSim: placed.excludeFromSim ?? false,
    fields: placed.fields ?? [],
  };
}

/** Apply the properties-dialog contract with validation. */
export function applySymbolProperties(
  schematic: Schematic,
  uuid: string,
  properties: Omit<SymbolProperties, 'uuid' | 'libId' | 'unitCount' | 'bodyStyles'>,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
): { schematic: Schematic; applied: boolean; message: string } {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return { schematic, applied: false, message: 'Symbol not found.' };
  const reference = properties.reference.trim();
  if (!reference) return { schematic, applied: false, message: 'Reference must not be empty.' };
  const def =
    schematic.embeddedSymbols.find((entry) => entry.libId === placed.libId) ??
    library.find((entry) => entry.libId === placed.libId);
  const unitCount = def ? symbolUnitCount(def) : 1;
  const unit = Math.min(unitCount, Math.max(1, Math.floor(properties.unit) || 1));
  const bodyStyle =
    def && symbolBodyStyles(def).includes(properties.bodyStyle) ? properties.bodyStyle : 1;
  const fields: SymbolField[] = [];
  const seenFields = new Set<string>();
  for (const field of properties.fields) {
    const name = field.name.trim();
    if (!name || seenFields.has(name.toLowerCase())) continue;
    seenFields.add(name.toLowerCase());
    fields.push({ name, value: field.value, visible: field.visible });
  }
  const candidate: PlacedSymbol = {
    uuid: placed.uuid,
    libId: placed.libId,
    reference,
    value: properties.value,
    footprint: properties.footprint.trim(),
    x: Number.isFinite(properties.x) ? properties.x : placed.x,
    y: Number.isFinite(properties.y) ? properties.y : placed.y,
    angle: (((Math.round(properties.angle / 90) * 90) % 360) + 360) % 360,
    ...(properties.mirror ? { mirror: properties.mirror } : {}),
    ...(properties.datasheet.trim() ? { datasheet: properties.datasheet.trim() } : {}),
    ...(fields.length ? { fields } : {}),
    ...(unit > 1 ? { unit } : {}),
    ...(bodyStyle === 2 ? { bodyStyle } : {}),
    ...(properties.dnp ? { dnp: true } : {}),
    ...(properties.inBom ? {} : { inBom: false }),
    ...(properties.onBoard ? {} : { onBoard: false }),
    ...(properties.excludeFromSim ? { excludeFromSim: true } : {}),
  };
  const next: Schematic = {
    ...schematic,
    symbols: schematic.symbols.map((symbol) => (symbol.uuid === uuid ? candidate : symbol)),
  };
  if (duplicateReferences(next).includes(reference))
    return {
      schematic,
      applied: false,
      message: `Reference ${reference} is already used by another package.`,
    };
  return { schematic: next, applied: true, message: `Updated ${reference}.` };
}
