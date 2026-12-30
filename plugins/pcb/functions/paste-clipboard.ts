import { clipboardCounts } from './clipboard-counts';
import {
  newUuid,
  nextReference,
  type PlacedSymbol,
  type Schematic,
  symbolDefFor,
} from './schematic';
import type { PasteAnnotation, PasteResult, SchematicClipboard } from './schematic-clipboard';
import { clone } from './schematic-clipboard-clone';
import { BUILTIN_SYMBOLS } from './symbol-library';

export function pasteClipboard(
  target: Schematic,
  payload: SchematicClipboard,
  options: {
    annotation?: PasteAnnotation;
    at?: [number, number];
    dx?: number;
    dy?: number;
  } = {},
): PasteResult {
  const annotation = options.annotation ?? 'reannotate';
  const dx = options.at ? options.at[0] - payload.origin[0] : (options.dx ?? 5.08);
  const dy = options.at ? options.at[1] - payload.origin[1] : (options.dy ?? 5.08);
  const warnings: string[] = [];
  const newUuids: string[] = [];

  const embeddedSymbols = [...target.embeddedSymbols];
  for (const def of payload.symbolDefs) {
    if (embeddedSymbols.some((entry) => entry.libId === def.libId)) continue;
    if (BUILTIN_SYMBOLS.some((entry) => entry.libId === def.libId)) continue;
    embeddedSymbols.push(clone(def));
  }
  let working: Schematic = { ...target, embeddedSymbols, symbols: [...target.symbols] };

  const referenceMap: Record<string, string> = {};
  const packages = new Map<string, { reference: string; units: Set<number> }>();
  const symbols: PlacedSymbol[] = [];
  for (const source of payload.symbols) {
    const uuid = newUuid();
    newUuids.push(uuid);
    let reference = source.reference;
    if (annotation === 'reannotate' && !source.reference.startsWith('#')) {
      const unit = source.unit ?? 1;
      const key = `${source.libId}|${source.reference}`;
      const group = packages.get(key);
      if (group && !group.units.has(unit)) {
        group.units.add(unit);
        reference = group.reference;
      } else {
        reference = nextReference(working, source.reference.replace(/\d+$/, '') || 'U');
        packages.set(key, { reference, units: new Set([unit]) });
      }
    } else if (
      annotation === 'keep' &&
      !source.reference.startsWith('#') &&
      target.symbols.some((placed) => placed.reference === source.reference) &&
      !warnings.some((warning) => warning.includes(` ${source.reference} `))
    ) {
      warnings.push(`Reference ${source.reference} already exists in target (kept)`);
    }
    if (!(source.reference in referenceMap)) referenceMap[source.reference] = reference;
    const placed: PlacedSymbol = {
      ...clone(source),
      uuid,
      reference,
      x: source.x + dx,
      y: source.y + dy,
      instanceRefs: undefined,
    };
    symbols.push(placed);
    working = { ...working, symbols: [...working.symbols, placed] };
    if (!symbolDefFor(working, placed.libId))
      warnings.push(`No symbol definition for ${placed.libId} (${reference})`);
  }

  const wires = payload.wires.map((wire) => {
    const uuid = newUuid();
    newUuids.push(uuid);
    return {
      ...clone(wire),
      uuid,
      points: wire.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
    };
  });
  const labels = payload.labels.map((label) => {
    const uuid = newUuid();
    newUuids.push(uuid);
    return { ...clone(label), uuid, x: label.x + dx, y: label.y + dy };
  });
  const junctions = payload.junctions.map((junction) => {
    const uuid = newUuid();
    newUuids.push(uuid);
    return { uuid, x: junction.x + dx, y: junction.y + dy };
  });
  const noConnects = payload.noConnects.map((nc) => {
    const uuid = newUuid();
    newUuids.push(uuid);
    return { uuid, x: nc.x + dx, y: nc.y + dy };
  });

  return {
    schematic: {
      ...target,
      embeddedSymbols,
      symbols: [...target.symbols, ...symbols],
      wires: [...target.wires, ...wires],
      labels: [...target.labels, ...labels],
      junctions: [...target.junctions, ...junctions],
      noConnects: [...target.noConnects, ...noConnects],
    },
    newUuids,
    counts: clipboardCounts(payload),
    referenceMap,
    warnings,
  };
}
