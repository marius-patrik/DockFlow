import { newUuid, nextReference, type PlacedSymbol, type Schematic } from './schematic';
import type { DesignBlock, PlaceDesignBlockResult } from './schematic-design-blocks';
import { shiftGraphic } from './schematic-design-blocks-shift-graphic';

export function placeDesignBlock(
  schematic: Schematic,
  block: DesignBlock,
  options: {
    x?: number;
    y?: number;
    keepAnnotation?: boolean;
    /** Template reference → field name → value for this instance. */
    instanceFields?: Record<string, Record<string, string>>;
  } = {},
): PlaceDesignBlockResult {
  const dx = options.x ?? 25.4;
  const dy = options.y ?? 25.4;
  const newUuids: string[] = [];
  const referenceMap: Record<string, string> = {};
  let working: Schematic = { ...schematic, symbols: [...schematic.symbols] };
  const symbols: PlacedSymbol[] = [];
  for (const template of block.symbols) {
    const uuid = newUuid();
    newUuids.push(uuid);
    const reference =
      options.keepAnnotation || template.reference.startsWith('#')
        ? template.reference
        : nextReference(working, template.reference.replace(/\d+$/, '') || 'U');
    referenceMap[template.reference] = reference;
    const copy: PlacedSymbol = {
      ...structuredClone(template),
      uuid,
      reference,
      x: template.x + dx,
      y: template.y + dy,
    };
    const overrides = options.instanceFields?.[template.reference] ?? {};
    for (const [field, value] of Object.entries(overrides)) {
      if (field === 'Value') copy.value = value;
      else if (field === 'Footprint') copy.footprint = value;
      else if (field === 'Datasheet') copy.datasheet = value;
      else {
        copy.fields = [...(copy.fields ?? [])];
        const existing = copy.fields.find((entry) => entry.name === field);
        if (existing) existing.value = value;
        else copy.fields.push({ name: field, value, visible: false });
      }
    }
    symbols.push(copy);
    working = { ...working, symbols: [...working.symbols, copy] };
  }
  const remap = <T extends { uuid: string }>(items: T[], shift: (item: T) => T): T[] =>
    items.map((item) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return { ...shift(structuredClone(item)), uuid };
    });
  const wires = remap(block.wires, (wire) => ({
    ...wire,
    points: wire.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
  }));
  const labels = remap(block.labels, (label) => ({ ...label, x: label.x + dx, y: label.y + dy }));
  const junctions = remap(block.junctions, (j) => ({ ...j, x: j.x + dx, y: j.y + dy }));
  const noConnects = remap(block.noConnects, (n) => ({ ...n, x: n.x + dx, y: n.y + dy }));
  const graphics = remap(block.graphics, (g) => shiftGraphic(g, dx, dy));
  const embeddedSymbols = [...schematic.embeddedSymbols];
  for (const def of block.embeddedSymbols)
    if (!embeddedSymbols.some((entry) => entry.libId === def.libId))
      embeddedSymbols.push(structuredClone(def));
  return {
    schematic: {
      ...schematic,
      symbols: [...schematic.symbols, ...symbols],
      wires: [...schematic.wires, ...wires],
      labels: [...schematic.labels, ...labels],
      junctions: [...schematic.junctions, ...junctions],
      noConnects: [...schematic.noConnects, ...noConnects],
      graphics: [...schematic.graphics, ...graphics],
      embeddedSymbols,
    },
    newUuids,
    referenceMap,
  };
}
