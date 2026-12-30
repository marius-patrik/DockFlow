import { describe, expect, test } from 'bun:test';
import { applyVariant } from '../../../packages/client/src/lib/kicad/apply-variant';
import { bomRows } from '../../../packages/client/src/lib/kicad/bom-rows';
import { bulkEditFields } from '../../../packages/client/src/lib/kicad/bulk-edit-fields';
import { dnpReferences } from '../../../packages/client/src/lib/kicad/dnp-references';
import { fieldsTable } from '../../../packages/client/src/lib/kicad/fields-table';
import { groupSymbols } from '../../../packages/client/src/lib/kicad/group-symbols';
import { normalizeVariants } from '../../../packages/client/src/lib/kicad/normalize-variants';
import {
  emptySchematic,
  newUuid,
  parseSchematic,
  type Schematic,
  serializeSchematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import { supplierLinks } from '../../../packages/client/src/lib/kicad/supplier-links';
import { variantBomFile } from '../../../packages/client/src/lib/kicad/variant-bom-file';
import { variantSummary } from '../../../packages/client/src/lib/kicad/variant-summary';

function board(): Schematic {
  const schematic = emptySchematic();
  const place = (
    reference: string,
    value: string,
    extra: Partial<Schematic['symbols'][number]> = {},
  ) => ({
    uuid: newUuid(),
    libId: 'Device:R',
    reference,
    value,
    footprint: 'Resistor_SMD:R_0603',
    x: 50,
    y: 50,
    angle: 0,
    ...extra,
  });
  schematic.symbols.push(
    place('R1', '10k', {
      datasheet: 'https://example.com/r.pdf',
      fields: [
        { name: 'MPN', value: 'RC0603FR-0710KL', visible: false },
        { name: 'LCSC', value: 'C25804', visible: false },
        { name: 'Tolerance', value: '1%', visible: true },
      ],
    }),
    place('R2', '10k', {
      fields: [
        { name: 'MPN', value: 'RC0603FR-0710KL', visible: false },
        { name: 'LCSC', value: 'C25804', visible: false },
      ],
    }),
    place('R3', '10k', { dnp: true }),
    place('R4', '4k7', { inBom: false }),
    place('#PWR1', 'VCC'),
    place('C1', '100n', { footprint: 'Capacitor_SMD:C_0603' }),
  );
  return schematic;
}

describe('symbol fields and flags round-trip', () => {
  test('custom fields, datasheet, unit and flags survive serialize/parse', () => {
    const schematic = board();
    schematic.symbols[0]!.unit = 2;
    schematic.symbols[0]!.excludeFromSim = true;
    schematic.symbols[1]!.onBoard = false;
    const parsed = parseSchematic(serializeSchematic(schematic));
    const r1 = parsed.symbols.find((s) => s.reference === 'R1')!;
    expect(r1.datasheet).toBe('https://example.com/r.pdf');
    expect(r1.unit).toBe(2);
    expect(r1.excludeFromSim).toBe(true);
    expect(r1.fields).toEqual([
      { name: 'MPN', value: 'RC0603FR-0710KL', visible: false },
      { name: 'LCSC', value: 'C25804', visible: false },
      { name: 'Tolerance', value: '1%', visible: true },
    ]);
    expect(parsed.symbols.find((s) => s.reference === 'R3')!.dnp).toBe(true);
    expect(parsed.symbols.find((s) => s.reference === 'R4')!.inBom).toBe(false);
    expect(parsed.symbols.find((s) => s.reference === 'R2')!.onBoard).toBe(false);
  });
});

describe('fields table and bulk edit', () => {
  test('table columns include custom fields, rows carry flags', () => {
    const { columns, rows } = fieldsTable(board());
    expect(columns).toEqual([
      'Reference',
      'Value',
      'Footprint',
      'Datasheet',
      'MPN',
      'LCSC',
      'Tolerance',
    ]);
    expect(rows.find((row) => row.reference === 'R3')!.dnp).toBe(true);
    expect(rows.find((row) => row.reference === 'R1')!.values.MPN).toBe('RC0603FR-0710KL');
  });

  test('bulk set, regex replace and onlyWhere scoping', () => {
    const set = bulkEditFields(board(), [
      { field: 'Manufacturer', value: 'Yageo', references: ['R1', 'R2'] },
    ]);
    expect(set.changes).toHaveLength(2);
    const regex = bulkEditFields(set.schematic, [
      {
        field: 'Value',
        find: '^(\\d+)k$',
        value: '$1kΩ',
        onlyWhere: { field: 'Value', value: '10k' },
      },
    ]);
    expect(regex.changes.map((c) => c.reference)).toEqual(['R1', 'R2', 'R3']);
    expect(regex.schematic.symbols.find((s) => s.reference === 'C1')!.value).toBe('100n');
    expect(() => bulkEditFields(board(), [{ field: 'Value', find: '(', value: 'x' }])).toThrow();
  });

  test('grouping excludes power and in_bom=no, groups by value/footprint', () => {
    const groups = groupSymbols(board());
    expect(groups.map((g) => [g.values.Value, g.references])).toEqual([
      ['100n', ['C1']],
      ['10k', ['R1', 'R2', 'R3']],
    ]);
  });
});

describe('variants', () => {
  const variant = {
    name: 'Lite',
    overrides: {
      R1: { value: '1k' },
      R2: { dnp: true },
      R3: { dnp: false },
      R9: { dnp: true },
    },
  };

  test('normalize drops junk, duplicates and standard-field overrides', () => {
    const variants = normalizeVariants([
      variant,
      { name: 'lite', overrides: {} },
      { name: '', overrides: {} },
      'junk',
      { name: 'Pro', overrides: { R1: { fields: { Value: 'x', MPN: 'Y' } } } },
    ]);
    expect(variants.map((v) => v.name)).toEqual(['Lite', 'Pro']);
    expect(variants[1]!.overrides.R1!.fields).toEqual({ MPN: 'Y' });
  });

  test('apply + summary: value change, DNP flip both ways, unknown refs', () => {
    const schematic = board();
    const effective = applyVariant(schematic, variant);
    expect(effective.symbols.find((s) => s.reference === 'R1')!.value).toBe('1k');
    expect(schematic.symbols.find((s) => s.reference === 'R1')!.value).toBe('10k');
    expect(dnpReferences(effective)).toEqual(['R2']);
    const summary = variantSummary(schematic, variant);
    expect(summary.changedValues).toEqual([{ reference: 'R1', from: '10k', to: '1k' }]);
    expect(summary.unknownReferences).toEqual(['R9']);
    expect(summary.populated).toBe(3);
  });
});

describe('BOM presets', () => {
  test('kicad preset omits DNP/in_bom, identity fields keep parts separate', () => {
    const { rows, dnp } = bomRows(board(), { preset: 'kicad' });
    expect(dnp).toEqual(['R3']);
    expect(rows.map((row) => row.references)).toEqual([['C1'], ['R1', 'R2']]);
    expect(rows[1]!.values.Datasheet).toBe('https://example.com/r.pdf');
  });

  test('jlcpcb preset emits LCSC column; assembly preset marks DNP', () => {
    const jlc = variantBomFile(board(), { preset: 'jlcpcb' });
    expect(jlc.filename).toBe('bom-jlcpcb.csv');
    expect(jlc.content).toContain('Comment,Designator,Footprint,LCSC Part #');
    expect(jlc.content).toContain('10k,"R1,R2",Resistor_SMD:R_0603,C25804');
    const assembly = bomRows(board(), { preset: 'assembly' });
    expect(assembly.rows.find((row) => row.dnp)!.references).toEqual(['R3']);
  });

  test('variant BOM reflects overrides and names the file', () => {
    const file = variantBomFile(board(), {
      preset: 'kicad',
      variant: { name: 'Lite v2', overrides: { R1: { value: '1k' }, R3: { dnp: false } } },
    });
    expect(file.filename).toBe('bom-kicad-Lite_v2.csv');
    expect(file.content).toContain('1k');
    // R3 is populated again; MPN identity keeps it separate from R2.
    expect(file.rows.map((row) => row.references)).toEqual([['C1'], ['R1'], ['R2'], ['R3']]);
    expect(file.dnp).toEqual([]);
  });

  test('supplier links from datasheet + MPN + LCSC', () => {
    const links = supplierLinks(board().symbols[0]!);
    expect(links.map((link) => link.label)).toEqual([
      'Datasheet',
      'DigiKey: RC0603FR-0710KL',
      'Mouser: RC0603FR-0710KL',
      'LCSC: RC0603FR-0710KL',
      'LCSC part C25804',
    ]);
    expect(links[1]!.url).toContain(encodeURIComponent('RC0603FR-0710KL'));
  });
});
