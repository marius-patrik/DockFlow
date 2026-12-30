import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  Folder,
  FolderOpen,
  ListPlus,
  Pin,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { normalizeOpenWithOptions } from '@/lib/normalize-open-with-options';
import { parseTimeSpec } from '@/lib/parse-time-spec';
import { searchRecentMedia } from '@/lib/search-recent-media';
import { useTRPC } from '@/lib/trpc';
import type { OpenWithOptions, QueueItem, RecentMedia } from '@/lib/video-open';

/** Video slice 8 (parity §1): open dialog (workspace folder browser,
 * multi-select, media/all-files filter), queue with next/previous +
 * loop, recent media (pin/remove/clear/search), open-with options
 * (start/end time, rate, external subtitle, play-and-pause). */

export function VideoOpenSection({
  queue,
  queueIndex,
  loop,
  recent,
  onPlayTargets,
  onEnqueueTargets,
  onPlayQueueIndex,
  onNext,
  onPrevious,
  onLoopChange,
  onRecentChange,
  onPlayRecent,
}: {
  queue: QueueItem[];
  queueIndex: number;
  loop: 'off' | 'one' | 'all';
  recent: RecentMedia[];
  onPlayTargets: (targets: string[], options: OpenWithOptions) => void;
  onEnqueueTargets: (targets: string[]) => void;
  onPlayQueueIndex: (index: number) => void;
  onNext: () => void;
  onPrevious: () => void;
  onLoopChange: (loop: 'off' | 'one' | 'all') => void;
  onRecentChange: (recent: RecentMedia[]) => void;
  onPlayRecent: (item: RecentMedia) => void;
}) {
  const trpc = useTRPC();
  const [folder, setFolder] = useState('.');
  const [allFiles, setAllFiles] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [startSpec, setStartSpec] = useState('');
  const [endSpec, setEndSpec] = useState('');
  const [rate, setRate] = useState('1');
  const [subtitlePath, setSubtitlePath] = useState('');
  const [playAndPause, setPlayAndPause] = useState(false);
  const [recentSearch, setRecentSearch] = useState('');
  const browse = useQuery(trpc.video.browseOpenable.queryOptions({ folder, allFiles }));
  const inspect = useMutation(trpc.video.inspectSource.mutationOptions());

  const options = () =>
    normalizeOpenWithOptions({
      startSec: parseTimeSpec(startSpec),
      endSec: parseTimeSpec(endSpec),
      rate: Number(rate) || 1,
      subtitlePath: subtitlePath || null,
      playAndPause,
    });

  const toggleSelected = (path: string) =>
    setSelected((prior) => {
      const next = new Set(prior);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const inspectFile = async (path: string) => {
    const result = await inspect.mutateAsync({ path }).catch((error) => {
      reportCaughtError('inspect video file', error);
      return null;
    });
    if (result && result.state !== 'ok') toast.add({ title: result.message });
    return result;
  };

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <FolderOpen className="size-4" /> Open
      </div>
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Parent folder"
          disabled={browse.data?.parent === null || browse.data?.parent === undefined}
          onClick={() => setFolder(browse.data?.parent || '.')}
        >
          <ChevronLeft />
        </Button>
        <span className="min-w-0 flex-1 truncate">{browse.data?.folder || 'workspace root'}</span>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={allFiles}
            onChange={(event) => setAllFiles(event.target.checked)}
          />
          All files
        </label>
      </div>
      <div className="max-h-56 overflow-y-auto rounded border">
        {(browse.data?.folders ?? []).map((entry) => (
          <Button
            variant="row"
            size="sm"
            key={entry.path}
            type="button"
            className="flex w-full items-center gap-2 px-2 py-1 text-start text-sm hover:bg-accent"
            onClick={() => setFolder(entry.path)}
          >
            <Folder className="size-4 shrink-0" />
            <span className="truncate">{entry.name}</span>
          </Button>
        ))}
        {(browse.data?.files ?? []).map((entry) => (
          <label
            key={entry.path}
            className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-sm hover:bg-accent"
          >
            <input
              type="checkbox"
              checked={selected.has(entry.path)}
              onChange={() => toggleSelected(entry.path)}
            />
            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
            <span className="text-xs text-muted-foreground">
              {entry.playlist ? 'playlist' : `${Math.round(entry.sizeBytes / 1024)} KB`}
            </span>
          </label>
        ))}
        {browse.data && browse.data.folders.length === 0 && browse.data.files.length === 0 ? (
          <p className="px-2 py-1 text-sm text-muted-foreground">No media here.</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          disabled={selected.size === 0}
          onClick={async () => {
            const targets = [...selected];
            if (targets.length === 1) await inspectFile(targets[0] ?? '');
            onPlayTargets(targets, options());
            setSelected(new Set());
          }}
        >
          <Play /> Play{selected.size > 1 ? ` (${selected.size})` : ''}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={selected.size === 0}
          onClick={() => {
            onEnqueueTargets([...selected]);
            setSelected(new Set());
          }}
        >
          <ListPlus /> Enqueue
        </Button>
        <Button size="sm" variant="outline" onClick={() => onPlayTargets([folder], options())}>
          Play folder
        </Button>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Open with options</summary>
        <div className="mt-1 flex flex-col gap-1">
          <div className="flex gap-1">
            <Input
              value={startSpec}
              onChange={(event) => setStartSpec(event.target.value)}
              placeholder="Start 1:30"
              aria-label="Start time"
            />
            <Input
              value={endSpec}
              onChange={(event) => setEndSpec(event.target.value)}
              placeholder="End 2:00"
              aria-label="End time"
            />
            <Input
              value={rate}
              onChange={(event) => setRate(event.target.value)}
              placeholder="Rate"
              aria-label="Playback rate"
              className="w-16"
            />
          </div>
          <Input
            value={subtitlePath}
            onChange={(event) => setSubtitlePath(event.target.value)}
            placeholder="External subtitle .srt/.vtt path"
            aria-label="External subtitle path"
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={playAndPause}
              onChange={(event) => setPlayAndPause(event.target.checked)}
            />
            Open paused at start
          </label>
        </div>
      </details>
      {queue.length > 0 ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1 text-sm font-medium">
            Queue ({queueIndex + 1}/{queue.length})
            <span className="flex-1" />
            <Button size="icon" variant="ghost" aria-label="Previous" onClick={onPrevious}>
              <SkipBack />
            </Button>
            <Button size="icon" variant="ghost" aria-label="Next" onClick={onNext}>
              <SkipForward />
            </Button>
            <Button
              size="sm"
              variant={loop === 'off' ? 'ghost' : 'secondary'}
              onClick={() => onLoopChange(loop === 'off' ? 'all' : loop === 'all' ? 'one' : 'off')}
            >
              <Repeat /> {loop}
            </Button>
          </div>
          <div className="max-h-40 overflow-y-auto">
            {queue.map((item, index) => (
              <Button
                variant="secondary"
                size="default"
                key={item.target}
                type="button"
                aria-current={index === queueIndex || undefined}
                data-highlight-active={index === queueIndex || undefined}
                className={`flex w-full px-2 py-1 text-start text-sm hover:bg-accent ${index === queueIndex ? 'font-medium' : ''}`}
                onClick={() => onPlayQueueIndex(index)}
              >
                <span className="truncate">{item.title}</span>
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {recent.length > 0 ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1 text-sm font-medium">
            Recent
            <span className="flex-1" />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onRecentChange(recent.filter((item) => item.pinned))}
            >
              Clear
            </Button>
          </div>
          <Input
            value={recentSearch}
            onChange={(event) => setRecentSearch(event.target.value)}
            placeholder="Search recent"
            aria-label="Search recent media"
          />
          {searchRecentMedia(recent, recentSearch).map((item) => (
            <div key={item.target} className="flex items-center gap-1 text-sm">
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="min-w-0 flex-1 truncate px-1 py-0.5 text-start hover:bg-accent"
                onClick={() => onPlayRecent(item)}
              >
                {item.title}
              </Button>
              <Button
                size="icon"
                variant={item.pinned ? 'secondary' : 'ghost'}
                aria-label={item.pinned ? 'Unpin' : 'Pin'}
                onClick={() =>
                  onRecentChange(
                    recent.map((entry) =>
                      entry.target === item.target ? { ...entry, pinned: !entry.pinned } : entry,
                    ),
                  )
                }
              >
                <Pin />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Remove from recent"
                onClick={() =>
                  onRecentChange(recent.filter((entry) => entry.target !== item.target))
                }
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Drop files, folders or URLs onto the player, or paste a stream URL / path / magnet link.
      </p>
    </section>
  );
}
