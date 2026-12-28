/**
 * PCB board document model (slice 2, docs/plans/kicad-editor.md §2.2/§9):
 * footprints with pads, tracks, vias, zones, graphics/outline, layers and
 * nets in KiCad millimetres. Parses/serialises `.kicad_pcb` with unknown
 * top-level nodes preserved, compiles ratsnest connectivity, runs basic
 * DRC, and forward-annotates from a schematic (F8 sync).
 */

/** Split into declaration parts under ./board/ so no single file is a god-file. */
export {
  DEFAULT_LAYERS,
  LAYER_COLOURS,
  emptyBoard,
  netIdFor,
  netName,
  FOOTPRINT_LIBRARY,
  instantiateFootprint,
  padPosition,
  padLayer,
  updateBoardFromSchematic,
  boardFromSchematic,
  ratsnest,
  pointSegmentDistance,
} from './board/part-01';
export type {
  BoardLayer,
  BoardNet,
  Pad,
  FootprintInstance,
  BoardGroup,
  Track,
  Via,
  ZonePadConnection,
  ZoneFillMode,
  ZoneIslandRemoval,
  ZoneKeepout,
  Zone,
  BoardGraphicKind,
  DimensionKind,
  DimensionPayload,
  BarcodePayload,
  BoardGraphic,
  BoardSetup,
  Board,
  DrcMarker,
} from './board/part-01';
export { runDrc, routePoints, parseBoard } from './board/part-02';
export { serializeBoard } from './board/part-03';
