import { applyReplacement } from '@dockflow/plugin-explorer/functions/workspace-search/apply-replacement';
import { groupSearchResults } from '@dockflow/plugin-explorer/functions/workspace-search/group-search-results';
import { highlightSegments } from '@dockflow/plugin-explorer/functions/workspace-search/highlight-segments';
import type {
  SearchMatchResult,
  WorkspaceSearchOptions,
} from '@dockflow/plugin-explorer/functions/workspace-search/search-options';
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';
import { Copy } from '@/components/AnimatedIcon';
import { PanelError } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/lib/auth-client';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { writeClipboardText } from '@/lib/clipboard';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { FileTypeIcon } from '@/lib/file-icons';
import { requestLineReveal } from '@/lib/outline';
import { nextRenderCount, RENDER_CHUNK } from '@/lib/perf/next-render-count';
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
  options,
  grouped = false,
  data,
  dismissed,
  onDismiss,
  collapsedPaths,
  onToggleGroup,
  replacePreview,
}: {
  query: string;
  density?: DensityVariant | undefined;
  options?: WorkspaceSearchOptions | undefined;
  grouped?: boolean | undefined;
  /** Pre-fetched results (Search view owns the query for counts/replace). */
  data?: { results: SearchMatchResult[]; truncated?: boolean | undefined } | undefined;
  /** Dismissed match keys (`path:line`) or file paths. */
  dismissed?: ReadonlySet<string>;
  onDismiss?: (key: string) => void;
  /** Group paths currently collapsed (grouped mode). */
  collapsedPaths?: ReadonlySet<string>;
  onToggleGroup?: (path: string) => void;
  /**
   * Replace preview: each match shows its replaced line (per-match
   * diff) and a replace-single action when the caller provides one.
   */
  replacePreview?:
    | {
        replacement: string;
        onReplaceSingle?: (result: SearchMatchResult) => void | undefined;
      }
    | undefined;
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
    ...trpc.files.search.queryOptions({ query, options }),
    enabled: !data && Boolean(session) && query.length >= 2,
  });
  const results = (data ?? search.data)?.results ?? [];
  const visible = results.filter(
    (result) =>
      !dismissed?.has(result.path) && !dismissed?.has(`${result.path}:${result.line ?? ''}`),
  );

  // Chunked mounting (UX §10, TODO row 45): variable-height match
  // rows mount RENDER_CHUNK at a time as the reader scrolls, so a
  // 20k-result search never mounts (or highlights) in one burst and
  // appending below the viewport keeps the scroll anchor stable.
  const cappedTotal = Math.min(visible.length, maxResults);
  const [renderCount, setRenderCount] = useState(RENDER_CHUNK);
  const [chunkQuery, setChunkQuery] = useState(query);
  if (chunkQuery !== query) {
    setChunkQuery(query);
    setRenderCount(RENDER_CHUNK);
  }
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const shownCount = Math.min(renderCount, cappedTotal);
  const hasMore = shownCount < cappedTotal;
  useEffect(() => {
    // shownCount is a trigger only: after each chunk mounts the sentinel
    // moves, and re-observing it forces an initial intersection callback
    // (a still-visible sentinel would otherwise never refire).
    void [shownCount];
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRenderCount((current) => nextRenderCount(current, cappedTotal));
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, cappedTotal, shownCount]);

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
          if (line) requestLineReveal(path, line, { query, options: options ?? {} });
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
  if (!data && search.isPending) {
    return (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 p-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }
  if (!data && search.isError) return <PanelError title="Search failed" error={search.error} />;
  if (visible.length === 0) {
    return <p className="p-2 text-sm text-muted-foreground">No matches for “{query}”.</p>;
  }

  const open = (path: string, line: number | null) => {
    openFile(path);
    if (line) requestLineReveal(path, line, { query, options: options ?? {} });
  };

  const renderPreview = (result: SearchMatchResult) => {
    let offset = 0;
    return highlightSegments(result.preview, query, options ?? {}).map((segment) => {
      const key = `${offset}-${segment.text}`;
      offset += segment.text.length;
      return segment.match ? (
        <mark key={key}>{segment.text}</mark>
      ) : (
        <span key={key}>{segment.text}</span>
      );
    });
  };

  const renderContext = (result: SearchMatchResult, side: 'before' | 'after') => {
    const lines = side === 'before' ? result.contextBefore : result.contextAfter;
    if (!lines || lines.length === 0) return null;
    return lines.map((entry) => (
      <span
        key={`${side}-${entry.line}`}
        className={cn(
          'w-full truncate font-mono text-xs text-[var(--search-context-foreground,var(--muted-foreground))] opacity-70',
          !grouped && 'ps-6',
        )}
      >
        <span className="me-1.5 opacity-70">{entry.line}</span>
        {entry.preview}
      </span>
    ));
  };

  const renderMatch = (result: SearchMatchResult) => {
    const name = result.path.split('/').pop() ?? result.path;
    const dir = result.path.slice(0, result.path.length - name.length).replace(/\/$/, '');
    const active = selectedFile === result.path;
    return (
      <div
        key={`${result.path}-${result.line ?? 'file'}-${result.preview}`}
        className="group relative"
      >
        <Button
          variant="row"
          size="none"
          type="button"
          {...ctxAttrs('search-result', {
            path: result.path,
            line: result.line ? String(result.line) : undefined,
            label: name,
          })}
          data-highlight-active={active || undefined}
          data-search-result
          onClick={() => open(result.path, result.line)}
          className={cn(
            'flex w-full min-w-0 flex-col items-start gap-0.5 rounded-md px-2 text-start hover:bg-accent',
            compact ? 'py-1' : 'py-1.5',
          )}
        >
          {!grouped ? (
            <span
              className={cn(
                'flex w-full min-w-0 items-center gap-1.5',
                compact ? 'text-sm' : 'text-sm',
              )}
            >
              <FileTypeIcon name={name} />
              <span className="min-w-0 truncate font-medium">{name}</span>
              {dir ? (
                <span className="min-w-0 truncate text-xs text-muted-foreground">{dir}</span>
              ) : null}
              {result.line ? (
                <span className="ms-auto shrink-0 font-mono text-mini text-muted-foreground">
                  :{result.line}
                </span>
              ) : null}
            </span>
          ) : null}
          {renderContext(result, 'before')}
          {result.preview && result.preview !== result.path ? (
            <span
              className={cn(
                'w-full truncate font-mono text-xs text-muted-foreground',
                !grouped && 'ps-6',
              )}
            >
              {result.line ? <span className="me-1.5 opacity-70">{result.line}</span> : null}
              {renderPreview(result)}
            </span>
          ) : null}
          {renderContext(result, 'after')}
          {replacePreview && result.line !== null && result.preview
            ? (() => {
                let replaced: string | null = null;
                try {
                  const outcome = applyReplacement(
                    result.preview,
                    query,
                    replacePreview.replacement,
                    options ?? {},
                  );
                  if (outcome.count > 0) replaced = outcome.content;
                } catch (error) {
                  ignoreCaughtError(
                    'preview workspace search replacement',
                    error,
                    'an invalid replacement pattern previews as no replacement',
                  );
                  replaced = null;
                }
                return replaced !== null && replaced !== result.preview ? (
                  <span className="w-full truncate ps-6 font-mono text-xs text-muted-foreground">
                    <span aria-hidden="true">→ </span>
                    <span className="line-through opacity-60">{result.preview}</span>{' '}
                    <span className="text-foreground">{replaced}</span>
                  </span>
                ) : null;
              })()
            : null}
        </Button>
        {replacePreview?.onReplaceSingle && result.line !== null ? (
          <Button
            variant="ghost"
            size="default"
            type="button"
            aria-label="Replace this match"
            onClick={() => replacePreview.onReplaceSingle?.(result)}
            className="absolute top-0.5 end-6 hidden rounded px-1 text-caption text-muted-foreground hover:bg-accent group-hover:block"
          >
            Replace
          </Button>
        ) : null}
        {onDismiss ? (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-label="Dismiss match"
            onClick={() => onDismiss(`${result.path}:${result.line ?? ''}`)}
            className="absolute top-0.5 end-0.5 hidden rounded px-1 text-xs text-muted-foreground hover:bg-accent group-hover:block"
          >
            ×
          </Button>
        ) : null}
      </div>
    );
  };

  const footer = hasMore ? (
    <div ref={sentinelRef} className="flex justify-center p-2">
      <Button
        variant="ghost"
        size="sm"
        type="button"
        onClick={() => setRenderCount((current) => nextRenderCount(current, cappedTotal))}
        className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent"
      >
        Show more results ({shownCount} of {cappedTotal})
      </Button>
    </div>
  ) : null;

  if (!grouped) {
    return (
      <>
        {visible.slice(0, shownCount).map(renderMatch)}
        {footer}
      </>
    );
  }
  return (
    <>
      {groupSearchResults(visible.slice(0, shownCount)).map((group) => {
        const name = group.path.split('/').pop() ?? group.path;
        const dir = group.path.slice(0, group.path.length - name.length).replace(/\/$/, '');
        return (
          <div key={group.path} className="min-w-0">
            <div className="group flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 py-1">
              {onToggleGroup ? (
                <Button
                  variant="ghost"
                  size="default"
                  type="button"
                  aria-label={collapsedPaths?.has(group.path) ? 'Expand file' : 'Collapse file'}
                  aria-expanded={!collapsedPaths?.has(group.path)}
                  onClick={() => onToggleGroup(group.path)}
                  className="shrink-0 rounded px-0.5 text-mini text-muted-foreground hover:bg-accent"
                >
                  {collapsedPaths?.has(group.path) ? '▸' : '▾'}
                </Button>
              ) : null}
              <Button
                variant="plain"
                size="none"
                type="button"
                onClick={() => open(group.path, group.matches[0]?.line ?? null)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-start text-sm"
              >
                <FileTypeIcon name={name} />
                <span className="min-w-0 truncate font-medium">{name}</span>
                {dir ? (
                  <span className="min-w-0 truncate text-xs text-muted-foreground">{dir}</span>
                ) : null}
                <span className="ms-auto shrink-0 rounded-full bg-muted px-1.5 text-mini text-muted-foreground">
                  {group.matches.length}
                </span>
              </Button>
              {onDismiss ? (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  aria-label="Dismiss file"
                  onClick={() => onDismiss(group.path)}
                  className="hidden rounded px-1 text-xs text-muted-foreground hover:bg-accent group-hover:block"
                >
                  ×
                </Button>
              ) : null}
            </div>
            {collapsedPaths?.has(group.path) ? null : (
              <div className="ps-6">{group.matches.map(renderMatch)}</div>
            )}
          </div>
        );
      })}
      {footer}
    </>
  );
}
