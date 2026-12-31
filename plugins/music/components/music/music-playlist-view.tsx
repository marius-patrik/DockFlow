import { endpointMediaUrl } from '@dockflow/plugin-remote/functions/remote-servers/endpoint-media-url';
import { Copy, Disc3, Pencil, Play, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatMusicDuration } from './format-music-duration';
import type { PlaylistViewProps } from './music-queue-playlist-views';

export function MusicPlaylistView({
  name,
  trackIds,
  tracks,
  onPlay,
  onRename,
  onDuplicate,
  onDelete,
  onSetTracks,
  onBrowse,
}: PlaylistViewProps) {
  const { t } = useTranslation();
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const formatDuration = formatMusicDuration;
  return (
    <section className="mb-4 rounded-lg border p-3">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <p className="text-sm font-medium">
          {name} · {tracks.length} ·{' '}
          {formatDuration(tracks.reduce((sum, track) => sum + (track.durationMs ?? 0), 0))}
        </p>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex items-center gap-1 text-xs underline"
          disabled={!tracks.length}
          onClick={() => onPlay(0)}
        >
          <Play className="size-3" /> {t('music.playAll')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex items-center gap-1 text-xs underline"
          onClick={onRename}
        >
          <Pencil className="size-3" /> {t('music.rename')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex items-center gap-1 text-xs underline"
          onClick={onDuplicate}
        >
          <Copy className="size-3" /> {t('music.duplicate')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex items-center gap-1 text-xs underline"
          onClick={onDelete}
        >
          <Trash2 className="size-3" /> {t('music.delete')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="text-xs underline"
          onClick={onBrowse}
        >
          {t('music.browse')}
        </Button>
      </div>
      {tracks.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('music.playlistEmpty')}</p>
      )}
      <ul>
        {tracks.map((track, index) => (
          <li
            key={`${track.id}-${tracks.slice(0, index).filter((q) => q.id === track.id).length}`}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragIndex == null || dragIndex === index) return;
              const ids = [...trackIds];
              const [moved] = ids.splice(dragIndex, 1);
              if (moved != null) ids.splice(index, 0, moved);
              onSetTracks(ids);
              setDragIndex(null);
            }}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted"
          >
            {track.artworkUrl ? (
              <img src={endpointMediaUrl(track.artworkUrl)} alt="" className="size-8 rounded" />
            ) : (
              <Disc3 className="size-8 shrink-0 text-muted-foreground" />
            )}
            <Button
              variant="plain"
              size="none"
              type="button"
              className="min-w-0 flex-1 text-start"
              onClick={() => onPlay(index)}
            >
              <span className="block truncate text-sm">{track.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {track.artist} · {formatDuration(track.durationMs)}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('music.removeFromPlaylist')}
              onClick={() => onSetTracks(trackIds.filter((_, i) => i !== index))}
            >
              <X className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
