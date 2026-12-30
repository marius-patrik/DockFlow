import {
  MUSIC_TRACK_COLUMNS,
  type MusicTrackColumn,
  type TrackColumn,
} from '@dockflow/plugin-music/functions/music-settings-depth';
import { safeParse } from './music-settings-depth-safe-parse';

/** Ordered columns; unknown dropped, unseen appended visible (stock line). */
export function parseTrackColumns(value: unknown): TrackColumn[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  const out: TrackColumn[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const id =
        typeof entry === 'string'
          ? entry
          : entry && typeof entry === 'object'
            ? String((entry as { id?: unknown }).id ?? '')
            : '';
      if (!(MUSIC_TRACK_COLUMNS as readonly string[]).includes(id)) continue;
      if (out.some((column) => column.id === id)) continue;
      const visible =
        entry && typeof entry === 'object'
          ? (entry as { visible?: unknown }).visible !== false
          : true;
      out.push({ id: id as MusicTrackColumn, visible });
    }
  }
  for (const id of MUSIC_TRACK_COLUMNS) {
    if (!out.some((column) => column.id === id)) out.push({ id, visible: true });
  }
  return out;
}
