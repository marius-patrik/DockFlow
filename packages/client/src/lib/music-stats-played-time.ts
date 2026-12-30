import type { MusicHistoryEntryLike } from '@dockflow/plugin-music/functions/music-stats';

export function playedTime(entry: MusicHistoryEntryLike): number {
  const time =
    entry.playedAt instanceof Date ? entry.playedAt.getTime() : Date.parse(entry.playedAt);
  return Number.isFinite(time) ? time : 0;
}
