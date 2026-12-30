import { describe, expect, test } from 'bun:test';
import { clipboardCounts } from '../../../packages/client/src/lib/kicad/clipboard-counts';
import { clipboardToText } from '../../../packages/client/src/lib/kicad/clipboard-to-text';
import { copyToClipboard } from '../../../packages/client/src/lib/kicad/copy-to-clipboard';
import { cutToClipboard } from '../../../packages/client/src/lib/kicad/cut-to-clipboard';
import { dragSelection } from '../../../packages/client/src/lib/kicad/drag-selection';
import { parseClipboardText } from '../../../packages/client/src/lib/kicad/parse-clipboard-text';
import { pasteClipboard } from '../../../packages/client/src/lib/kicad/paste-clipboard';
import {
  compileNets,
  emptySchematic,
  type PlacedSymbol,
  type Schematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import type { SymbolDef } from '../../../packages/client/src/lib/kicad/symbol-library';

function symbol(partial: Partial<PlacedSymbol>): PlacedSymbol {
  return {
    uuid: partial.uuid ?? `u-${partial.reference ?? 'R1'}`,
    libId: 'Device:R',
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
      symbol({
        uuid: 'r1',
        reference: 'R1',
        x: 25.4,
        y: 25.4,
        fields: [{ name: 'MPN', value: 'RC0603-10K', visible: false }],
        instanceRefs: { '/sheet1': 'R7' },
      }),
      symbol({ uuid: 'r2', reference: 'R2', x: 50.8, y: 25.4 }),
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
    noConnects: [{ uuid: 'n1', x: 25.4, y: 29.21 }],
  };
}

describe('schematic clipboard payload', () => {
  test('copy carries items, embedded defs, origin and counts', () => {
    const { payload, counts } = copyToClipboard(fixture(), ['r1', 'w1', 'l1', 'missing']);
    expect(counts).toEqual({
      symbols: 1,
      wires: 1,
      labels: 1,
      junctions: 0,
      noConnects: 0,
      total: 3,
    });
    expect(payload.symbolDefs.map((def) => def.libId)).toEqual(['Device:R']);
    expect(payload.symbols[0]?.fields?.[0]?.value).toBe('RC0603-10K');
    expect(payload.origin[0]).toBeGreaterThan(0);
    const parsed = parseClipboardText(clipboardToText(payload));
    expect(parsed).not.toBeNull();
    expect(clipboardCounts(parsed!)).toEqual(counts);
    expect(parsed?.symbols[0]?.reference).toBe('R1');
  });

  test('junk text is refused, junk items dropped', () => {
    expect(parseClipboardText('')).toBeNull();
    expect(parseClipboardText('hello')).toBeNull();
    expect(parseClipboardText('{"format":"other","version":1}')).toBeNull();
    const { payload } = copyToClipboard(fixture(), ['r1']);
    const tampered = JSON.parse(clipboardToText(payload)) as Record<string, unknown>;
    tampered.symbols = [...(tampered.symbols as unknown[]), { uuid: 'x', x: 'NaN' }, null, 42];
    tampered.wires = [{ uuid: 'w', points: [[0, 0]] }];
    const parsed = parseClipboardText(JSON.stringify(tampered));
    expect(parsed?.symbols).toHaveLength(1);
    expect(parsed?.wires).toHaveLength(0);
    const wrongVersion = { ...tampered, version: 2 };
    expect(parseClipboardText(JSON.stringify(wrongVersion))).toBeNull();
  });

  test('cut copies and deletes in one result', () => {
    const result = cutToClipboard(fixture(), ['r1', 'l1']);
    expect(result.counts.total).toBe(2);
    expect(result.schematic.symbols.map((placed) => placed.reference)).toEqual(['R2']);
    expect(result.schematic.labels).toHaveLength(0);
  });
});

describe('paste special', () => {
  test('re-annotate into another sheet/project, paste at cursor', () => {
    const source = fixture();
    const { payload } = copyToClipboard(source, ['r1', 'r2', 'w1']);
    const target: Schematic = {
      ...emptySchematic(),
      symbols: [symbol({ uuid: 't1', reference: 'R1', x: 10, y: 10 })],
    };
    const pasted = pasteClipboard(target, payload, { annotation: 'reannotate', at: [100, 80] });
    const refs = pasted.schematic.symbols.map((placed) => placed.reference);
    expect(refs).toEqual(['R1', 'R2', 'R3']);
    expect(Object.entries(pasted.referenceMap).sort()).toEqual([
      ['R1', 'R2'],
      ['R2', 'R3'],
    ]);
    expect(pasted.newUuids).toHaveLength(3);
    expect(new Set(pasted.newUuids).size).toBe(3);
    const centre = pasted.schematic.symbols[1]!;
    expect(centre.instanceRefs).toBeUndefined();
    expect(centre.fields?.[0]?.value).toBe('RC0603-10K');
    // Origin lands on the cursor: pasted items straddle (100, 80).
    const xs = pasted.schematic.symbols.slice(1).map((placed) => placed.x);
    expect(Math.min(...xs)).toBeLessThan(100);
    expect(Math.max(...xs)).toBeGreaterThan(100);
    expect(pasted.warnings).toEqual([]);
  });

  test('keep annotation preserves references and warns on collisions', () => {
    const { payload } = copyToClipboard(fixture(), ['r1', 'r2']);
    const pasted = pasteClipboard(fixture(), payload, { annotation: 'keep' });
    const refs = pasted.schematic.symbols.map((placed) => placed.reference);
    expect(refs).toEqual(['R1', 'R2', 'R1', 'R2']);
    expect(pasted.warnings).toHaveLength(2);
    expect(pasted.warnings[0]).toContain('R1');
    // Default offset placement.
    expect(pasted.schematic.symbols[2]?.x).toBeCloseTo(30.48);
  });

  test('multi-unit package re-annotates together, power refs untouched', () => {
    const source: Schematic = {
      ...emptySchematic(),
      symbols: [
        symbol({ uuid: 'u1a', libId: 'Logic:74HC00', reference: 'U1', unit: 1, x: 20, y: 20 }),
        symbol({ uuid: 'u1b', libId: 'Logic:74HC00', reference: 'U1', unit: 2, x: 40, y: 20 }),
        symbol({ uuid: 'p1', libId: 'power:GND', reference: '#PWR01', value: 'GND', x: 20, y: 40 }),
      ],
    };
    const { payload } = copyToClipboard(source, ['u1a', 'u1b', 'p1']);
    const target: Schematic = {
      ...emptySchematic(),
      symbols: [symbol({ uuid: 't1', libId: 'Logic:74HC00', reference: 'U1', unit: 1 })],
    };
    const pasted = pasteClipboard(target, payload, { annotation: 'reannotate' });
    expect(pasted.schematic.symbols.map((placed) => placed.reference)).toEqual([
      'U1',
      'U2',
      'U2',
      '#PWR01',
    ]);
  });

  test('embedded definitions merge cross-project; missing defs warn', () => {
    const custom: SymbolDef = {
      libId: 'Custom:Widget',
      name: 'Widget',
      referencePrefix: 'W',
      description: '',
      keywords: '',
      footprint: '',
      pins: [
        {
          number: '1',
          name: 'A',
          x: 0,
          y: 2.54,
          angle: 90,
          length: 2.54,
          electricalType: 'passive',
        },
      ],
      graphics: [],
    };
    const source: Schematic = {
      ...emptySchematic(),
      embeddedSymbols: [custom],
      symbols: [symbol({ uuid: 'w1s', libId: 'Custom:Widget', reference: 'W1' })],
    };
    const { payload } = copyToClipboard(source, ['w1s']);
    const pasted = pasteClipboard(emptySchematic(), payload, {});
    expect(pasted.schematic.embeddedSymbols.map((def) => def.libId)).toEqual(['Custom:Widget']);
    expect(pasted.warnings).toEqual([]);
    const stripped = { ...payload, symbolDefs: [] };
    const orphaned = pasteClipboard(emptySchematic(), stripped, {});
    expect(orphaned.warnings[0]).toContain('Custom:Widget');
    expect(orphaned.schematic.symbols).toHaveLength(1);
  });
});

describe('drag keeping connections', () => {
  test('horizontal drag stretches the attached wire with an elbow', () => {
    const result = dragSelection(fixture(), ['r1'], 5.08, 0);
    expect(result.stretchedWireUuids).toEqual(['w1']);
    const wire = result.schematic.wires[0]!;
    expect(wire.points[0]?.[0]).toBeCloseTo(30.48);
    expect(wire.points[0]?.[1]).toBeCloseTo(21.59);
    // Every segment stays orthogonal.
    for (let index = 1; index < wire.points.length; index++) {
      const [ax, ay] = wire.points[index - 1]!;
      const [bx, by] = wire.points[index]!;
      expect(Math.abs(ax - bx) < 0.001 || Math.abs(ay - by) < 0.001).toBe(true);
    }
    // Connectivity survives: R1 pin 1 is still on the VCC net.
    const vcc = compileNets(result.schematic).find((net) => net.name === 'VCC');
    expect(vcc?.pins).toContainEqual({ reference: 'R1', pin: '1' });
    // No-connect on the other pin follows the symbol.
    expect(result.followed.noConnects).toBe(1);
    expect(result.schematic.noConnects[0]?.x).toBeCloseTo(30.48);
    // Junction/label on the far wire corner stay put.
    expect(result.schematic.junctions[0]).toEqual({ uuid: 'j1', x: 25.4, y: 12.7 });
    expect(result.followed.junctions).toBe(0);
  });

  test('vertical drag along the wire run needs no elbow', () => {
    const result = dragSelection(fixture(), ['r1'], 0, -5.08);
    const wire = result.schematic.wires[0]!;
    expect(wire.points).toHaveLength(4);
    expect(wire.points[0]?.[1]).toBeCloseTo(16.51);
  });

  test('junction on a moved pin follows; interior T point stretches both sides', () => {
    const schematic: Schematic = {
      ...fixture(),
      junctions: [{ uuid: 'jp', x: 25.4, y: 21.59 }],
      wires: [
        {
          uuid: 'wt',
          points: [
            [10, 21.59],
            [25.4, 21.59],
            [40, 21.59],
          ],
        },
      ],
    };
    const result = dragSelection(schematic, ['r1'], 0, 5.08);
    expect(result.followed.junctions).toBe(1);
    expect(result.schematic.junctions[0]?.y).toBeCloseTo(26.67);
    const wire = result.schematic.wires[0]!;
    for (let index = 1; index < wire.points.length; index++) {
      const [ax, ay] = wire.points[index - 1]!;
      const [bx, by] = wire.points[index]!;
      expect(Math.abs(ax - bx) < 0.001 || Math.abs(ay - by) < 0.001).toBe(true);
    }
    expect(wire.points.some(([x, y]) => x === 25.4 && Math.abs(y - 26.67) < 0.001)).toBe(true);
  });

  test('dragging a wire stretches wires tied to its points; zero delta is identity', () => {
    const schematic = fixture();
    expect(dragSelection(schematic, ['r1'], 0, 0).schematic).toBe(schematic);
    const tied: Schematic = {
      ...schematic,
      wires: [
        ...schematic.wires,
        {
          uuid: 'w2',
          points: [
            [50.8, 12.7],
            [50.8, 5],
          ],
        },
      ],
    };
    const result = dragSelection(tied, ['w1'], 0, 2.54);
    expect(result.stretchedWireUuids).toEqual(['w2']);
    expect(result.schematic.wires.find((wire) => wire.uuid === 'w2')?.points[0]?.[1]).toBeCloseTo(
      15.24,
    );
    // Label/junction sitting on the dragged wire corner follow it.
    expect(result.followed.labels).toBe(1);
    expect(result.followed.junctions).toBe(1);
  });
});
