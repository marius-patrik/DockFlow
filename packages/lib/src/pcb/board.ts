/**
 * PCB board document model (slice 2, .agents/notes/plans/kicad-editor.md §2.2/§9):
 * footprints with pads, tracks, vias, zones, graphics/outline, layers and
 * nets in KiCad millimetres. Parses/serialises `.kicad_pcb` with unknown
 * top-level nodes preserved, compiles ratsnest connectivity, runs basic
 * DRC, and forward-annotates from a schematic (F8 sync).
 */

/** Split into declaration parts under ./board/ so no single file is a god-file. */
export { boardFromSchematic } from '@dockflow/lib/pcb/board/board-from-schematic';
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
} from '@dockflow/lib/pcb/board/board-types';
export {
  DEFAULT_LAYERS,
  FOOTPRINT_LIBRARY,
  LAYER_COLOURS,
} from '@dockflow/lib/pcb/board/board-types';
export { emptyBoard } from '@dockflow/lib/pcb/board/empty-board';
export { instantiateFootprint } from '@dockflow/lib/pcb/board/instantiate-footprint';
export { netIdFor } from '@dockflow/lib/pcb/board/net-id-for';
export { netName } from '@dockflow/lib/pcb/board/net-name';
export { padLayer } from '@dockflow/lib/pcb/board/pad-layer';
export { padPosition } from '@dockflow/lib/pcb/board/pad-position';
export { parseBoard } from '@dockflow/lib/pcb/board/parse-board';
export type { BoardNet } from '@dockflow/lib/pcb/board/part-01';
export { pointSegmentDistance } from '@dockflow/lib/pcb/board/point-segment-distance';
export { ratsnest } from '@dockflow/lib/pcb/board/ratsnest';
export { routePoints } from '@dockflow/lib/pcb/board/route-points';
export { runDrc } from '@dockflow/lib/pcb/board/run-drc';
export { serializeBoard } from '@dockflow/lib/pcb/board/serialize-board';
export { updateBoardFromSchematic } from '@dockflow/lib/pcb/board/update-board-from-schematic';
