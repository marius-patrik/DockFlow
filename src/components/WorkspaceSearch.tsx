import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Copy } from '@/components/AnimatedIcon';
import { PanelError } from '@/components/PanelStates';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/lib/auth-client';
import { writeClipboardText } from '@/lib/clipboard';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { FileTypeIcon } from '@/lib/file-icons';
import { requestLineReveal } from '@/lib/outline';
import { useSetting } from '@/lib/settings';
import { useTRPC } from '@/lib/trpc';
import { useActiveFilePath, useAppStore } from '@/store/app-store';

export type DensityVariant = 'compact' | 'comfortable';

/**
 * Workspace ripgrep results (filename + content matches via files.search),
 * shared by the Files tab search box and the sidebar Search view — the
 * input lives with the caller, density is the only difference. Clicking a
 * content match opens the file and reveals the matched line.
 */
export function WorkspaceSearchResults({
  query,
  density = 'comfortable',
}: {
  query: string;
  density?: DensityVariant;
}) {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const openFile = useAppStore((state) => state.openFile);
  const selectedFile = useActiveFilePath();
  const compact = density === 'compact';
  const maxResultsSetting = useSetting<number>('search.maxResults');
  const maxResults =
    typeof maxResultsSetting === 'number' && Number.isFinite(maxResultsSetting)
      ? Math.min(Math.max(Math.round(maxResultsSetting), 10), 20000)
      : 200;

  const search = useQuery({
    ...trpc.files.search.queryOptions({ query }),
    enabled: Boolean(session) && query.length >= 2,
  });

  useContextActions(['search-result'], (target) => {
    const path = target.payload.path;
    if (!path) return null;
    const line = target.payload.line ? Number(target.payload.line) : null;
    return [
      {
        id: 'search.open',
        label: line ? `Open at line ${line}` : 'Open',
        onSelect: () => {
          openFile(path);
          if (line) requestLineReveal(path, line);
        },
      },
      {
        id: 'search.copy-path',
        label: 'Copy path',
        icon: Copy,
        onSelect: () => void writeClipboardText(path, { source: 'File path' }),
      },
    ];
  });
  if (query.length < 2) return null;
  if (search.isPending) {
    return (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 p-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }
  if (search.isError) return <PanelError title="Search failed" error={search.error} />;
  if (search.data.results.length === 0) {
    return <p className="p-2 text-sm text-muted-foreground">No matches for “{query}”.</p>;
  }

  const open = (path: string, line: number | null) => {
    openFile(path);
    if (line) requestLineReveal(path, line);
  };

  return (
    <>
      {search.data.results.slice(0, maxResults).map((result) => {
        const name = result.path.split('/').pop() ?? result.path;
        const dir = result.path.slice(0, result.path.length - name.length).replace(/\/$/, '');
        const active = selectedFile === result.path;
        return (
          <button
            key={`${result.path}-${result.line ?? 'file'}-${result.preview}`}
            type="button"
            {...ctxAttrs('search-result', {
              path: result.path,
              line: result.line ? String(result.line) : undefined,
              label: name,
            })}
            data-highlight-active={active || undefined}
            onClick={() => open(result.path, result.line)}
            className={cn(
              'flex w-full min-w-0 flex-col items-start gap-0.5 rounded-md px-2 text-left hover:bg-accent',
              compact ? 'py-1' : 'py-1.5',
              active && 'bg-accent text-accent-foreground',
            )}
          >
            <span
              className={cn(
                'flex w-full min-w-0 items-center gap-1.5',
                compact ? 'text-[13px]' : 'text-sm',
              )}
            >
              <FileTypeIcon name={name} />
              <span className="min-w-0 truncate font-medium">{name}</span>
              {dir ? (
                <span className="min-w-0 truncate text-xs text-muted-foreground">{dir}</span>
              ) : null}
              {result.line ? (
                <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground">
                  :{result.line}
                </span>
              ) : null}
            </span>
            {result.preview && result.preview !== result.path ? (
              <span className="w-full truncate pl-6 font-mono text-xs text-muted-foreground">
                {result.preview}
              </span>
            ) : null}
          </button>
        );
      })}
    </>
  );
}
