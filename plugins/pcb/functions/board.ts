/**
 * PCB board document model (slice 2, .agents/requirements/kicad-editor.md §2.2/§9):
 * footprints with pads, tracks, vias, zones, graphics/outline, layers and
 * nets in KiCad millimetres. Parses/serialises `.kicad_pcb` with unknown
 * top-level nodes preserved, compiles ratsnest connectivity, runs basic
 * DRC, and forward-annotates from a schematic (F8 sync).
 */

/** Split into declaration parts under ./board/ so no single file is a god-file. */
export { boardFromSchematic } from './board/board-from-schematic';
export type {
  Board,
  BoardGraphic,
  BoardGraphicKind,
  BoardGroup,
  BoardLayer,
  DimensionPayload,
  DrcMarker,
  FootprintInstance,
  Pad,
  Track,
  Via,
  Zone,
  ZoneKeepout,
} from './board/board-types';
export { DEFAULT_LAYERS, FOOTPRINT_LIBRARY, LAYER_COLOURS } from './board/board-types';
export { emptyBoard } from './board/empty-board';
export { instantiateFootprint } from './board/instantiate-footprint';
export { netIdFor } from './board/net-id-for';
export { netName } from './board/net-name';
export { padLayer } from './board/pad-layer';
export { padPosition } from './board/pad-position';
export { parseBoard } from './board/parse-board';
export type { BoardNet } from './board/part-01';
export { pointSegmentDistance } from './board/point-segment-distance';
export { ratsnest } from './board/ratsnest';
export { routePoints } from './board/route-points';
export { runDrc } from './board/run-drc';
export { serializeBoard } from './board/serialize-board';
export { updateBoardFromSchematic } from './board/update-board-from-schematic';
