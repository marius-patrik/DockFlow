import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Download,
  Flag,
  ListMusic,
  ListOrdered,
  Play,
  Repeat,
  Shuffle,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { chapterIndexAt } from '@/lib/chapter-index-at';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { filterPlaylistRows } from '@/lib/filter-playlist-rows';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { movePlaylistItem } from '@/lib/move-playlist-item';
import { virtualWindow } from '@/lib/perf/virtual-window';
import { playlistTotals } from '@/lib/playlist-totals';
import { promptText } from '@/lib/prompt/prompt-text';
import { sortPlaylistRows } from '@/lib/sort-playlist-rows';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useContextActions } from '@/lib/use-context-actions';
import type { QueueItem } from '@/lib/video-open';
import {
  PLAYLIST_SORT_KEYS,
  type PlaylistRow,
  type PlaylistSortKey,
  type RepeatMode,
} from '@/lib/video-playlist';
import { chapterStepTarget } from '@/lib/video-playlist-chapter-step-target';
import { fetchAllKeysetPages } from '../../lib/fetch-all-keyset-pages';

/** Video slice 13 (parity §11 + §14): playlist table (virtualised,
 * column sort, filter, drag-reorder, duplicates, dead-entry clean,
 * metadata edit, M3U/XSPF export + multi-format import), play queue
 * distinct from playlists (play-next insertion, repeat/shuffle/
 * skip-watched state), chapter menu, bookmark rename/export/import. */

const ROW_HEIGHT = 28;

