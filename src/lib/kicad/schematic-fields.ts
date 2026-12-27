/**
 * Schematic fields, BOM and assembly variants (slice 22, parity §2
 * "Fields, BOM, and variants" + symbol flags/fields): the fields-table
 * model over placed symbols, bulk/regex field editing, grouping rules,
 * BOM presets with DNP handling, named variants with per-reference
 * DNP/value/footprint/field overrides, and supplier/datasheet links.
 * Pure functions over the schematic model; the panel and the
 * `kicad.schematic.*` procedures share this engine, so agents get the
 * identical behaviour through MCP.
 */
import type { PlacedSymbol, Schematic, SymbolField } from './schematic';

export const STANDARD_FIELD_NAMES = ['Reference', 'Value', 'Footprint', 'Datasheet'] as const;

/** Well-known procurement fields, in BOM column order. */
export const PROCUREMENT_FIELDS = [
  'MPN',
  'Manufacturer',
  'Supplier',
  'Supplier Part',
  'LCSC',
  'DigiKey',
  'Mouser',
] as const;

const isStandard = (name: string) =>
  STANDARD_FIELD_NAMES.some((standard) => standard.toLowerCase() === name.toLowerCase());

/** Field value by name (standard fields + custom, case-insensitive). */
export function symbolFieldValue(symbol: PlacedSymbol, name: string): string {
  switch (name.toLowerCase()) {
    case 'reference':
      return symbol.reference;
    case 'value':
      return symbol.value;
    case 'footprint':
      return symbol.footprint;
    case 'datasheet':
      return symbol.datasheet ?? '';
    default:
      return (
        symbol.fields?.find((field) => field.name.toLowerCase() === name.toLowerCase())?.value ?? ''
      );
  }
}

/** Set a field on a copy of the symbol; empty custom values remove the field. */
export function withSymbolField(symbol: PlacedSymbol, name: string, value: string): PlacedSymbol {
  switch (name.toLowerCase()) {
    case 'reference':
      return { ...symbol, reference: value };
    case 'value':
      return { ...symbol, value };
    case 'footprint':
      return { ...symbol, footprint: value };
    case 'datasheet': {
      const next = { ...symbol };
      if (value && value !== '~') next.datasheet = value;
      else delete next.datasheet;
      return next;
    }
    default: {
      const fields = (symbol.fields ?? []).filter(
        (field) => field.name.toLowerCase() !== name.toLowerCase(),
      );
      if (value) {
        const existing = symbol.fields?.find(
          (field) => field.name.toLowerCase() === name.toLowerCase(),
        );
        fields.push({ name: existing?.name ?? name, value, visible: existing?.visible ?? false });
      }
      const next = { ...symbol };
      if (fields.length) next.fields = fields;
      else delete next.fields;
      return next;
    }
  }
}

/** Every field name in use: standard four, then custom in first-seen order. */
export function schematicFieldNames(schematic: Schematic): string[] {
  const names = [...STANDARD_FIELD_NAMES] as string[];
  for (const symbol of schematic.symbols) {
    for (const field of symbol.fields ?? []) {
      if (!names.some((name) => name.toLowerCase() === field.name.toLowerCase())) {
        names.push(field.name);
      }
    }
  }
  return names;
}

export interface FieldsTableRow {
  uuid: string;
  reference: string;
  libId: string;
  values: Record<string, string>;
  dnp: boolean;
  inBom: boolean;
  onBoard: boolean;
  excludeFromSim: boolean;
}

