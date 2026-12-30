import type { Board, Track } from '../board';
import { netTrackLengthMm } from '../net-track-length-mm';
import type { TuningSettings } from './diff-pair-types';
import { meanderPath } from './meander-path';
import { tracksFromPath } from './tracks-from-path';

/** Tune one straight segment of a net toward a target total length. */
export function tuneNetLength(
  board: Board,
  trackUuid: string,
  settings: TuningSettings,
): { board: Board; achievedMm: number; addedMm: number; tracks: Track[] } {
  const track = board.tracks.find((entry) => entry.uuid === trackUuid);
  if (!track) return { board, achievedMm: 0, addedMm: 0, tracks: [] };
  const current = netTrackLengthMm(board, track.netId);
  const extra = settings.targetLengthMm - current;
  const { points, addedMm } = meanderPath(track.start, track.end, extra, settings);
  const tracks = tracksFromPath(points, track.width, track.layer, track.netId);
  return {
    board: {
      ...board,
      tracks: [...board.tracks.filter((entry) => entry.uuid !== trackUuid), ...tracks],
    },
    achievedMm: current + addedMm,
    addedMm,
    tracks,
  };
}