function formatDuration(sec: number | null): string {
  if (sec === null) return '—';
  const m = Math.floor(sec / 60);
  return `${m}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function VideoPlaylistSection(props: {
  queue: QueueItem[];
  queueIndex: number;
  loop: RepeatMode;
  shuffle: boolean;
  skipWatched: boolean;
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>;
  currentPath: string;
  positionSec: number;
  onQueueChange: (queue: QueueItem[], index: number) => void;
  onPlayQueueIndex: (index: number) => void;
  onLoopChange: (loop: RepeatMode) => void;
  onShuffleChange: (shuffle: boolean) => void;
  onSkipWatchedChange: (skip: boolean) => void;
  onSeek: (sec: number) => void;
  onPlayTargets: (targets: string[]) => void;
  onEnqueueTargets: (targets: string[]) => void;
  onPlayNextTargets: (targets: string[]) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: [['video']] });
  const [playlistId, setPlaylistId] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<PlaylistSortKey>('title');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [scrollTop, setScrollTop] = useState(0);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [selectedRow, setSelectedRow] = useState<PlaylistRow | null>(null);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaArtist, setMetaArtist] = useState('');
  const [metaAlbum, setMetaAlbum] = useState('');
  const [addTarget, setAddTarget] = useState('');
  const [addSubmitted, setAddSubmitted] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const bookmarkImportRef = useRef<HTMLInputElement>(null);

  const playlists = useQuery({
    queryKey: trpc.video.playlists.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.video.playlists.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const activeId = playlistId ?? playlists.data?.[0]?.id ?? null;
  const table = useQuery(
    trpc.video.playlistTable.queryOptions(
      { id: activeId ?? -1, query: '', currentIndex: -1, positionSec: 0 },
      { enabled: activeId !== null },
    ),
  );
  const bookmarks = useQuery({
    queryKey: trpc.video.bookmarks.queryKey({ path: props.currentPath }),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.video.bookmarks.query({
          path: props.currentPath,
          limit: 50,
          ...(cursor ? { cursor } : {}),
        }),
      ),
    enabled: props.currentPath.length > 0,
  });
  const reorder = useMutation(
    trpc.video.playlistReorder.mutationOptions({ onSuccess: invalidate }),
  );
  const sortEntries = useMutation(
    trpc.video.playlistSortEntries.mutationOptions({ onSuccess: invalidate }),
  );
  const clean = useMutation(
    trpc.video.playlistClean.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: `Playlist clean: ${result.dead.length} dead, ${result.removedDuplicates} duplicates removed`,
        });
        invalidate();
      },
    }),
  );
  const clearList = useMutation(
    trpc.video.playlistClear.mutationOptions({ onSuccess: invalidate }),
  );
  const removeEntries = useMutation(
    trpc.video.playlistRemoveEntries.mutationOptions({ onSuccess: invalidate }),
  );
  const metadata = useMutation(
    trpc.video.playlistItemMetadata.mutationOptions({ onSuccess: invalidate }),
  );
  const importList = useMutation(
    trpc.video.playlistImport.mutationOptions({
      onSuccess: (result) => {
        toast.add({ title: `Imported ${result.imported} playlist entries` });
        invalidate();
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const renameBookmark = useMutation(
    trpc.video.bookmarkRename.mutationOptions({ onSuccess: invalidate }),
  );
  const importBookmarks = useMutation(
    trpc.video.bookmarkImport.mutationOptions({
      onSuccess: (result) => {
        toast.add({ title: `Bookmarks: ${result.imported} imported, ${result.skipped} skipped` });
        invalidate();
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  const rows = sortPlaylistRows(filterPlaylistRows(table.data?.rows ?? [], query), sort, direction);
  const win = virtualWindow({
    count: rows.length,
    scrollTop,
    rowHeight: ROW_HEIGHT,
    viewportHeight: 224,
    overscan: 8,
  });
  const queueRows: PlaylistRow[] = props.queue.map((item, index) => ({
    id: index,
    target: item.target,
    title: item.title,
    durationSec: item.durationSec ?? null,
    artist: item.artist ?? null,
    album: item.album ?? null,
    track: item.track ?? null,
    rating: item.rating ?? 0,
    watched: item.watched ?? false,
    missing: false,
    kind: item.kind,
  }));
  const totals = playlistTotals(queueRows, props.queueIndex, props.positionSec);
  const currentChapter = chapterIndexAt(props.chapters, props.positionSec);

  useContextActions(['video-playlist-item'], (target) => {
    const index = Number(target.payload.index);
    const item = props.queue[index];
    if (!item) return null;
    return [
      { id: 'video.item.play', label: 'Play', onSelect: () => props.onPlayQueueIndex(index) },
      {
        id: 'video.item.play-next',
        label: 'Play next',
        onSelect: () => props.onPlayNextTargets([item.target]),
      },
      {
        id: 'video.item.enqueue',
        label: 'Add to queue',
        onSelect: () => props.onEnqueueTargets([item.target]),
      },
      {
        id: 'video.item.info',
        label: 'Info',
        onSelect: () =>
          toast.add({ title: `${item.title} — ${item.target}${item.watched ? ' · watched' : ''}` }),
      },
      {
        id: 'video.item.reveal',
        label: 'Copy path',
        onSelect: () => void navigator.clipboard.writeText(item.target),
      },
      {
        id: 'video.item.remove',
        label: 'Remove from queue',
        onSelect: () =>
          props.onQueueChange(
            props.queue.filter((_, i) => i !== index),
            index < props.queueIndex ? props.queueIndex - 1 : props.queueIndex,
          ),
      },
    ];
  });

  const addErrors = addSubmitted
    ? validateRequiredText(
        [{ fieldId: 'video-queue-add-target', label: 'File, folder or URL', value: addTarget }],
        t('formFieldRequired'),
      )
    : [];
  const requireAddTarget = (): boolean => {
    setAddSubmitted(true);
    const first = firstFormErrorFieldId(
      validateRequiredText(
        [{ fieldId: 'video-queue-add-target', label: 'File, folder or URL', value: addTarget }],
        t('formFieldRequired'),
      ),
    );
    if (first) {
      focusFormField(first);
      return false;
    }
    return true;
  };
  const submitEnqueue = () => {
    if (!requireAddTarget()) return;
    props.onEnqueueTargets([addTarget.trim()]);
    setAddTarget('');
    setAddSubmitted(false);
  };
  const submitPlayNext = () => {
    if (!requireAddTarget()) return;
    props.onPlayNextTargets([addTarget.trim()]);
    setAddTarget('');
    setAddSubmitted(false);
  };

  const exportPlaylist = async (format: 'm3u' | 'xspf') => {
    if (activeId === null) return;
    const result = await queryClient
      .fetchQuery(trpc.video.playlistExport.queryOptions({ id: activeId, format }))
      .catch((error) => {
        reportCaughtError('export video playlist', error);
        return null;
      });
    if (result) download(`${result.name}.${format}`, result.text);
  };

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <ListOrdered className="size-4" /> Queue
        <span className="text-xs text-muted-foreground">
          {props.queue.length} items · {formatDuration(totals.totalSec)} total ·{' '}
          {formatDuration(totals.remainingSec)} left
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          size="sm"
          variant={props.loop === 'off' ? 'ghost' : 'secondary'}
          onClick={() =>
            props.onLoopChange(props.loop === 'off' ? 'all' : props.loop === 'all' ? 'one' : 'off')
          }
        >
          <Repeat /> Repeat {props.loop}
        </Button>
        <Button
          size="sm"
          variant={props.shuffle ? 'secondary' : 'ghost'}
          onClick={() => props.onShuffleChange(!props.shuffle)}
        >
          <Shuffle /> Shuffle {props.shuffle ? 'on' : 'off'}
        </Button>
        <label className="flex items-center gap-1 text-xs">
          <Checkbox
            checked={props.skipWatched}
            onCheckedChange={(event) => props.onSkipWatchedChange(event)}
          />
          Skip watched
        </label>
        <Button
          size="sm"
          variant="ghost"
          disabled={props.queueIndex < 0}
          onClick={() =>
            document
              .querySelector(`[data-queue-index="${props.queueIndex}"]`)
              ?.scrollIntoView({ block: 'center' })
          }
        >
          Jump to playing
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={props.queue.length === 0}
          onClick={() => props.onQueueChange([], -1)}
        >
          Clear queue
        </Button>
      </div>
      <FormErrorSummary errors={addErrors} />
      <label htmlFor="video-queue-add-target" className="text-xs text-muted-foreground">
        File, folder or URL
        <RequiredMark />
      </label>
      <div className="flex gap-1">
        <Input
          id="video-queue-add-target"
          aria-required
          aria-invalid={addErrors[0] ? true : undefined}
          aria-describedby={addErrors[0] ? 'video-queue-add-target-error' : undefined}
          value={addTarget}
          onChange={(event) => setAddTarget(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && submitEnqueue()}
          placeholder="File, folder or URL"
          aria-label="Add to queue target"
        />
        <Button size="sm" variant="outline" onClick={submitEnqueue}>
          Enqueue
        </Button>
        <Button size="sm" variant="outline" onClick={submitPlayNext}>
          Play next
        </Button>
      </div>
      {addErrors[0] ? (
        <p id="video-queue-add-target-error" className="text-xs text-destructive">
          {addErrors[0].message}
        </p>
      ) : null}
      {props.queue.length > 0 ? (
        <ul aria-label="Playback queue" className="max-h-48 overflow-y-auto rounded border">
          {props.queue.map((item, index) => (
            <li
              key={`${item.target}#${props.queue.slice(0, index).filter((entry) => entry.target === item.target).length}`}
              data-queue-index={index}
              {...ctxAttrs('video-playlist-item', { index: String(index), label: item.title })}
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (dragIndex === null || dragIndex === index) return;
                const next = movePlaylistItem(props.queue, dragIndex, index);
                const nextIndex =
                  props.queueIndex === dragIndex
                    ? index
                    : props.queueIndex > dragIndex && props.queueIndex <= index
                      ? props.queueIndex - 1
                      : props.queueIndex < dragIndex && props.queueIndex >= index
                        ? props.queueIndex + 1
                        : props.queueIndex;
                props.onQueueChange(next, nextIndex);
                setDragIndex(null);
              }}
              aria-current={index === props.queueIndex || undefined}
              data-highlight-active={index === props.queueIndex || undefined}
              className={`flex items-center gap-1 px-2 text-sm hover:bg-accent ${index === props.queueIndex ? 'font-medium' : ''}`}
              style={{ height: ROW_HEIGHT }}
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 truncate text-start"
                onClick={() => props.onPlayQueueIndex(index)}
              >
                {item.title}
                {item.watched ? <span className="text-muted-foreground"> · watched</span> : null}
              </Button>
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatDuration(item.durationSec ?? null)}
              </span>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Duplicate queue entry"
                onClick={() =>
                  props.onQueueChange(
                    [...props.queue.slice(0, index + 1), item, ...props.queue.slice(index + 1)],
                    props.queueIndex,
                  )
                }
              >
                <ListMusic />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Remove from queue"
                onClick={() =>
                  props.onQueueChange(
                    props.queue.filter((_, i) => i !== index),
                    index < props.queueIndex ? props.queueIndex - 1 : props.queueIndex,
                  )
                }
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Queue is empty — enqueue files, folders or URLs; the queue is distinct from saved
          playlists.
        </p>
      )}

      <div className="flex items-center gap-2 text-sm font-medium">
        <ListMusic className="size-4" /> Playlist table
      </div>
      <div className="flex gap-1">
        <ChoiceSelect
          aria-label="Playlist"
          className="min-w-0 flex-1 rounded border bg-transparent px-1 text-sm"
          value={activeId ?? ''}
          onValueChange={(event) => setPlaylistId(Number(event))}
        >
          {(playlists.data ?? []).map((list) => (
            <option key={list.id} value={list.id}>
              {list.name} ({list.items.length})
            </option>
          ))}
        </ChoiceSelect>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter"
          aria-label="Filter playlist"
          className="w-28"
        />
      </div>
      <div className="flex flex-wrap gap-1 text-xs">
        {PLAYLIST_SORT_KEYS.map((key) => (
          <Button
            key={key}
            size="sm"
            variant={sort === key ? 'secondary' : 'ghost'}
            onClick={() => {
              if (sort === key) setDirection(direction === 'asc' ? 'desc' : 'asc');
              else {
                setSort(key);
                setDirection('asc');
              }
            }}
          >
            {key}
            {sort === key ? (direction === 'asc' ? ' ↑' : ' ↓') : ''}
          </Button>
        ))}
      </div>
      <div
        className="overflow-y-auto rounded border"
        style={{ height: 224 }}
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      >
        <ul aria-label="Playlist entries" style={{ height: win.totalHeight, position: 'relative' }}>
          {rows.slice(win.start, win.end).map((row, offset) => {
            const index = win.start + offset;
            return (
              <li
                key={`${row.id}-${index}`}
                draggable={!table.data?.smart}
                onDragStart={() => setDragIndex(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (activeId === null || dragIndex === null || table.data?.smart) return;
                  const all = table.data?.rows ?? [];
                  const moved = movePlaylistItem(all, dragIndex, index);
                  reorder.mutate({ id: activeId, itemIds: moved.map((entry) => entry.id) });
                  setDragIndex(null);
                }}
                aria-current={selectedRow?.id === row.id || undefined}
                data-highlight-active={selectedRow?.id === row.id || undefined}
                className={`absolute inset-x-0 flex items-center gap-1 px-2 text-sm hover:bg-accent ${row.missing ? 'opacity-50' : ''}`}
                style={{ top: win.offsetTop + offset * ROW_HEIGHT, height: ROW_HEIGHT }}
              >
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="min-w-0 flex-1 truncate text-start"
                  onClick={() => {
                    setSelectedRow(row);
                    setMetaTitle(row.title);
                    setMetaArtist(row.artist ?? '');
                    setMetaAlbum(row.album ?? '');
                  }}
                  onDoubleClick={() => props.onPlayTargets([row.target])}
                >
                  {row.title}
                  {row.artist ? (
                    <span className="text-muted-foreground"> — {row.artist}</span>
                  ) : null}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {row.track !== null ? `#${row.track} ` : ''}
                  {row.rating > 0 ? `${row.rating}★ ` : ''}
                  {formatDuration(row.durationSec)}
                </span>
              </li>
            );
          })}
        </ul>
        {rows.length === 0 ? (
          <p className="px-2 py-1 text-sm text-muted-foreground">No playlist entries.</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          disabled={rows.length === 0}
          onClick={() => props.onPlayTargets(rows.map((row) => row.target))}
        >
          <Play /> Play playlist
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={rows.length === 0}
          onClick={() => props.onEnqueueTargets(rows.map((row) => row.target))}
        >
          Enqueue
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={activeId === null || table.data?.smart}
          onClick={() =>
            activeId !== null &&
            sortEntries.mutate({ id: activeId, sort, direction, seed: Date.now() % 100_000 })
          }
        >
          Apply sort
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={activeId === null || table.data?.smart}
          onClick={() =>
            activeId !== null &&
            sortEntries.mutate({
              id: activeId,
              sort: 'shuffle',
              direction: 'asc',
              seed: Date.now() % 100_000,
            })
          }
        >
          Shuffle order
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={activeId === null}
          onClick={() =>
            activeId !== null &&
            clean.mutate({ id: activeId, removeDead: true, removeDuplicates: true })
          }
        >
          Remove dead + duplicates
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={activeId === null || !selectedRow || table.data?.smart}
          onClick={() => {
            if (activeId === null || !selectedRow) return;
            const index = (table.data?.rows ?? []).findIndex((row) => row.id === selectedRow.id);
            if (index >= 0) removeEntries.mutate({ id: activeId, indices: [index] });
          }}
        >
          Remove selected
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={activeId === null || table.data?.smart}
          onClick={() => activeId !== null && clearList.mutate({ id: activeId })}
        >
          Clear
        </Button>
        <Button size="sm" variant="outline" onClick={() => void exportPlaylist('m3u')}>
          <Download /> M3U
        </Button>
        <Button size="sm" variant="outline" onClick={() => void exportPlaylist('xspf')}>
          <Download /> XSPF
        </Button>
        <Button size="sm" variant="outline" onClick={() => importRef.current?.click()}>
          <Upload /> Import
        </Button>
        <input
          ref={importRef}
          type="file"
          accept=".m3u,.m3u8,.pls,.xspf,.asx,.wpl,.cue"
          className="hidden"
          aria-label="Import playlist file"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            importList.mutate({
              name: file.name.replace(/\.[^.]+$/, ''),
              fileName: file.name,
              text: await file.text(),
            });
            event.target.value = '';
          }}
        />
      </div>
      {selectedRow ? (
        <div className="flex flex-col gap-1 rounded border p-2">
          <span className="truncate text-xs text-muted-foreground">{selectedRow.target}</span>
          <Input
            value={metaTitle}
            onChange={(e) => setMetaTitle(e.target.value)}
            aria-label="Title"
          />
          <div className="flex gap-1">
            <Input
              value={metaArtist}
              onChange={(e) => setMetaArtist(e.target.value)}
              placeholder="Artist"
              aria-label="Artist"
            />
            <Input
              value={metaAlbum}
              onChange={(e) => setMetaAlbum(e.target.value)}
              placeholder="Album"
              aria-label="Album"
            />
            <ChoiceSelect
              aria-label="Rating"
              className="rounded border bg-transparent text-sm"
              value={selectedRow.rating}
              onValueChange={(event) =>
                metadata.mutate({ itemId: selectedRow.id, rating: Number(event) })
              }
            >
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}★
                </option>
              ))}
            </ChoiceSelect>
          </div>
          <div className="flex gap-1">
            <Button
              size="sm"
              onClick={() =>
                metadata.mutate({
                  itemId: selectedRow.id,
                  title: metaTitle,
                  artist: metaArtist,
                  album: metaAlbum,
                })
              }
            >
              Save metadata
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => props.onPlayNextTargets([selectedRow.target])}
            >
              Play next
            </Button>
          </div>
        </div>
      ) : null}

      {props.chapters.length > 0 ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Flag className="size-4" /> Chapters
            <span className="flex-1" />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const target = chapterStepTarget(props.chapters, props.positionSec, -1);
                if (target !== null) props.onSeek(target);
              }}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const target = chapterStepTarget(props.chapters, props.positionSec, 1);
                if (target !== null) props.onSeek(target);
              }}
            >
              Next
            </Button>
          </div>
          {props.chapters.map((chapter, index) => (
            <Button
              variant="secondary"
              size="default"
              key={`${chapter.startSec}-${chapter.endSec}-${chapter.title ?? ''}`}
              type="button"
              aria-current={index === currentChapter || undefined}
              data-highlight-active={index === currentChapter || undefined}
              className={`flex px-2 py-1 text-start text-sm hover:bg-accent ${index === currentChapter ? 'font-medium' : ''}`}
              onClick={() => props.onSeek(chapter.startSec)}
            >
              <span className="min-w-0 flex-1 truncate">
                {chapter.title?.trim() || `Chapter ${index + 1}`}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatDuration(chapter.startSec)}
              </span>
            </Button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1">
        <span className="flex items-center gap-1 text-sm font-medium">
          <Bookmark className="size-4" /> Bookmark file
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const result = await queryClient
              .fetchQuery(trpc.video.bookmarkExport.queryOptions({}))
              .catch((error) => {
                reportCaughtError('export video bookmarks', error);
                return null;
              });
            if (result) download('video-bookmarks.json', result.text);
          }}
        >
          <Download /> Export all
        </Button>
        <Button size="sm" variant="outline" onClick={() => bookmarkImportRef.current?.click()}>
          <Upload /> Import
        </Button>
        <input
          ref={bookmarkImportRef}
          type="file"
          accept=".json"
          className="hidden"
          aria-label="Import bookmarks file"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (file) importBookmarks.mutate({ text: await file.text() });
            event.target.value = '';
          }}
        />
      </div>
      {(bookmarks.data ?? []).map((bookmark) => (
        <div key={bookmark.id} className="flex items-center gap-1 text-sm">
          <Button
            variant="ghost"
            size="default"
            type="button"
            className="flex-1 truncate px-1 py-0.5 text-start hover:bg-accent"
            onClick={() => props.onSeek(bookmark.positionSec)}
          >
            {bookmark.name || formatDuration(bookmark.positionSec)}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const name = await promptText({
                title: 'Bookmark name',
                initialValue: bookmark.name,
              });
              if (name !== null) renameBookmark.mutate({ id: bookmark.id, name });
            }}
          >
            Rename
          </Button>
        </div>
      ))}
    </section>
  );
}
