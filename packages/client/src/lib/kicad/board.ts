import { boardFromSchematic } from '@dockflow/plugin-pcb/functions/board/board-from-schematic';
import { instantiateFootprint } from '@dockflow/plugin-pcb/functions/board/instantiate-footprint';
import { netIdFor } from '@dockflow/plugin-pcb/functions/board/net-id-for';
import { updateBoardFromSchematic } from '@dockflow/plugin-pcb/functions/board/update-board-from-schematic';

/**
 * PCB board document model (slice 2, .agents/requirements/kicad-editor.md §2.2/§9):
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
  DEFAULT_LAYERS,
  emptyBoard,
  FOOTPRINT_LIBRARY,
  LAYER_COLOURS,
  netName,
  padLayer,
  padPosition,
  pointSegmentDistance,
  ratsnest,
} from '@dockflow/plugin-pcb/functions/board/part-01';
export {
  parseBoard,
  routePoints,
  runDrc,
} from '@dockflow/plugin-pcb/functions/board/part-02';
export { serializeBoard } from '@dockflow/plugin-pcb/functions/board/part-03';
export { boardFromSchematic, instantiateFootprint, netIdFor, updateBoardFromSchematic };