/** Spreadsheet model: one row per symbol (power symbols included, flagged by `#`). */
export function fieldsTable(schematic: Schematic): { columns: string[]; rows: FieldsTableRow[] } {
  const columns = schematicFieldNames(schematic);
  const rows = schematic.symbols.map((symbol) => ({
    uuid: symbol.uuid,
    reference: symbol.reference,
    libId: symbol.libId,
    values: Object.fromEntries(columns.map((column) => [column, symbolFieldValue(symbol, column)])),
    dnp: symbol.dnp ?? false,
    inBom: symbol.inBom !== false,
    onBoard: symbol.onBoard !== false,
    excludeFromSim: symbol.excludeFromSim ?? false,
  }));
  rows.sort((a, b) => a.reference.localeCompare(b.reference, undefined, { numeric: true }));
  return { columns, rows };
}

export interface FieldEdit {
  field: string;
  /** Literal new value, or replacement template when `find` is set ($1, $&). */
  value: string;
  /** Regex to match inside the current value; absent means set literally. */
  find?: string | undefined;
  /** Restrict to these references; absent means every symbol with the field scope. */
  references?: string[] | undefined;
  /** Only edit symbols whose grouping key matches (see groupSymbols). */
  onlyWhere?: { field: string; value: string } | undefined;
}

export interface FieldChange {
  reference: string;
  field: string;
  from: string;
  to: string;
}

/** Bulk field edit incl. regex replace; returns the new schematic + change list. */
export function bulkEditFields(
  schematic: Schematic,
  edits: FieldEdit[],
): { schematic: Schematic; changes: FieldChange[] } {
  const changes: FieldChange[] = [];
  let symbols = schematic.symbols;
  for (const edit of edits) {
    if (!edit.field.trim()) throw new Error('Field name is empty');
    const pattern = edit.find ? new RegExp(edit.find, 'g') : undefined;
    symbols = symbols.map((symbol) => {
      if (edit.references && !edit.references.includes(symbol.reference)) return symbol;
      if (
        edit.onlyWhere &&
        symbolFieldValue(symbol, edit.onlyWhere.field) !== edit.onlyWhere.value
      ) {
        return symbol;
      }
      const from = symbolFieldValue(symbol, edit.field);
      const to = pattern ? from.replace(pattern, edit.value) : edit.value;
      if (to === from) return symbol;
      changes.push({ reference: symbol.reference, field: edit.field, from, to });
      return withSymbolField(symbol, edit.field, to);
    });
  }
  return { schematic: { ...schematic, symbols }, changes };
}

export interface SymbolGroup {
  key: string;
  values: Record<string, string>;
  references: string[];
  quantity: number;
}

/**
 * Group symbols by field values (default Value+Footprint, KiCad's BOM
 * grouping). Power/`#` symbols and in_bom=no symbols are excluded.
 */
export function groupSymbols(
  schematic: Schematic,
  groupBy: string[] = ['Value', 'Footprint'],
): SymbolGroup[] {
  const groups = new Map<string, SymbolGroup>();
  for (const symbol of schematic.symbols) {
    if (symbol.reference.startsWith('#') || symbol.inBom === false) continue;
    const values = Object.fromEntries(
      groupBy.map((field) => [field, symbolFieldValue(symbol, field)]),
    );
    const key = groupBy.map((field) => values[field]).join('\0');
    const group = groups.get(key) ?? { key, values, references: [], quantity: 0 };
    group.references.push(symbol.reference);
    group.quantity = group.references.length;
    groups.set(key, group);
  }
  const sorted = [...groups.values()];
  for (const group of sorted) {
    group.references.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }
  sorted.sort((a, b) =>
    (a.references[0] ?? '').localeCompare(b.references[0] ?? '', undefined, { numeric: true }),
  );
  return sorted;
}

// --- Assembly variants ---------------------------------------------------

export interface VariantOverride {
  dnp?: boolean;
  value?: string;
  footprint?: string;
  fields?: Record<string, string>;
}

export interface AssemblyVariant {
  name: string;
  description?: string | undefined;
  overrides: Record<string, VariantOverride>;
}

