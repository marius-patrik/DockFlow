import type {
  MusicTrackColumn,
  TrackColumn,
} from '@dockflow/plugin-music/functions/music-settings-depth';

export function toggleTrackColumn(
  columns: readonly TrackColumn[],
  id: MusicTrackColumn,
): TrackColumn[] {
  return columns.map((column) =>
    column.id === id ? { ...column, visible: !column.visible } : { ...column },
  );
}
