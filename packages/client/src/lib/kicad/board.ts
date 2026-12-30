/**
 * PCB board document model (slice 2, .agents/plans/kicad-editor.md §2.2/§9):
 * footprints with pads, tracks, vias, zones, graphics/outline, layers and
 * nets in KiCad millimetres. Parses/serialises `.kicad_pcb` with unknown
 * top-level nodes preserved, compiles ratsnest connectivity, runs basic
 * DRC, and forward-annotates from a schematic (F8 sync).
 */

export type {
  Board,
  BoardGraphic,
  BoardGraphicKind,
  BoardGroup,
  BoardLayer,
  BoardNet,
  DimensionPayload,
  DrcMarker,
  FootprintInstance,
  Pad,
  Track,
  Via,
  Zone,
  ZoneKeepout,
} from '@dockflow/plugin-pcb/functions/board/part-01';
/** Split into declaration parts under ./board/ so no single file is a god-file. */
export {
  boardFromSchematic,
  DEFAULT_LAYERS,
  emptyBoard,
  FOOTPRINT_LIBRARY,
  instantiateFootprint,
  LAYER_COLOURS,
  netIdFor,
  netName,
  padLayer,
  padPosition,
  pointSegmentDistance,
  ratsnest,
  updateBoardFromSchematic,
} from '@dockflow/plugin-pcb/functions/board/part-01';
export {
  parseBoard,
  routePoints,
  runDrc,
} from '@dockflow/plugin-pcb/functions/board/part-02';
export { serializeBoard } from '@dockflow/plugin-pcb/functions/board/part-03';
