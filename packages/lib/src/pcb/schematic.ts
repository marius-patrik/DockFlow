/**
 * Schematic document model (slice 1): symbols, wires, labels, junctions.
 * Parses `.kicad_sch`, preserves unknown top-level nodes verbatim, and
 * compiles connectivity (nets) + basic ERC from the graph. Coordinates
 * are KiCad millimetres, Y down on the sheet.
 */

export { compileNets } from '@dockflow/lib/pcb/schematic/compile-nets';
/** Split into declaration parts under ./schematic/ so no single file is a god-file. */
export { defaultErcSettings } from '@dockflow/lib/pcb/schematic/default-erc-settings';
export { duplicateReferences } from '@dockflow/lib/pcb/schematic/duplicate-references';
export { emptySchematic } from '@dockflow/lib/pcb/schematic/empty-schematic';
export type { ErcMarker } from '@dockflow/lib/pcb/schematic/erc-marker';
export { expandBusMembers } from '@dockflow/lib/pcb/schematic/expand-bus-members';
export { isBusName } from '@dockflow/lib/pcb/schematic/is-bus-name';
export { newUuid } from '@dockflow/lib/pcb/schematic/new-uuid';
export { nextReference } from '@dockflow/lib/pcb/schematic/next-reference';
export { parseSchematic } from '@dockflow/lib/pcb/schematic/parse-schematic';
export { placedPins } from '@dockflow/lib/pcb/schematic/placed-pins';
export { runErc } from '@dockflow/lib/pcb/schematic/run-erc';
export type {
  ErcSettings,
  LabelShape,
  NetClassRuleParams,
  PlacedSymbol,
  Schematic,
  SchematicLabel,
  SheetInstance,
  SheetPin,
  SymbolField,
  Wire,
} from '@dockflow/lib/pcb/schematic/schematic-types';
export { serializeSchematic } from '@dockflow/lib/pcb/schematic/serialize-schematic';
export { symbolDefFor } from '@dockflow/lib/pcb/schematic/symbol-def-for';
export type { SchematicGraphic } from '@dockflow/lib/pcb/schematic-graphics';
