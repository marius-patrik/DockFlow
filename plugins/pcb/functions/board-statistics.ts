import type { Board } from './board';
import type { BoardStatistics } from './board-setup';
import { connectivitySummary } from './connectivity-summary';
import { outlineBounds } from './outline-bounds';

export function boardStatistics(board: Board): BoardStatistics {
  const bounds = outlineBounds(board);
  const drills = [
    ...board.vias.map((via) => via.drill),
    ...board.footprints.flatMap((footprint) =>
      footprint.pads.flatMap((pad) => (pad.drill ? [pad.drill] : [])),
    ),
  ];
  const connectivity = connectivitySummary(board);
  return {
    footprints: board.footprints.length,
    pads: board.footprints.reduce((sum, footprint) => sum + footprint.pads.length, 0),
    tracks: board.tracks.length,
    vias: board.vias.length,
    zones: board.zones.length,
    nets: board.nets.filter((net) => net.id !== 0).length,
    drillCount: drills.length,
    drillSizesMm: [...new Set(drills.map((drill) => Math.round(drill * 1000) / 1000))].sort(
      (a, b) => a - b,
    ),
    outlineAreaMm2: bounds ? (bounds[2] - bounds[0]) * (bounds[3] - bounds[1]) : null,
    copperLayers: board.layers.filter((layer) => layer.name.endsWith('.Cu')).length,
    trackLengthMm: board.tracks.reduce(
      (sum, track) =>
        sum + Math.hypot(track.end[0] - track.start[0], track.end[1] - track.start[1]),
      0,
    ),
    unrouted: connectivity.unrouted,
    connectivityPercent: connectivity.percent,
  };
}
