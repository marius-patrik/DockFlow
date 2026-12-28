/**
 * Schematic document model (slice 1): symbols, wires, labels, junctions.
 * Parses `.kicad_sch`, preserves unknown top-level nodes verbatim, and
 * compiles connectivity (nets) + basic ERC from the graph. Coordinates
 * are KiCad millimetres, Y down on the sheet.
 */

/** Split into declaration parts under ./schematic/ so no single file is a god-file. */
export {
  defaultErcSettings,
  newUuid,
  emptySchematic,
  parseSchematic,
  parseRuleParamValue,
  expandBusMembers,
  isBusName,
  symbolDefFor,
  placedPins,
} from './schematic/part-01';
export type {
  SymbolField,
  PlacedSymbol,
  Wire,
  LabelShape,
  NetClassRuleParams,
  SchematicLabel,
  BusEntry,
  BusAlias,
  SheetPin,
  SheetInstance,
  ErcExclusion,
  ErcSettings,
  Schematic,
  Net,
} from './schematic/part-01';
export {
  compileNets,
  duplicateReferences,
  runErc,
  serializeSchematic,
  nextReference,
} from './schematic/part-02';
export type { ErcMarker } from './schematic/part-02';
export type { PageSetup, SchematicGraphic } from './schematic-graphics';
