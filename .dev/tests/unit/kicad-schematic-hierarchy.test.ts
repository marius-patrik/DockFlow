import { describe, expect, test } from 'bun:test';
import {
  compileNets,
  emptySchematic,
  parseSchematic,
  type Schematic,
  serializeSchematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import {
  addSheet,
  addSheetPin,
  annotateInstances,
  compileProjectNets,
  createSheetFromSelection,
  hierarchyIssues,
  intersheetRefs,
  netHighlightAcrossSheets,
  renameHierarchicalLabel,
  renameSheetPin,
  reorderSheetPins,
  sheetTree,
  syncSheetPins,
  updateSheet,
} from '../../../packages/client/src/lib/kicad/schematic-hierarchy';

function resistor(uuid: string, reference: string, x = 50.8, y = 50.8) {
  return { uuid, libId: 'Device:R', reference, value: '10k', footprint: '', x, y, angle: 0 };
}

/** Root R1 --(label DRIVE)--> sheet pin IN --> subsheet R2. */
function project(): Schematic {
  const sub = emptySchematic();
  sub.symbols = [resistor('r2', 'R2')];
  sub.labels = [
    {
      uuid: 'hl1',
      text: 'IN',
      x: 50.8,
      y: 46.99,
      kind: 'hierarchical_label',
      shape: 'input',
    },
    { uuid: 'gl1', text: 'GND', x: 50.8, y: 54.61, kind: 'global_label', shape: 'passive' },
  ];
  let root = emptySchematic();
  root.symbols = [resistor('r1', 'R1', 25.4, 50.8)];
  root.labels = [
    { uuid: 'l1', text: 'DRIVE', x: 25.4, y: 46.99, kind: 'label' },
    { uuid: 'gl0', text: 'GND', x: 25.4, y: 54.61, kind: 'global_label', shape: 'passive' },
  ];
  const added = addSheet(root, { name: 'Power', document: sub, x: 76.2, y: 25.4 });
  root = added.schematic;
  // addSheet syncs pin IN from the hierarchical label; wire it by name
  // to DRIVE through a local label at the pin.
  const pin = root.sheets[0]?.pins[0];
  root.labels.push({ uuid: 'l2', text: 'DRIVE', x: pin?.x ?? 0, y: pin?.y ?? 0, kind: 'label' });
  return root;
}

describe('kicad schematic hierarchy slice 29', () => {
  test('sheet box + pins round-trip through .kicad_sch', () => {
    const root = project();
    const text = serializeSchematic(root);
    expect(text).toContain('(sheet');
    expect(text).toContain('"Sheetname"');
    expect(text).toContain('(pin "IN" input');
    const parsed = parseSchematic(text);
    expect(parsed.sheets).toHaveLength(1);
    expect(parsed.sheets[0]?.name).toBe('Power');
    expect(parsed.sheets[0]?.file).toBe('power.kicad_sch');
    expect(parsed.sheets[0]?.pins[0]?.name).toBe('IN');
    expect(parsed.sheets[0]?.pins[0]?.shape).toBe('input');
  });

  test('sheet pin joins the parent net by name', () => {
    const nets = compileNets(project());
    const drive = nets.find((net) => net.labels.includes('DRIVE'));
    expect(drive?.labels).toContain('IN');
    expect(drive?.pins).toContainEqual({ reference: 'R1', pin: '1' });
  });

  test('project nets join hierarchical label to sheet pin and globals across sheets', () => {
    const nets = compileProjectNets(project());
    const drive = nets.find((net) => net.pins.some((pin) => pin.reference === 'R1'));
    expect(drive?.pins.map((pin) => pin.reference).sort()).toEqual(['R1', 'R2']);
    const gnd = nets.find((net) => net.name === 'GND');
    expect(gnd?.pins.map((pin) => pin.reference).sort()).toEqual(['R1', 'R2']);
  });

  test('tree, search and intersheet references', () => {
    const root = project();
    const tree = sheetTree(root);
    expect(tree.children[0]?.name).toBe('Power');
    expect(tree.children[0]?.symbolCount).toBe(1);
    expect(sheetTree(root, 'pow').children).toHaveLength(1);
    expect(sheetTree(root, 'zzz').children).toHaveLength(0);
    const refs = intersheetRefs(root);
    expect(refs.some((ref) => ref.label === 'GND' && ref.reference.includes('2'))).toBe(true);
    expect(refs.some((ref) => ref.label === 'IN')).toBe(true);
  });

  test('pin sync, rename propagation both ways, reorder', () => {
    let root = project();
    const sheetUuid = root.sheets[0]?.uuid as string;
    root = syncSheetPins(root, sheetUuid, true).schematic;
    expect(root.sheets[0]?.pins.map((pin) => pin.name)).toEqual(['IN']);
    const pinUuid = root.sheets[0]?.pins[0]?.uuid as string;
    root = renameSheetPin(root, sheetUuid, pinUuid, 'VIN');
    expect(
      root.subsheets['power.kicad_sch']?.labels.find((label) => label.uuid === 'hl1')?.text,
    ).toBe('VIN');
    root = renameHierarchicalLabel(root, 'power.kicad_sch', 'hl1', 'VCC_IN');
    expect(root.sheets[0]?.pins[0]?.name).toBe('VCC_IN');
    root = addSheetPin(root, sheetUuid, { name: 'OUT' }).schematic;
    const order = [...(root.sheets[0]?.pins ?? [])].reverse().map((pin) => pin.uuid);
    root = reorderSheetPins(root, sheetUuid, order);
    expect(root.sheets[0]?.pins.map((pin) => pin.name)).toEqual(['OUT', 'VCC_IN']);
    expect(() => addSheetPin(root, sheetUuid, { name: 'OUT' })).toThrow('already exists');
  });

  test('issues report pin/label mismatches and missing subsheets', () => {
    let root = project();
    const sheetUuid = root.sheets[0]?.uuid as string;
    root = addSheetPin(root, sheetUuid, { name: 'ORPHAN' }).schematic;
    const issues = hierarchyIssues(root);
    expect(issues.some((issue) => issue.rule === 'sheet_pin_without_label')).toBe(true);
    const missing = updateSheet(root, sheetUuid, { file: 'gone.kicad_sch' });
    delete missing.subsheets['gone.kicad_sch'];
    expect(hierarchyIssues(missing).some((issue) => issue.rule === 'missing_subsheet')).toBe(true);
  });

  test('create sheet from selection moves symbols and generates pins', () => {
    const root = emptySchematic();
    root.symbols = [resistor('r1', 'R1', 25.4, 50.8), resistor('r2', 'R2', 76.2, 50.8)];
    root.wires = [
      {
        uuid: 'w1',
        points: [
          [25.4, 54.61],
          [76.2, 54.61],
        ],
      },
    ];
    const result = createSheetFromSelection(root, ['r2'], 'Output');
    expect(result.moved).toBe(1);
    expect(result.schematic.symbols.map((symbol) => symbol.reference)).toEqual(['R1']);
    const sub = result.schematic.subsheets['output.kicad_sch'];
    expect(sub?.symbols.map((symbol) => symbol.reference)).toEqual(['R2']);
    expect(result.sheet.pins).toHaveLength(1);
    expect(
      sub?.labels.some(
        (label) => label.kind === 'hierarchical_label' && label.text === result.sheet.pins[0]?.name,
      ),
    ).toBe(true);
    expect(() => createSheetFromSelection(root, [], 'Empty')).toThrow('at least one');
  });

  test('reused subsheet annotates per instance and highlights across sheets', () => {
    let root = project();
    const second = addSheet(root, { name: 'Power 2', file: 'power.kicad_sch', x: 76.2, y: 76.2 });
    root = second.schematic;
    expect(sheetTree(root).children.every((child) => child.reused)).toBe(true);
    root = annotateInstances(root);
    const sub = root.subsheets['power.kicad_sch'];
    const refs = Object.values(sub?.symbols[0]?.instanceRefs ?? {});
    expect(new Set(refs).size).toBe(2);
    expect(refs.filter((r) => r === 'R1')).toEqual([]);
    expect(refs.sort()).toEqual(['R2', 'R3']);
    const locations = netHighlightAcrossSheets(project(), 'GND');
    expect(locations.length).toBeGreaterThanOrEqual(2);
  });
});
