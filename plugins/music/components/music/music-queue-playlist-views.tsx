import { endpointMediaUrl } from '@dockflow/plugin-remote/functions/remote-servers/endpoint-media-url';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Disc3,
  ListMusic,
  Pencil,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { clearQueuedItems } from '../../functions/clear-queued-items';
import { dedupeQueue } from '../../functions/dedupe-queue';
import { moveQueueItem } from '../../functions/move-queue-item';
import { emptyQueue, type MusicQueueItem, type MusicQueueState } from '../../functions/music-queue';
import type { MusicQueueDepthPrefs } from '../../functions/music-queue-depth';
import { parseQueueDepthPrefs } from '../../functions/parse-queue-depth-prefs';
import { queueDurationMs } from '../../functions/queue-duration-ms';
import { queueItemOrigin } from '../../functions/queue-item-origin';
import { queueSummary } from '../../functions/queue-summary';
import { queueTiming } from '../../functions/queue-timing';
import { removeQueueItem } from '../../functions/remove-queue-item';
import { returnToContextIndex } from '../../functions/return-to-context-index';
import { shuffleQueue } from '../../functions/shuffle-queue';

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { Button } from '@dockflow/lib/components/ui/button';
export function formatMusicDuration(ms: number | null | undefined): string {
  if (!ms) return '';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export interface QueueViewProps {
  queue: MusicQueueState;
  /** Playhead inside the current item, for remaining/end-time (slice 43). */
  positionMs?: number;
  onQueueChange: (queue: MusicQueueState) => void;
  onPlayItem: (index: number, item: MusicQueueItem) => void;
  onSaveAsPlaylist: () => void;
  onBrowse: () => void;
}

export function MusicQueueView({
  queue,
  onQueueChange,
  onPlayItem,
  onSaveAsPlaylist,
  onBrowse,
  positionMs = 0,
}: QueueViewProps) {
  const { t, i18n } = useTranslation();
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [prefs, setPrefs] = useState<MusicQueueDepthPrefs>(() =>
    parseQueueDepthPrefs(readScopedMirror('dockflow.music.queueDepth')),
  );
  useEffect(() => {
    writeScopedMirror('dockflow.music.queueDepth', JSON.stringify(prefs));
  }, [prefs]);
  const formatDuration = formatMusicDuration;
  const summary = queueSummary(queue);
  const timing = queueTiming(queue, positionMs);
  const endsAt =
    prefs.showEndTime && timing.endsAtMs != null && timing.remainingCount > 0
      ? new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit' }).format(
          timing.endsAtMs,
        )
      : null;
  const resumeIndex = returnToContextIndex(queue);
  return (
    <section className="mb-4 rounded-lg border p-3">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <p className="flex items-center gap-2 text-sm font-medium">
          <ListMusic className="size-4" />
          {t('music.queue')}
          {queue.contextLabel
            ? ` — ${t(`music.queueContext.${summary.contextKind}`)}: ${queue.contextLabel}`
            : ''}{' '}
          · {queue.items.length} · {formatDuration(queueDurationMs(queue.items))}
          {timing.remainingCount > 0 &&
            ` · ${t('music.queueRemaining', { duration: formatDuration(timing.remainingMs) })}`}
          {endsAt && (
            <span className="flex items-center gap-1 text-muted-foreground">
              <Clock className="size-4" /> {t('music.queueEndsAt', { time: endsAt })}
              {timing.unknownDurationCount > 0 ? '+' : ''}
            </span>
          )}
        </p>
        {summary.queuedUpNextCount > 0 && (
          <p className="w-full text-xs text-muted-foreground">
            {t('music.queueQueuedNext', { count: summary.queuedUpNextCount })}
            {summary.resumesContextAt >= 0 && queue.contextLabel
              ? ` · ${t('music.queueThenContext', { label: queue.contextLabel })}`
              : ''}
          </p>
        )}
        {timing.resumesContextLabel && (
          <p className="w-full text-xs text-muted-foreground">
            {t('music.queueResumes', { label: timing.resumesContextLabel })}
          </p>
        )}
        {timing.unknownDurationCount > 0 && timing.remainingCount > 0 && (
          <p className="w-full text-xs text-muted-foreground">
            {t('music.queueUnknownDurations', { count: timing.unknownDurationCount })}
          </p>
        )}
        <Button
          variant="plain"
          size="none"
          type="button"
          className="text-xs underline"
          onClick={() => onQueueChange(shuffleQueue(queue))}
        >
          {t('music.shuffleQueue')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="text-xs underline"
          onClick={() => onQueueChange(dedupeQueue(queue))}
        >
          {t('music.dedupe')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="text-xs underline"
          disabled={!queue.items.some((item) => item.trackId != null)}
          onClick={onSaveAsPlaylist}
        >
          {t('music.saveAsPlaylist')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="text-xs underline"
          onClick={() =>
            onQueueChange({ ...emptyQueue, shuffle: queue.shuffle, repeat: queue.repeat })
          }
        >
          {t('music.clearQueue')}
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
        {summary.queuedCount > 0 && (
          <Button
            variant="plain"
            size="none"
            type="button"
            className="text-xs underline"
            onClick={() => onQueueChange(clearQueuedItems(queue))}
          >
            {t('music.queueClearQueued')}
          </Button>
        )}
        {summary.queuedUpNextCount > 0 && resumeIndex >= 0 && (
          <Button
            variant="plain"
            size="none"
            type="button"
            className="text-xs underline"
            onClick={() => {
              const item = queue.items[resumeIndex];
              if (item) onPlayItem(resumeIndex, item);
            }}
          >
            {t('music.queueReturnToContext')}
          </Button>
        )}
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={prefs.showEndTime}
            onChange={(event) => setPrefs({ ...prefs, showEndTime: event.target.checked })}
          />
          {t('music.queueShowEndTime')}
        </label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={prefs.showOriginBadges}
            onChange={(event) => setPrefs({ ...prefs, showOriginBadges: event.target.checked })}
          />
          {t('music.queueShowBadges')}
        </label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          {t('music.queuePlayNextOrder')}
          <select
            value={prefs.playNextOrder}
            onChange={(event) =>
              setPrefs({ ...prefs, playNextOrder: event.target.value as 'fifo' | 'lifo' })
            }
            className="rounded-md border bg-background px-1 py-0.5"
          >
            <option value="fifo">{t('music.queuePlayNextFifo')}</option>
            <option value="lifo">{t('music.queuePlayNextLifo')}</option>
          </select>
        </label>
      </div>
      {queue.items.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('music.queueEmpty')}</p>
      )}
      <ul>
        {queue.items.map((item, index) => (
          <li
            key={`${item.trackId ?? item.title}-${queue.items.slice(0, index).filter((q) => (q.trackId ?? q.title) === (item.trackId ?? item.title)).length}`}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragIndex != null) onQueueChange(moveQueueItem(queue, dragIndex, index));
              setDragIndex(null);
            }}
            aria-current={index === queue.currentIndex || undefined}
            data-highlight-active={index === queue.currentIndex || undefined}
            className={`flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted ${index === queue.currentIndex ? 'font-medium' : ''}`}
          >
            {item.artworkUrl ? (
              <img src={endpointMediaUrl(item.artworkUrl)} alt="" className="size-8 rounded" />
            ) : (
              <Disc3 className="size-8 shrink-0 text-muted-foreground" />
            )}
            <Button
              variant="plain"
              size="none"
              type="button"
              className="min-w-0 flex-1 text-start"
              onClick={() => onPlayItem(index, item)}
            >
              <span className="block truncate text-sm">
                {item.title}
                {prefs.showOriginBadges && item.origin === 'queued' && (
                  <span className="ms-2 rounded-full border px-1.5 py-0.5 text-mini font-normal text-muted-foreground">
                    {t('music.queueQueuedBadge')}
                  </span>
                )}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {item.artist} · {formatDuration(item.durationMs)}
                {queueItemOrigin(item) === 'autoplay' && ` · ${t('music.queueAutoplayBadge')}`}
                {queueItemOrigin(item) === 'context' &&
                  queue.contextLabel &&
                  ` · ${t('music.queueFromContext', { label: queue.contextLabel })}`}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('music.moveUp')}
              disabled={index === 0}
              onClick={() => onQueueChange(moveQueueItem(queue, index, index - 1))}
            >
              <ChevronUp className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('music.moveDown')}
              disabled={index === queue.items.length - 1}
              onClick={() => onQueueChange(moveQueueItem(queue, index, index + 1))}
            >
              <ChevronDown className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('music.removeFromQueue')}
              onClick={() => onQueueChange(removeQueueItem(queue, index))}
            >
              <X className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
export interface MusicPlaylistTrack {
  id: number;
  title: string;
  artist: string;
  artworkUrl: string | null;
  durationMs: number | null;
}

export interface PlaylistViewProps {
  name: string;
  trackIds: number[];
  tracks: MusicPlaylistTrack[];
  onPlay: (index: number) => void;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSetTracks: (trackIds: number[]) => void;
  onBrowse: () => void;
}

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
