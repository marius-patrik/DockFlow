import type { Board, Track } from '../board';
import { samePoint } from './same-point';

/** Connected chain: same net+layer tracks sharing endpoints, from a seed. */
export function trackChain(board: Board, seedUuid: string): Track[] {
  const seed = board.tracks.find((track) => track.uuid === seedUuid);
  if (!seed) return [];
  const chain = new Map<string, Track>([[seed.uuid, seed]]);
  let grew = true;
  while (grew) {
    grew = false;
    const ends = [...chain.values()].flatMap((track) => [track.start, track.end]);
    for (const track of board.tracks) {
      if (chain.has(track.uuid) || track.netId !== seed.netId || track.layer !== seed.layer)
        continue;
      if (ends.some((end) => samePoint(end, track.start) || samePoint(end, track.end))) {
        chain.set(track.uuid, track);
        grew = true;
      }
    }
  }
  return [...chain.values()];
}
