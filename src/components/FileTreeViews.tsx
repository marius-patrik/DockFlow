/**
 * Files panel gallery + Miller-columns views (`explorer.viewMode`):
 * the same entries as the tree, as cards or as navigation columns.
 * Favourites pin above the gallery; tags and favourite stars render
 * on every card/row; context actions come from the tree's registry
 * via ctxAttrs, so both views share one menu.
 */
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { ctxAttrs } from '@/lib/context-target';
import { FileTypeIcon, FolderTypeIcon } from '@/lib/file-icons';
import { formatPreviewSize } from '@/lib/file-tree/format-preview-size';
import { useTRPC } from '@/lib/trpc';
import type { FileEntry } from './FileTreeShared';

export interface FileTreeViewsProps {
  mode: 'gallery' | 'columns';
  showHidden: boolean;
  favourites: readonly string[];
  tags: Record<string, string[]>;
  onToggleFavourite: (path: string) => void;
  onOpenFile: (path: string) => void;
}

function useEntries(path: string, showHidden: boolean) {
  const trpc = useTRPC();
  const query = useQuery(trpc.files.list.queryOptions(path ? { path } : {}));
  const entries = (query.data?.entries ?? []).filter(
    (entry) => showHidden || !entry.name.startsWith('.'),
  );
  return { ...query, entries };
}

function EntryMeta({
  entry,
  favourites,
  tags,
  onToggleFavourite,
}: {
  entry: FileEntry;
  favourites: readonly string[];
  tags: Record<string, string[]>;
  onToggleFavourite: (path: string) => void;
}) {
  const { t } = useTranslation();
  const favourite = favourites.includes(entry.path);
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1">
      <Button
        size="icon"
        variant="ghost"
        className="size-6 shrink-0"
        aria-pressed={favourite}
        aria-label={t(favourite ? 'panelStates.removeFavourite' : 'panelStates.addFavourite')}
        onClick={(event) => {
          event.stopPropagation();
          onToggleFavourite(entry.path);
        }}
      >
        <Star className={cn('size-3.5', favourite && 'fill-current text-warning')} />
      </Button>
      {(tags[entry.path] ?? []).map((tag) => (
        <span
          key={tag}
          className="rounded-full bg-accent px-1.5 py-0.5 text-mini text-accent-foreground"
        >
          {tag}
        </span>
      ))}
    </span>
  );
}

function GalleryView(props: FileTreeViewsProps) {
  const { t } = useTranslation();
  const [currentPath, setCurrentPath] = useState('');
  const { entries, isPending, isError, error } = useEntries(currentPath, props.showHidden);
  const favouriteEntries = props.favourites;
  if (isPending) return <Skeleton className="m-2 h-24" />;
  if (isError) return <p className="p-2 text-xs text-destructive">{error.message}</p>;
  const card = (entry: FileEntry) => (
    <div
      key={entry.path}
      {...ctxAttrs(entry.type === 'directory' ? 'folder' : 'file', {
        path: entry.path,
        name: entry.name,
        label: entry.name,
      })}
      className="flex min-w-0 flex-col gap-1 rounded-md border border-border p-2 hover:bg-accent"
    >
      <Button
        variant="plain"
        size="none"
        type="button"
        className="flex min-w-0 flex-col items-start gap-1 text-left"
        onClick={() =>
          entry.type === 'directory' ? setCurrentPath(entry.path) : props.onOpenFile(entry.path)
        }
      >
        {entry.type === 'directory' ? (
          <FolderTypeIcon name={entry.name} open={false} />
        ) : (
          <FileTypeIcon name={entry.name} />
        )}
        <span className="w-full min-w-0 truncate text-left text-sm">{entry.name}</span>
        <span className="text-caption text-muted-foreground">
          {entry.type === 'directory' ? 'Folder' : formatPreviewSize(entry.size)}
        </span>
      </Button>
      <EntryMeta entry={entry} {...props} />
    </div>
  );
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-2 p-2 pb-8">
        {currentPath ? (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-xs"
              onClick={() => setCurrentPath(currentPath.split('/').slice(0, -1).join('/'))}
            >
              <ChevronLeft className="size-3.5" /> {t('panelStates.back')}
            </Button>
            <span className="min-w-0 truncate font-mono text-caption text-muted-foreground">
              {currentPath}
            </span>
          </div>
        ) : favouriteEntries.length > 0 ? (
          <div className="grid gap-1">
            <p className="text-caption font-medium tracking-wide text-muted-foreground uppercase">
              {t('panelStates.favourites')} ({favouriteEntries.length})
            </p>
            <div className="flex flex-wrap gap-1">
              {favouriteEntries.map((path) => (
                <Button
                  key={path}
                  size="sm"
                  variant="outline"
                  className="h-6 max-w-full px-1.5 text-xs"
                  onClick={() => props.onOpenFile(path)}
                >
                  <Star className="size-3 fill-current text-warning" />
                  <span className="min-w-0 truncate">{path}</span>
                </Button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
          {entries.map(card)}
        </div>
      </div>
    </ScrollArea>
  );
}

function Column({
  path,
  selectedPath,
  onSelectFolder,
  ...props
}: FileTreeViewsProps & {
  path: string;
  selectedPath: string | null;
  onSelectFolder: (path: string) => void;
}) {
  const { entries, isPending } = useEntries(path, props.showHidden);
  return (
    <div className="flex w-56 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border p-1">
      {isPending ? (
        <Skeleton className="h-16" />
      ) : (
        entries.map((entry) => (
          <div
            key={entry.path}
            {...ctxAttrs(entry.type === 'directory' ? 'folder' : 'file', {
              path: entry.path,
              name: entry.name,
              label: entry.name,
            })}
            data-highlight-active={selectedPath === entry.path || undefined}
            className={cn(
              'flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 hover:bg-accent',
              selectedPath === entry.path && 'bg-accent text-accent-foreground',
            )}
          >
            <Button
              variant="plain"
              size="none"
              type="button"
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-sm"
              onClick={() =>
                entry.type === 'directory'
                  ? onSelectFolder(entry.path)
                  : props.onOpenFile(entry.path)
              }
            >
              {entry.type === 'directory' ? (
                <FolderTypeIcon name={entry.name} open={selectedPath === entry.path} />
              ) : (
                <FileTypeIcon name={entry.name} />
              )}
              <span className="min-w-0 flex-1 truncate text-left">{entry.name}</span>
              {entry.type === 'directory' ? (
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              ) : null}
            </Button>
            <EntryMeta entry={entry} {...props} />
          </div>
        ))
      )}
    </div>
  );
}

function ColumnsView(props: FileTreeViewsProps) {
  const [trail, setTrail] = useState<string[]>(['']);
  const selectFolder = (depth: number, path: string) =>
    setTrail((current) => [...current.slice(0, depth + 1), path]);
  return (
    <div className="flex min-h-0 flex-1 overflow-x-auto">
      {trail.map((path, depth) => (
        <Column
          key={path || '<root>'}
          {...props}
          path={path}
          selectedPath={trail[depth + 1] ?? null}
          onSelectFolder={(next) => selectFolder(depth, next)}
        />
      ))}
    </div>
  );
}

export function FileTreeViews(props: FileTreeViewsProps) {
  return props.mode === 'gallery' ? <GalleryView {...props} /> : <ColumnsView {...props} />;
}
