import type { Board, Track } from '../board';
import type { BoardDesignSetup } from '../board-setup';
import { resolveNetClass } from '../resolve-net-class';
import type { UnrouteScope } from './diff-pair-types';

export function unroute(
  board: Board,
  scope: UnrouteScope,
  setup?: BoardDesignSetup,
): { board: Board; tracksRemoved: number; viasRemoved: number } {
  const netIds = new Set<number>();
  if (scope.kind === 'net') netIds.add(scope.netId);
  if (scope.kind === 'net-class' && setup) {
    for (const net of board.nets)
      if (resolveNetClass(setup, net.name).name === scope.className) netIds.add(net.id);
  }
  const keepTrack = (track: Track) => {
    if (scope.kind === 'global') return false;
    if (scope.kind === 'selected') return !scope.uuids.includes(track.uuid);
    return !netIds.has(track.netId);
  };
  const tracks = board.tracks.filter(keepTrack);
  const vias =
    scope.kind === 'selected'
      ? board.vias.filter((via) => !scope.uuids.includes(via.uuid))
      : board.vias.filter((via) => scope.kind !== 'global' && !netIds.has(via.netId));
  return {
    board: { ...board, tracks, vias },
    tracksRemoved: board.tracks.length - tracks.length,
    viasRemoved: board.vias.length - vias.length,
  };
}
