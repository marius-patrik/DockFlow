import type {
  MusicTrackColumn,
  TrackColumn,
} from '@dockflow/plugin-music/functions/music-settings-depth';

export function moveTrackColumn(
  columns: readonly TrackColumn[],
  id: MusicTrackColumn,
  delta: -1 | 1,
): TrackColumn[] {
  const out = columns.map((column) => ({ ...column }));
  const index = out.findIndex((column) => column.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= out.length) return out;
  const [moved] = out.splice(index, 1);
  out.splice(target, 0, moved!);
  return out;
}
