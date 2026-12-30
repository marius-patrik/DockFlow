import type { Board } from './board';
import { boardItems } from './board-items';
import type { NetInspection } from './board-navigation';
import { boundsOf } from './board-navigation-bounds-of';
import { trackLength } from './board-navigation-track-length';

export function inspectNet(board: Board, netId: number): NetInspection {
  const items = boardItems(board).filter((i) => i.netId === netId);
  const tracks = board.tracks.filter((t) => t.netId === netId);
  const lengthByLayer: Record<string, number> = {};
  for (const track of tracks) {
    lengthByLayer[track.layer] = (lengthByLayer[track.layer] ?? 0) + trackLength(track);
  }
  return {
    netId,
    name: board.nets.find((n) => n.id === netId)?.name ?? '',
    pads: items.filter((i) => i.kind === 'pad').map((i) => i.label),
    trackCount: tracks.length,
    trackLengthMm: tracks.reduce((sum, t) => sum + trackLength(t), 0),
    lengthByLayer,
    viaCount: board.vias.filter((v) => v.netId === netId).length,
    zoneCount: board.zones.filter((z) => z.netId === netId).length,
    bounds: items.length
      ? boundsOf(
          items.flatMap(
            (i) =>
              [
                [i.bounds.minX, i.bounds.minY],
                [i.bounds.maxX, i.bounds.maxY],
              ] as Array<[number, number]>,
          ),
        )
      : null,
  };
}
