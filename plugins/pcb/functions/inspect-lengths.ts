import type { Board } from './board';
import type { NetLength } from './board-navigation';
import { trackLength } from './board-navigation-track-length';

export function inspectLengths(board: Board): { nets: NetLength[]; totalMm: number } {
  const nets = board.nets
    .map((net) => {
      const tracks = board.tracks.filter((t) => t.netId === net.id);
      const byLayer: Record<string, number> = {};
      const byWidth: Record<string, number> = {};
      for (const track of tracks) {
        byLayer[track.layer] = (byLayer[track.layer] ?? 0) + trackLength(track);
        const key = String(track.width);
        byWidth[key] = (byWidth[key] ?? 0) + trackLength(track);
      }
      return {
        netId: net.id,
        name: net.name,
        totalMm: tracks.reduce((sum, t) => sum + trackLength(t), 0),
        byLayer,
        byWidth,
      };
    })
    .filter((n) => n.totalMm > 0)
    .sort((a, b) => b.totalMm - a.totalMm);
  return { nets, totalMm: nets.reduce((sum, n) => sum + n.totalMm, 0) };
}