/** Junk-tolerant variant list normalisation (panel persistence + API input). */
export function normalizeVariants(input: unknown): AssemblyVariant[] {
  if (!Array.isArray(input)) return [];
  const variants: AssemblyVariant[] = [];
  const seen = new Set<string>();
  for (const entry of input.slice(0, 64)) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name.trim().slice(0, 80) : '';
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const overrides: Record<string, VariantOverride> = {};
    if (record.overrides && typeof record.overrides === 'object') {
      for (const [reference, raw] of Object.entries(
        record.overrides as Record<string, unknown>,
      ).slice(0, 10000)) {
        if (!raw || typeof raw !== 'object') continue;
        const source = raw as Record<string, unknown>;
        const override: VariantOverride = {};
        if (typeof source.dnp === 'boolean') override.dnp = source.dnp;
        if (typeof source.value === 'string') override.value = source.value.slice(0, 200);
        if (typeof source.footprint === 'string') {
          override.footprint = source.footprint.slice(0, 300);
        }
        if (source.fields && typeof source.fields === 'object') {
          const fields: Record<string, string> = {};
          for (const [field, value] of Object.entries(
            source.fields as Record<string, unknown>,
          ).slice(0, 64)) {
            if (typeof value === 'string' && !isStandard(field)) {
              fields[field.slice(0, 80)] = value.slice(0, 500);
            }
          }
          if (Object.keys(fields).length) override.fields = fields;
        }
        if (Object.keys(override).length) overrides[reference.slice(0, 64)] = override;
      }
    }
    variants.push({
      name,
      ...(typeof record.description === 'string' && record.description
        ? { description: record.description.slice(0, 500) }
        : {}),
      overrides,
    });
  }
  return variants;
}

/** Overrides naming references the schematic does not have (typo guard). */
export function variantUnknownReferences(schematic: Schematic, variant: AssemblyVariant): string[] {
  const known = new Set(schematic.symbols.map((symbol) => symbol.reference));
  return Object.keys(variant.overrides).filter((reference) => !known.has(reference));
}

/** Effective schematic for a variant: overrides applied, base untouched. */
export function applyVariant(schematic: Schematic, variant: AssemblyVariant): Schematic {
  const symbols = schematic.symbols.map((symbol) => {
    const override = variant.overrides[symbol.reference];
    if (!override) return symbol;
    let next: PlacedSymbol = { ...symbol };
    if (override.dnp !== undefined) {
      if (override.dnp) next.dnp = true;
      else delete next.dnp;
    }
    if (override.value !== undefined) next.value = override.value;
    if (override.footprint !== undefined) next.footprint = override.footprint;
    for (const [field, value] of Object.entries(override.fields ?? {})) {
      next = withSymbolField(next, field, value);
    }
    return next;
  });
  return { ...schematic, symbols };
}

