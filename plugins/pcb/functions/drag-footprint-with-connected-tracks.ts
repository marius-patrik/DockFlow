import { type Board, padPosition } from './board';
import { CONNECT_EPSILON_MM, type ConnectedDragResult } from './placement';
import { round6 } from './placement-round6';
import { sourceFootprint } from './placement-source-footprint';

/**
 * Drag one footprint by (dx, dy) with its connected tracks (KiCad move
 * with connected tracks): a track endpoint coincident with a pad centre
 * of the footprint, on the pad's net and copper layer (through-hole pads
 * connect on every layer), follows by the same delta; the far endpoint
 * stays, so the track stretches. Endpoints on other nets/layers, vias
 * and graphics do not move. A locked footprint refuses by name; locked
 * connected tracks stay and are reported, never silently stretched.
 */
export function dragFootprintWithConnectedTracks(
  board: Board,
  uuid: string,
  dx: number,
  dy: number,
): ConnectedDragResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new Error('drag delta must be finite');
  const source = sourceFootprint(board, uuid);
  if (source.locked) throw new Error(`${source.reference} is locked`);
  const pads = source.pads.map((pad) => ({
    at: padPosition(source, pad),
    netId: pad.netId,
    layer: pad.type === 'thru_hole' ? null : source.layer,
  }));
  const connected = (point: [number, number], netId: number, layer: string) =>
    pads.some(
      (pad) =>
        pad.netId === netId &&
        (pad.layer === null || pad.layer === layer) &&
        Math.abs(pad.at[0] - point[0]) <= CONNECT_EPSILON_MM &&
        Math.abs(pad.at[1] - point[1]) <= CONNECT_EPSILON_MM,
    );
  const movedTrackEndpoints: ConnectedDragResult['movedTrackEndpoints'] = [];
  const skippedLockedTracks: string[] = [];
  const tracks = board.tracks.map((track) => {
    const startHit = connected(track.start, track.netId, track.layer);
    const endHit = connected(track.end, track.netId, track.layer);
    if (!startHit && !endHit) return track;
    if (track.locked) {
      skippedLockedTracks.push(track.uuid);
      return track;
    }
    if (startHit) movedTrackEndpoints.push({ trackUuid: track.uuid, end: 'start' });
    if (endHit) movedTrackEndpoints.push({ trackUuid: track.uuid, end: 'end' });
    return {
      ...track,
      start: startHit
        ? ([round6(track.start[0] + dx), round6(track.start[1] + dy)] as [number, number])
        : track.start,
      end: endHit
        ? ([round6(track.end[0] + dx), round6(track.end[1] + dy)] as [number, number])
        : track.end,
    };
  });
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) =>
        fp.uuid === uuid ? { ...fp, x: round6(fp.x + dx), y: round6(fp.y + dy) } : fp,
      ),
      tracks,
    },
    moved: [uuid],
    skippedLocked: [],
    created: [],
    movedTrackEndpoints,
    skippedLockedTracks,
  };
}
