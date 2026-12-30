/**
 * Schematic document model (slice 1): symbols, wires, labels, junctions.
 * Parses `.kicad_sch`, preserves unknown top-level nodes verbatim, and
 * compiles connectivity (nets) + basic ERC from the graph. Coordinates
 * are KiCad millimetres, Y down on the sheet.
 */

export { compileNets } from './schematic/compile-nets';
/** Split into declaration parts under ./schematic/ so no single file is a god-file. */
export { defaultErcSettings } from './schematic/default-erc-settings';
export { duplicateReferences } from './schematic/duplicate-references';
export { emptySchematic } from './schematic/empty-schematic';
export type { ErcMarker } from './schematic/erc-marker';
export { expandBusMembers } from './schematic/expand-bus-members';
export { isBusName } from './schematic/is-bus-name';
export { newUuid } from './schematic/new-uuid';
export { nextReference } from './schematic/next-reference';
export { parseSchematic } from './schematic/parse-schematic';
export { placedPins } from './schematic/placed-pins';
export { runErc } from './schematic/run-erc';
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
} from './schematic/schematic-types';
export { serializeSchematic } from './schematic/serialize-schematic';
export { symbolDefFor } from './schematic/symbol-def-for';
export type { SchematicGraphic } from './schematic-graphics';