/** References not populated in the effective (variant-applied) schematic. */
export function dnpReferences(schematic: Schematic): string[] {
  return schematic.symbols
    .filter((symbol) => symbol.dnp && !symbol.reference.startsWith('#'))
    .map((symbol) => symbol.reference)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export interface VariantSummary {
  name: string;
  populated: number;
  dnp: string[];
  changedValues: Array<{ reference: string; from: string; to: string }>;
  unknownReferences: string[];
}

export function variantSummary(schematic: Schematic, variant: AssemblyVariant): VariantSummary {
  const effective = applyVariant(schematic, variant);
  const changedValues: VariantSummary['changedValues'] = [];
  for (const symbol of effective.symbols) {
    const base = schematic.symbols.find((candidate) => candidate.uuid === symbol.uuid);
    if (base && base.value !== symbol.value) {
      changedValues.push({ reference: symbol.reference, from: base.value, to: symbol.value });
    }
  }
  const dnp = dnpReferences(effective);
  return {
    name: variant.name,
    populated: effective.symbols.filter(
      (symbol) => !symbol.reference.startsWith('#') && !symbol.dnp && symbol.inBom !== false,
    ).length,
    dnp,
    changedValues,
    unknownReferences: variantUnknownReferences(schematic, variant),
  };
}

// --- BOM presets ---------------------------------------------------------

export type BomPresetId = 'kicad' | 'jlcpcb' | 'pcbway' | 'assembly' | 'procurement';

export interface BomPreset {
  id: BomPresetId;
  label: string;
  columns: string[];
  /** DNP parts: omitted, or kept with a DNP marker column value. */
  dnp: 'omit' | 'mark';
}

export const BOM_PRESETS: BomPreset[] = [
  {
    id: 'kicad',
    label: 'KiCad grouped BOM',
    columns: ['References', 'Value', 'Footprint', 'Quantity', 'Datasheet'],
    dnp: 'omit',
  },
  {
    id: 'jlcpcb',
    label: 'JLCPCB SMT BOM',
    columns: ['Comment', 'Designator', 'Footprint', 'LCSC Part #'],
    dnp: 'omit',
  },
  {
    id: 'pcbway',
    label: 'PCBWay assembly BOM',
    columns: [
      'Item',
      'Designator',
      'Quantity',
      'Manufacturer',
      'MPN',
      'Value',
      'Footprint',
      'Type',
    ],
    dnp: 'mark',
  },
  {
    id: 'assembly',
    label: 'Assembly house (generic)',
    columns: ['References', 'Quantity', 'Value', 'Footprint', 'MPN', 'Manufacturer', 'DNP'],
    dnp: 'mark',
  },
  {
    id: 'procurement',
    label: 'Procurement (all fields)',
    columns: [
      'References',
      'Quantity',
      'Value',
      'Footprint',
      'MPN',
      'Manufacturer',
      'Supplier',
      'Supplier Part',
      'Datasheet',
      'DNP',
    ],
    dnp: 'mark',
  },
];

export interface BomRow {
  references: string[];
  quantity: number;
  values: Record<string, string>;
  dnp: boolean;
}

export interface BomOptions {
  preset?: BomPresetId | undefined;
  variant?: AssemblyVariant | undefined;
  /** Extra fields folded into the grouping key (e.g. ['MPN']). */
  groupByFields?: string[];
  format?: 'csv' | 'tsv';
}

/**
 * Variant-aware grouped BOM rows. Grouping key is Value+Footprint plus
 * any procurement identity present (MPN/LCSC/Supplier Part) so distinct
 * orderable parts never merge; DNP follows the preset (omit or mark).
 */
export function bomRows(
  schematic: Schematic,
  options: BomOptions = {},
): { preset: BomPreset; rows: BomRow[]; dnp: string[] } {
  const preset =
    BOM_PRESETS.find((candidate) => candidate.id === options.preset) ?? BOM_PRESETS[0]!;
  const effective = options.variant ? applyVariant(schematic, options.variant) : schematic;
  const identityFields = ['MPN', 'LCSC', 'Supplier Part', ...(options.groupByFields ?? [])];
  const groups = new Map<string, BomRow & { symbols: PlacedSymbol[] }>();
  for (const symbol of effective.symbols) {
    if (symbol.reference.startsWith('#') || symbol.inBom === false) continue;
    const dnp = symbol.dnp ?? false;
    if (dnp && preset.dnp === 'omit') continue;
    const key = [
      symbol.value,
      symbol.footprint,
      dnp ? 'dnp' : 'pop',
      ...identityFields.map((field) => symbolFieldValue(symbol, field)),
    ].join('\0');
    const group = groups.get(key) ?? {
      references: [],
      quantity: 0,
      values: {},
      dnp,
      symbols: [],
    };
    group.references.push(symbol.reference);
    group.symbols.push(symbol);
    group.quantity = group.references.length;
    groups.set(key, group);
  }
  const rows = [...groups.values()]
    .map((group) => {
      group.references.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const first = group.symbols[0]!;
      const values: Record<string, string> = {
        References: group.references.join(', '),
        Designator: group.references.join(','),
        Comment: first.value,
        Value: first.value,
        Footprint: first.footprint,
        Quantity: String(group.quantity),
        Datasheet: first.datasheet ?? '',
        DNP: group.dnp ? 'DNP' : '',
        Type: group.dnp ? 'DNP' : 'SMD',
        'LCSC Part #': symbolFieldValue(first, 'LCSC'),
      };
      for (const field of [...PROCUREMENT_FIELDS, ...(options.groupByFields ?? [])]) {
        values[field] = symbolFieldValue(first, field);
      }
      return { references: group.references, quantity: group.quantity, values, dnp: group.dnp };
    })
    .sort((a, b) =>
      (a.references[0] ?? '').localeCompare(b.references[0] ?? '', undefined, { numeric: true }),
    );
  rows.forEach((row, index) => {
    row.values.Item = String(index + 1);
  });
  return { preset, rows, dnp: dnpReferences(effective) };
}

const csvCell = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/** BOM file (CSV/TSV) for a preset, variant-aware. */
export function variantBomFile(
  schematic: Schematic,
  options: BomOptions = {},
): { filename: string; content: string; rows: BomRow[]; dnp: string[] } {
  const { preset, rows, dnp } = bomRows(schematic, options);
  const delimiter = options.format === 'tsv' ? '\t' : ',';
  const escapeCell = options.format === 'tsv' ? (value: string) => value : csvCell;
  const lines = [
    preset.columns.join(delimiter),
    ...rows.map((row) =>
      preset.columns.map((column) => escapeCell(row.values[column] ?? '')).join(delimiter),
    ),
  ];
  const suffix = options.variant ? `-${options.variant.name.replaceAll(/[^\w-]+/g, '_')}` : '';
  return {
    filename: `bom-${preset.id}${suffix}.${options.format === 'tsv' ? 'tsv' : 'csv'}`,
    content: `${lines.join('\n')}\n`,
    rows,
    dnp,
  };
}

// --- Supplier / datasheet links -------------------------------------------

export interface SupplierLink {
  label: string;
  url: string;
}

/** Datasheet + supplier search links from MPN/supplier fields (search hooks). */
export function supplierLinks(symbol: PlacedSymbol): SupplierLink[] {
  const links: SupplierLink[] = [];
  const datasheet = symbol.datasheet?.trim();
  if (datasheet && /^https?:\/\//i.test(datasheet)) {
    links.push({ label: 'Datasheet', url: datasheet });
  }
  const mpn = symbolFieldValue(symbol, 'MPN').trim();
  const lcsc = symbolFieldValue(symbol, 'LCSC').trim();
  if (mpn) {
    const query = encodeURIComponent(mpn);
    links.push(
      {
        label: `DigiKey: ${mpn}`,
        url: `https://www.digikey.com/en/products/result?keywords=${query}`,
      },
      { label: `Mouser: ${mpn}`, url: `https://www.mouser.com/Search/Refine?Keyword=${query}` },
      { label: `LCSC: ${mpn}`, url: `https://www.lcsc.com/search?q=${query}` },
    );
  }
  if (lcsc && lcsc !== mpn) {
    links.push({
      label: `LCSC part ${lcsc}`,
      url: `https://www.lcsc.com/search?q=${encodeURIComponent(lcsc)}`,
    });
  }
  return links;
}

/** Reorder/add/remove custom fields on a symbol (fields-table row editor). */
export function setSymbolFields(symbol: PlacedSymbol, fields: SymbolField[]): PlacedSymbol {
  const cleaned: SymbolField[] = [];
  const seen = new Set<string>();
  for (const field of fields) {
    const name = field.name.trim();
    if (!name || isStandard(name) || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    cleaned.push({ name, value: field.value, visible: field.visible });
  }
  const next = { ...symbol };
  if (cleaned.length) next.fields = cleaned;
  else delete next.fields;
  return next;
}
