import {
  COLUMN_DEFAULT_WIDTHS,
  type VideoColumnSpec,
  type VideoPlaylistColumn,
} from './video-interface';

export function serialisePlaylistColumns(
  columns: VideoColumnSpec[],
  hidden: VideoPlaylistColumn[],
): string {
  return [
    ...columns.map((column) =>
      column.widthPx === COLUMN_DEFAULT_WIDTHS[column.id]
        ? column.id
        : `${column.id}:${column.widthPx}`,
    ),
    ...hidden.map((id) => `-${id}`),
  ].join(',');
}
