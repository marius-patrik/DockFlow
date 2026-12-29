import { describe, expect, test } from 'bun:test';
import {
  emptySchematic,
  type PlacedSymbol,
  type Schematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import {
  alignSelection,
  applyInspectorEdit,
  boxSelect,
  copySelection,
  deleteSelection,
  distributeSelection,
  emptyHistory,
  findInSchematic,
  fitView,
  gridSnapPoint,
  historyState,
  inspectItem,
  mirrorSelection,
  moveSelection,
  netHighlight,
  normalizeSelectionFilter,
  pushHistory,
  redoHistory,
  replaceFieldValues,
  rotateSelection,
  schematicBounds,
  schematicItems,
  undoHistory,
  zoomPreset,
} from '../../../packages/client/src/lib/kicad/schematic-editor';
import { BUILTIN_SYMBOLS } from '../../../packages/client/src/lib/kicad/symbol-library';

const resistor = BUILTIN_SYMBOLS.find((def) => def.libId.includes('R')) ?? BUILTIN_SYMBOLS[0]!;

function symbol(partial: Partial<PlacedSymbol>): PlacedSymbol {
  return {
    uuid: partial.uuid ?? `u-${partial.reference ?? 'R1'}`,
    libId: resistor.libId,
    reference: 'R1',
    value: '10k',
    footprint: 'Resistor_SMD:R_0603',
    x: 25.4,
    y: 25.4,
    angle: 0,
    ...partial,
  };
}

function fixture(): Schematic {
  return {
    ...emptySchematic(),
    symbols: [
      symbol({ uuid: 'r1', reference: 'R1', value: '10k', x: 25.4, y: 25.4 }),
      symbol({
        uuid: 'r2',
        reference: 'R2',
        value: '10kΩ',
        x: 50.8,
        y: 25.4,
        fields: [{ name: 'MPN', value: 'RC0603-10K', visible: false }],
      }),
      symbol({ uuid: 'c1', reference: 'C1', value: '100n', x: 25.4, y: 50.8 }),
    ],
    wires: [
      {
        uuid: 'w1',
        points: [
          [25.4, 21.59],
          [25.4, 12.7],
          [50.8, 12.7],
          [50.8, 21.59],
        ],
      },
    ],
    labels: [{ uuid: 'l1', text: 'VCC', x: 25.4, y: 12.7, kind: 'global_label' }],
    junctions: [{ uuid: 'j1', x: 25.4, y: 12.7 }],
    noConnects: [{ uuid: 'n1', x: 76.2, y: 76.2 }],
  };
}

describe('schematic editor items + box select', () => {
  test('items cover every kind with bounds', () => {
    const items = schematicItems(fixture());
    expect(items.map((entry) => entry.kind).sort()).toEqual([
      'junction',
      'label',
      'noConnect',
      'symbol',
      'symbol',
      'symbol',
      'wire',
    ]);
    expect(schematicBounds(fixture())?.maxX).toBeGreaterThan(50);
    expect(schematicBounds(emptySchematic())).toBeNull();
  });

  test('contain vs intersect + kind filter + junk filter', () => {
    const schematic = fixture();
    const aroundR1 = { minX: 15, minY: 15, maxX: 36, maxY: 36 };
    expect(boxSelect(schematic, aroundR1, 'contain')).toContain('r1');
    expect(boxSelect(schematic, aroundR1, 'contain').filter((id) => id === 'r2')).toEqual([]);
    expect(boxSelect(schematic, aroundR1, 'intersect')).toContain('w1');
    expect(boxSelect(schematic, aroundR1, 'intersect', ['symbol'])).toEqual(['r1']);
    expect(normalizeSelectionFilter(['symbol', 'junk', 'symbol'])).toEqual(['symbol']);
    expect(normalizeSelectionFilter('symbol')).toEqual([]);
    // Reversed rect (drag right-to-left) normalises.
    expect(boxSelect(schematic, { minX: 36, minY: 36, maxX: 15, maxY: 15 }, 'contain')).toContain(
      'r1',
    );
  });
});

describe('find + replace', () => {
  test('finds reference, value, field, label and net, ranked', () => {
    const schematic = fixture();
    expect(findInSchematic(schematic, 'R1')[0]).toMatchObject({
      uuid: 'r1',
      matchedField: 'Reference',
      score: 0,
    });
    expect(findInSchematic(schematic, '10k').map((hit) => hit.uuid)).toContain('r2');
    expect(findInSchematic(schematic, 'rc0603')[0]?.matchedField).toBe('MPN');
    expect(findInSchematic(schematic, 'vcc').some((hit) => hit.kind === 'net')).toBe(true);
    expect(findInSchematic(schematic, '  ')).toEqual([]);
  });

  test('replace literal + regex, invalid regex throws', () => {
    const schematic = fixture();
    const literal = replaceFieldValues(schematic, {
      field: 'Value',
      find: '10k',
      replace: '4k7',
    });
    expect(literal.count).toBe(2);
    expect(literal.schematic.symbols[0]?.value).toBe('4k7');
    const regex = replaceFieldValues(schematic, {
      field: 'MPN',
      find: 'RC(\\d+)',
      replace: 'RC-$1',
      regex: true,
    });
    expect(regex.schematic.symbols[1]?.fields?.[0]?.value).toBe('RC-0603-10K');
    expect(() =>
      replaceFieldValues(schematic, { field: 'Value', find: '(', replace: '', regex: true }),
    ).toThrow('Invalid regular expression');
  });
});

describe('block operations', () => {
  test('move/rotate/mirror/delete a selection', () => {
    const schematic = fixture();
    const moved = moveSelection(schematic, ['r1', 'l1'], 2.54, -2.54);
    expect(moved.symbols[0]?.x).toBeCloseTo(27.94);
    expect(moved.labels[0]?.y).toBeCloseTo(10.16);
    const rotated = rotateSelection(schematic, ['r1', 'r2'], 90);
    expect(rotated.symbols[0]?.angle).toBe(90);
    // Y-down sheet: +90° sends the left symbol above the centre.
    expect(rotated.symbols[0]?.y).toBeLessThan(25.4);
    expect(rotated.symbols[0]?.x).toBeCloseTo(38.1);
    const mirrored = mirrorSelection(schematic, ['r1'], 'y');
    expect(mirrored.symbols[0]?.mirror).toBe('y');
    expect(mirrorSelection(mirrored, ['r1'], 'y').symbols[0]?.mirror).toBeUndefined();
    const deleted = deleteSelection(schematic, ['r1', 'w1', 'j1']);
    expect(deleted.symbols).toHaveLength(2);
    expect(deleted.wires).toHaveLength(0);
    expect(deleted.junctions).toHaveLength(0);
  });

  test('copy re-annotates incrementally unless keepAnnotation', () => {
    const schematic = fixture();
    const copied = copySelection(schematic, ['r1', 'r2', 'w1']);
    expect(copied.newUuids).toHaveLength(3);
    const refs = copied.schematic.symbols.map((placed) => placed.reference);
    expect(refs).toContain('R3');
    expect(refs).toContain('R4');
    expect(copied.schematic.wires).toHaveLength(2);
    const kept = copySelection(schematic, ['r1'], { keepAnnotation: true });
    expect(kept.schematic.symbols.filter((placed) => placed.reference === 'R1')).toHaveLength(2);
  });

  test('align + distribute over bounds', () => {
    const schematic = fixture();
    const aligned = alignSelection(schematic, ['r1', 'c1'], 'left');
    const items = schematicItems(aligned);
    const r1 = items.find((entry) => entry.uuid === 'r1')!;
    const c1 = items.find((entry) => entry.uuid === 'c1')!;
    expect(r1.bounds.minX).toBeCloseTo(c1.bounds.minX);
    const spread: Schematic = {
      ...emptySchematic(),
      symbols: [0, 10, 40].map((x, index) =>
        symbol({ uuid: `s${index}`, reference: `R${index + 1}`, x, y: 0 }),
      ),
    };
    const distributed = distributeSelection(spread, ['s0', 's1', 's2'], 'horizontal');
    expect(distributed.symbols[1]?.x).toBeCloseTo(20);
    expect(distributeSelection(spread, ['s0', 's1'], 'horizontal')).toBe(spread);
  });
});

describe('inspector', () => {
  test('rows + validated edits incl. duplicate reference refusal', () => {
    const schematic = fixture();
    const rows = inspectItem(schematic, 'r2');
    expect(rows.find((row) => row.key === 'field:MPN')?.value).toBe('RC0603-10K');
    expect(rows.find((row) => row.key === 'mirror')?.options).toEqual(['none', 'x', 'y']);
    const edited = applyInspectorEdit(schematic, 'r1', 'value', '1k');
    expect(edited.applied).toBe(true);
    expect(edited.schematic.symbols[0]?.value).toBe('1k');
    const duplicate = applyInspectorEdit(schematic, 'r1', 'reference', 'R2');
    expect(duplicate.applied).toBe(false);
    expect(duplicate.schematic).toBe(schematic);
    expect(applyInspectorEdit(schematic, 'r1', 'x', 'abc').applied).toBe(false);
    const flagged = applyInspectorEdit(schematic, 'r1', 'dnp', 'true');
    expect(flagged.schematic.symbols[0]?.dnp).toBe(true);
    const label = applyInspectorEdit(schematic, 'l1', 'text', 'VBUS');
    expect(label.schematic.labels[0]?.text).toBe('VBUS');
    expect(inspectItem(schematic, 'missing')).toEqual([]);
  });
});

describe('net highlight + view + history', () => {
  test('highlight by point and by net name', () => {
    const schematic = fixture();
    const byPoint = netHighlight(schematic, { x: 50.8, y: 12.7 });
    expect(byPoint.netName).toBe('VCC');
    expect(byPoint.wireUuids).toEqual(['w1']);
    expect(byPoint.labelUuids).toEqual(['l1']);
    expect(byPoint.junctionUuids).toEqual(['j1']);
    const byName = netHighlight(schematic, { netName: 'VCC' });
    expect(byName.wireUuids).toEqual(['w1']);
    expect(netHighlight(schematic, { netName: 'NOPE' }).netName).toBeNull();
    expect(netHighlight(schematic, { x: 200, y: 200 }).wireUuids).toEqual([]);
  });

  test('fit view, zoom presets, grid snap override', () => {
    const schematic = fixture();
    const view = fitView(schematicBounds(schematic), { width: 800, height: 600 });
    expect(view.scale).toBeGreaterThan(0.5);
    expect(fitView(null, { width: 800, height: 600 })).toEqual({ x: 40, y: 40, scale: 4 });
    const actual = zoomPreset('actualSize', schematic, [], { width: 800, height: 600 }, view);
    expect(actual.scale).toBeCloseTo(96 / 25.4);
    const fitSel = zoomPreset('fitSelection', schematic, ['r1'], { width: 800, height: 600 }, view);
    expect(fitSel.scale).toBeGreaterThan(view.scale);
    expect(gridSnapPoint(3.1, 4.9, 1.27, true)).toEqual([2.54, 5.08]);
    expect(gridSnapPoint(3.1, 4.9, 1.27, true, true)).toEqual([3.1, 4.9]);
    expect(gridSnapPoint(3.1, 4.9, 1.27, false)).toEqual([3.1, 4.9]);
  });

  test('named history undo/redo truncates redo tail', () => {
    const schematic = fixture();
    let history = emptyHistory(schematic);
    history = pushHistory(history, 'Move R1', moveSelection(schematic, ['r1'], 1, 0));
    history = pushHistory(history, 'Delete C1', deleteSelection(schematic, ['c1']));
    expect(historyState(history)).toMatchObject({
      label: 'Delete C1',
      canUndo: true,
      canRedo: false,
    });
    history = undoHistory(history);
    expect(historyState(history).label).toBe('Move R1');
    history = pushHistory(history, 'Rotate R1', rotateSelection(schematic, ['r1']));
    expect(historyState(history).labels).toEqual(['Open schematic', 'Move R1', 'Rotate R1']);
    expect(historyState(redoHistory(history)).canRedo).toBe(false);
  });
});
