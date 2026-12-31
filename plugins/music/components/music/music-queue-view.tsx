import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { clearQueuedItems } from '@dockflow/lib/clear-queued-items';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { dedupeQueue } from '@dockflow/lib/dedupe-queue';
import { moveQueueItem } from '@dockflow/lib/move-queue-item';
import { parseQueueDepthPrefs } from '@dockflow/lib/parse-queue-depth-prefs';
import { queueDurationMs } from '@dockflow/lib/queue-duration-ms';
import { queueItemOrigin } from '@dockflow/lib/queue-item-origin';
import { queueSummary } from '@dockflow/lib/queue-summary';
import { endpointMediaUrl } from '@dockflow/lib/remote-servers/endpoint-media-url';
import { removeQueueItem } from '@dockflow/lib/remove-queue-item';
import { returnToContextIndex } from '@dockflow/lib/return-to-context-index';
import { shuffleQueue } from '@dockflow/lib/shuffle-queue';
import { emptyQueue } from '@dockflow/plugin-music/functions/music-queue';
import type { MusicQueueDepthPrefs } from '@dockflow/plugin-music/functions/music-queue-depth';
import { queueTiming } from '@dockflow/plugin-music/functions/music-queue-queue-timing';
import { ChevronDown, ChevronUp, Clock, Disc3, ListMusic, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMusicDuration } from './format-music-duration';
import type { QueueViewProps } from './music-queue-playlist-views';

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
          <Checkbox
            checked={prefs.showEndTime}
            onCheckedChange={(event) => setPrefs({ ...prefs, showEndTime: event })}
          />
          {t('music.queueShowEndTime')}
        </label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <Checkbox
            checked={prefs.showOriginBadges}
            onCheckedChange={(event) => setPrefs({ ...prefs, showOriginBadges: event })}
          />
          {t('music.queueShowBadges')}
        </label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          {t('music.queuePlayNextOrder')}
          <ChoiceSelect
            value={prefs.playNextOrder}
            onValueChange={(event) =>
              setPrefs({ ...prefs, playNextOrder: event as 'fifo' | 'lifo' })
            }
            className="rounded-md border bg-background px-1 py-0.5"
          >
            <option value="fifo">{t('music.queuePlayNextFifo')}</option>
            <option value="lifo">{t('music.queuePlayNextLifo')}</option>
          </ChoiceSelect>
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
            data-highlight-active={index === queue.currentIndex || undefined}
            aria-current={index === queue.currentIndex || undefined}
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
