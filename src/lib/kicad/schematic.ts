/**
 * Schematic document model (slice 1): symbols, wires, labels, junctions.
 * Parses `.kicad_sch`, preserves unknown top-level nodes verbatim, and
 * compiles connectivity (nets) + basic ERC from the graph. Coordinates
 * are KiCad millimetres, Y down on the sheet.
 */

export type {
  BusAlias,
  BusEntry,
  ErcExclusion,
  ErcSettings,
  LabelShape,
  Net,
  NetClassRuleParams,
  PlacedSymbol,
  Schematic,
  SchematicLabel,
  SheetInstance,
  SheetPin,
  SymbolField,
  Wire,
} from './schematic/part-01';
/** Split into declaration parts under ./schematic/ so no single file is a god-file. */
export {
  defaultErcSettings,
  emptySchematic,
  expandBusMembers,
  isBusName,
  newUuid,
  parseRuleParamValue,
  parseSchematic,
  placedPins,
  symbolDefFor,
} from './schematic/part-01';
export type { ErcMarker } from './schematic/part-02';
export {
  compileNets,
  duplicateReferences,
  nextReference,
  runErc,
  serializeSchematic,
} from './schematic/part-02';
export type { PageSetup, SchematicGraphic } from './schematic-graphics';
