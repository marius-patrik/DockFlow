import { describe, expect, test } from 'bun:test';
import { alignSchematicToGrid } from '../../../packages/client/src/lib/kicad/align-schematic-to-grid';
import { cleanupSchematic } from '../../../packages/client/src/lib/kicad/cleanup-schematic';
import { createDesignBlock } from '../../../packages/client/src/lib/kicad/create-design-block';
import { gridAlignmentReport } from '../../../packages/client/src/lib/kicad/grid-alignment-report';
import { parseDesignBlockLibrary } from '../../../packages/client/src/lib/kicad/parse-design-block-library';
import { placeDesignBlock } from '../../../packages/client/src/lib/kicad/place-design-block';
import { removeDesignBlock } from '../../../packages/client/src/lib/kicad/remove-design-block';
import {
  emptySchematic,
  placedPins,
  type Schematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import { searchDesignBlocks } from '../../../packages/client/src/lib/kicad/search-design-blocks';
import { serializeDesignBlockLibrary } from '../../../packages/client/src/lib/kicad/serialize-design-block-library';
import { upsertDesignBlock } from '../../../packages/client/src/lib/kicad/upsert-design-block';

function fixture(): Schematic {
  const schematic = emptySchematic();
  schematic.symbols = [
    {
      uuid: 's1',
      libId: 'Device:R',
      reference: 'R1',
      value: '10k',
      footprint: 'R_0603',
      x: 50.8,
      y: 50.8,
      angle: 0,
      fields: [{ name: 'Tolerance', value: '1%', visible: false }],
    },
    {
      uuid: 's2',
      libId: 'Device:C',
      reference: 'C1',
      value: '100n',
      footprint: 'C_0603',
      x: 76.2,
      y: 50.8,
      angle: 0,
    },
  ];
  const pin = placedPins(schematic, schematic.symbols[0] as never)[0];
  schematic.wires = [
    {
      uuid: 'w1',
      points: [
        [pin?.x ?? 0, pin?.y ?? 0],
        [76.2, pin?.y ?? 0],
      ],
    },
    {
      uuid: 'w-dangling',
      points: [
        [10, 10],
        [20, 10],
      ],
    },
  ];
  schematic.labels = [
    { uuid: 'l1', text: 'VCC', x: 76.2, y: pin?.y ?? 0, kind: 'label' },
    { uuid: 'l-dangling', text: 'ORPHAN', x: 15, y: 90, kind: 'label' },
    { uuid: 'l-global', text: 'GND', x: 15, y: 95, kind: 'global_label' },
  ];
  schematic.junctions = [{ uuid: 'j-orphan', x: 30, y: 30 }];
  schematic.noConnects = [{ uuid: 'nc-orphan', x: 35, y: 35 }];
  return schematic;
}

describe('design blocks', () => {
  test('create captures selection origin-normalised with preview + instance fields', () => {
    const schematic = fixture();
    const block = createDesignBlock(schematic, ['s1', 's2', 'w1', 'l1'], {
      name: 'RC <filter>',
      description: 'Résistor network',
      scope: 'account',
    });
    expect(block.symbols).toHaveLength(2);
    expect(Math.min(...block.symbols.map((s) => s.x))).toBe(0);
    expect(block.instanceFields.R1).toContain('Tolerance');
    expect(block.previewSvg).toContain('R1');
    expect(block.previewSvg.match(/<filter>/g) ?? []).toEqual([]);
    expect(block.embeddedSymbols.length).toBeGreaterThan(0);
  });

  test('place re-annotates, applies per-instance fields, instances independent', () => {
    const schematic = fixture();
    const block = createDesignBlock(schematic, ['s1', 's2'], { name: 'RC' });
    const first = placeDesignBlock(schematic, block, {
      x: 100,
      y: 100,
      instanceFields: { R1: { Value: '4k7', Tolerance: '0.1%', Supplier: 'LCSC' } },
    });
    expect(first.referenceMap.R1).not.toBe('R1');
    const placed = first.schematic.symbols.find((s) => s.reference === first.referenceMap.R1);
    expect(placed?.value).toBe('4k7');
    expect(placed?.fields?.find((f) => f.name === 'Tolerance')?.value).toBe('0.1%');
    expect(placed?.fields?.find((f) => f.name === 'Supplier')?.value).toBe('LCSC');
    const second = placeDesignBlock(first.schematic, block, { x: 150, y: 100 });
    const refs = second.schematic.symbols.map((s) => s.reference);
    expect(new Set(refs).size).toBe(refs.length);
    expect(second.schematic.symbols.find((s) => s.reference === first.referenceMap.R1)?.value).toBe(
      '4k7',
    );
  });

  test('library upsert/search/remove + JSON round-trip junk tolerant', () => {
    const block = createDesignBlock(fixture(), ['s1'], { name: 'Résistor', scope: 'account' });
    let library = upsertDesignBlock([], block);
    library = upsertDesignBlock(library, { ...block, id: 'x2', description: 'new' });
    expect(library).toHaveLength(1);
    expect(searchDesignBlocks(library, 'resistor')).toHaveLength(1);
    expect(parseDesignBlockLibrary(serializeDesignBlockLibrary(library))).toHaveLength(1);
    expect(parseDesignBlockLibrary('not json')).toEqual([]);
    expect(parseDesignBlockLibrary('{"blocks":[42,null]}')).toEqual([]);
    expect(removeDesignBlock(library, library[0]?.id ?? '')).toEqual([]);
  });
});

describe('cleanup + grid alignment', () => {
  test('cleanup removes dangling wire/label/orphans, keeps global + connected', () => {
    const schematic = fixture();
    const dry = cleanupSchematic(schematic, { dryRun: true });
    expect(dry.schematic.wires).toHaveLength(2);
    expect(dry.report.removedWires).toEqual(['w-dangling']);
    const { schematic: cleaned, report } = cleanupSchematic(schematic);
    expect(cleaned.wires.map((w) => w.uuid)).toEqual(['w1']);
    expect(report.removedLabels).toEqual(['l-dangling']);
    expect(cleaned.labels.map((l) => l.uuid)).toContain('l-global');
    expect(report.removedJunctions).toBe(1);
    expect(report.removedNoConnects).toBe(1);
  });

  test('grid report + align snaps off-grid items', () => {
    const schematic = fixture();
    const first = schematic.symbols[0];
    if (first) schematic.symbols[0] = { ...first, x: 51.3, y: 50.9 };
    const report = gridAlignmentReport(schematic, 1.27);
    expect(report.some((item) => item.label === 'R1')).toBe(true);
    const { schematic: aligned, moved } = alignSchematicToGrid(schematic, 1.27);
    expect(moved.length).toBeGreaterThan(0);
    expect(gridAlignmentReport(aligned, 1.27)).toEqual([]);
  });
});
