import { parseIdList } from './parse-id-list';
import {
  COLUMN_DEFAULT_WIDTHS,
  VIDEO_PLAYLIST_COLUMNS,
  type VideoColumnSpec,
  type VideoPlaylistColumn,
} from './video-interface';

export function parsePlaylistColumns(spec: unknown): {
  columns: VideoColumnSpec[];
  hidden: VideoPlaylistColumn[];
} {
  const widths = new Map<string, number>();
  if (typeof spec === 'string') {
    for (const raw of spec.split(',')) {
      const [idPart, widthPart] = raw.trim().split(':');
      const width = Number(widthPart);
      if (idPart && Number.isFinite(width) && width > 0)
        widths.set(idPart.replace(/^-/, ''), Math.min(480, Math.max(48, Math.round(width))));
    }
  }
  const { visible, hidden } = parseIdList(spec, VIDEO_PLAYLIST_COLUMNS);
  return {
    columns: visible.map((id) => ({ id, widthPx: widths.get(id) ?? COLUMN_DEFAULT_WIDTHS[id] })),
    hidden,
  };
}
