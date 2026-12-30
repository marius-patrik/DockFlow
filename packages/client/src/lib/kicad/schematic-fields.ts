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

export interface SymbolGroup {
  key: string;
  values: Record<string, string>;
  references: string[];
  quantity: number;
}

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

export interface VariantSummary {
  name: string;
  populated: number;
  dnp: string[];
  changedValues: Array<{ reference: string; from: string; to: string }>;
  unknownReferences: string[];
}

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

export interface SupplierLink {
  label: string;
  url: string;
}
