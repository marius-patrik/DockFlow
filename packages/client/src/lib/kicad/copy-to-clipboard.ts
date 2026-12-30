import { clipboardCounts } from './clipboard-counts';
import { type Schematic, symbolDefFor } from './schematic';
import {
  CLIPBOARD_FORMAT,
  CLIPBOARD_VERSION,
  type ClipboardCounts,
  type SchematicClipboard,
} from './schematic-clipboard';
import { clone } from './schematic-clipboard-clone';
import { selectionCentre } from './schematic-editor';
import type { SymbolDef } from './symbol-library';

export function copyToClipboard(
  schematic: Schematic,
  uuids: string[],
): { payload: SchematicClipboard; counts: ClipboardCounts } {
  const ids = new Set(uuids);
  const symbols = schematic.symbols.filter((placed) => ids.has(placed.uuid));
  const libIds = new Set(symbols.map((placed) => placed.libId));
  const symbolDefs = [...libIds]
    .map((libId) => symbolDefFor(schematic, libId))
    .filter((def): def is SymbolDef => def !== undefined);
  const payload: SchematicClipboard = {
    format: CLIPBOARD_FORMAT,
    version: CLIPBOARD_VERSION,
    origin: selectionCentre(schematic, uuids),
    symbols: clone(symbols),
    wires: clone(schematic.wires.filter((wire) => ids.has(wire.uuid))),
    labels: clone(schematic.labels.filter((label) => ids.has(label.uuid))),
    junctions: clone(schematic.junctions.filter((junction) => ids.has(junction.uuid))),
    noConnects: clone(schematic.noConnects.filter((nc) => ids.has(nc.uuid))),
    symbolDefs: clone(symbolDefs),
  };
  return { payload, counts: clipboardCounts(payload) };
}
