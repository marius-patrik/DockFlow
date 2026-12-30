import { effectiveCaseSensitive } from '@dockflow/plugin-explorer/functions/workspace-search/effective-case-sensitive';
import { filterOpenEditors } from '@dockflow/plugin-explorer/functions/workspace-search/filter-open-editors';
import { nextSearchResultIndex } from '@dockflow/plugin-explorer/functions/workspace-search/next-search-result-index';
import { resolveSearchSettings } from '@dockflow/plugin-explorer/functions/workspace-search/resolve-search-settings';
import type { WorkspaceSearchOptions } from '@dockflow/plugin-explorer/functions/workspace-search/search-options';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppSearchInput } from '@/components/AppSearchInput';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from '@/components/ui/toast';
import { WorkspaceSearchResults } from '@/components/WorkspaceSearch';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { openSearchEditor } from '@/lib/layout';
import { useSetting } from '@/lib/settings';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

const HISTORY_KEY = 'dockflow-search-history-v1';

function loadHistory(): string[] {
  try {
    const parsed: unknown = JSON.parse(readScopedMirror(HISTORY_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 20)
      : [];
  } catch (error) {
    ignoreCaughtError('read search history', error, 'an unreadable search history reads as empty');
    return [];
  }
}

function Toggle({
  label,
  title,
  active,
  onClick,
}: {
  label: string;
  title: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Tip content={title}>
      <Button
        variant="secondary"
        size="default"
        type="button"
        aria-pressed={active}
        aria-label={title}
        onClick={onClick}
        className={cn(
          'rounded px-1 font-mono text-caption leading-row text-muted-foreground hover:bg-accent',
          active &&
            'bg-accent text-accent-foreground outline outline-(length:--border-width) outline-ring',
        )}
      >
        {label}
      </Button>
    </Tip>
  );
}

/**
 * Workspace Search view (VS Code §10): case/whole-word/regex toggles,
 * files to include/exclude, ignore-files + follow-symlinks switches,
 * open-editors-only, collapse/expand all, clear/refresh, replace with
 * dry-run preview counts + per-match diff + replace-single, grouped
 * highlighted results with dismiss, and search history. Defaults come
 * from the general `search.*` settings (VS Code §28); all processing
 * is server-side (files.search / files.replaceInFiles, auto-MCP).
 */
export function SearchView() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regex, setRegex] = useState(false);
  const settings = resolveSearchSettings({
    exclude: useSetting('search.exclude'),
    useIgnoreFiles: useSetting('search.useIgnoreFiles'),
    followSymlinks: useSetting('search.followSymlinks'),
    smartCase: useSetting('search.smartCase'),
    seedOnFocus: useSetting('search.seedOnFocus'),
  });
  const maxResultsSetting = useSetting<number>('search.maxResults');
  const openFiles = useAppStore((state) => state.openFiles);
  const [include, setInclude] = useState('');
  const [exclude, setExclude] = useState(settings.exclude);
  const [useIgnoreFiles, setUseIgnoreFiles] = useState(settings.useIgnoreFiles);
  const [followSymlinks, setFollowSymlinks] = useState(settings.followSymlinks);
  const [openEditorsOnly, setOpenEditorsOnly] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [history, setHistory] = useState<string[]>(loadHistory);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 300);
    return () => clearTimeout(timer);
  }, [input]);
  // Replace-in-files command (search.show-replace): open the replace
  // row and focus it.
  useEffect(() => {
    const onShowReplace = () => {
      setShowReplace(true);
      requestAnimationFrame(() => {
        document.querySelector<HTMLInputElement>('[data-search-replace-input]')?.focus();
      });
    };
    window.addEventListener('dockflow:search-replace', onShowReplace);
    return () => window.removeEventListener('dockflow:search-replace', onShowReplace);
  }, []);
  useEffect(() => {
    void [query]; // trigger only: reset dismissals per query
    setDismissed(new Set());
    setCollapsed(new Set());
  }, [query]);

  const options: WorkspaceSearchOptions = useMemo(
    () => ({
      caseSensitive: effectiveCaseSensitive(query, caseSensitive, settings.smartCase),
      wholeWord,
      regex,
      include: include.trim() || undefined,
      exclude: exclude.trim() || undefined,
      useIgnoreFiles,
      followSymlinks,
      maxResults:
        typeof maxResultsSetting === 'number' && Number.isFinite(maxResultsSetting)
          ? Math.min(Math.max(Math.round(maxResultsSetting), 10), 2000)
          : 200,
    }),
    [
      query,
      caseSensitive,
      settings.smartCase,
      wholeWord,
      regex,
      include,
      exclude,
      useIgnoreFiles,
      followSymlinks,
      maxResultsSetting,
    ],
  );

  const search = useQuery({
    ...trpc.files.search.queryOptions({ query, options }),
    enabled: Boolean(session) && query.length >= 2,
  });
  const allResults = search.data?.results ?? [];
  const results = openEditorsOnly ? filterOpenEditors(allResults, openFiles) : allResults;
  const matchCount = results.filter(
    (result) =>
      result.line !== null &&
      !dismissed.has(result.path) &&
      !dismissed.has(`${result.path}:${result.line}`),
  ).length;
  const fileCount = new Set(results.map((result) => result.path)).size;

  const replace = useMutation(
    trpc.files.replaceInFiles.mutationOptions({
      onSuccess: (result) => {
        if (result.dryRun) {
          toast.add({
            title: t('searchView.replacePreview', {
              defaultValue: '{{count}} replacements in {{files}} files',
              count: result.total,
              files: result.files.length,
            }),
          });
        } else {
          toast.add({
            title: t('searchView.replaced', {
              defaultValue: 'Replaced {{count}} occurrences in {{files}} files',
              count: result.total,
              files: result.files.length,
            }),
          });
          fireAndForget(
            'invalidate all queries after search replace',
            queryClient.invalidateQueries(),
          );
        }
      },
      onError: (error) =>
        toast.add({
          title: t('searchView.replaceFailed', { defaultValue: 'Replace failed' }),
          description: error.message,
        }),
    }),
  );

  const runReplace = (dryRun: boolean) => {
    const paths = [
      ...new Set(
        results
          .filter((result) => result.line !== null && !dismissed.has(result.path))
          .map((result) => result.path),
      ),
    ];
    replace.mutate({ query, replacement, options, paths, dryRun });
  };

  const runReplaceSingle = (result: { path: string; line: number | null }) => {
    if (result.line === null) return;
    replace.mutate({
      query,
      replacement,
      options,
      dryRun: false,
      single: { path: result.path, line: result.line },
    });
  };

  const clearSearch = () => {
    setInput('');
    setQuery('');
    setDismissed(new Set());
    setCollapsed(new Set());
  };

  const remember = (value: string) => {
    if (value.length < 2) return;
    const next = [value, ...history.filter((item) => item !== value)].slice(0, 20);
    setHistory(next);
    writeScopedMirror(HISTORY_KEY, JSON.stringify(next));
  };

  if (!session) {
    return <p className="px-2 py-1 text-xs text-muted-foreground">Sign in to search.</p>;
  }
  return (
    // <search> landmark: ArrowUp/Down delegation moves between the
    // result rows, which stay Tab-reachable themselves.
    <search
      aria-label={t('searchInWorkspace', { defaultValue: 'Search in workspace…' })}
      className="flex h-full min-h-0 w-full min-w-0 flex-col"
      onKeyDown={(event) => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-search-result]')];
        if (rows.length === 0) return;
        event.preventDefault();
        const current = rows.indexOf(document.activeElement as HTMLElement);
        const next = nextSearchResultIndex(
          current,
          rows.length,
          event.key === 'ArrowDown' ? 1 : -1,
        );
        rows[next]?.focus();
        rows[next]?.scrollIntoView({ block: 'nearest' });
      }}
    >
      <div className="min-w-0 shrink-0 space-y-1 p-1.5 pb-1">
        <AppSearchInput
          value={input}
          onValueChange={setInput}
          onFocus={() => {
            if (!settings.seedOnFocus || input) return;
            const selected = window.getSelection()?.toString().trim() ?? '';
            if (selected && !selected.includes('\n')) setInput(selected.slice(0, 200));
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') remember(input.trim());
          }}
          placeholder={t('searchInWorkspace', { defaultValue: 'Search in workspace…' })}
          ariaLabel={t('searchInWorkspace', { defaultValue: 'Search in workspace…' })}
          inputClassName="pe-20"
          list="dockflow-search-history"
        >
          <datalist id="dockflow-search-history">
            {history.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          <div className="absolute top-1/2 end-1 flex -translate-y-1/2 items-center gap-0.5">
            <Toggle
              label="Aa"
              title={t('searchView.matchCase', { defaultValue: 'Match case' })}
              active={caseSensitive}
              onClick={() => setCaseSensitive(!caseSensitive)}
            />
            <Toggle
              label="ab|"
              title={t('searchView.wholeWord', { defaultValue: 'Match whole word' })}
              active={wholeWord}
              onClick={() => setWholeWord(!wholeWord)}
            />
            <Toggle
              label=".*"
              title={t('searchView.regex', { defaultValue: 'Use regular expression' })}
              active={regex}
              onClick={() => setRegex(!regex)}
            />
          </div>
        </AppSearchInput>
        <div className="flex items-center gap-1 text-caption text-muted-foreground">
          <Button
            variant="ghost"
            size="default"
            type="button"
            className="rounded px-1 py-0.5 hover:bg-accent"
            aria-expanded={showReplace}
            onClick={() => setShowReplace(!showReplace)}
          >
            {t('searchView.replaceToggle', { defaultValue: 'Replace' })}
          </Button>
          <Button
            variant="ghost"
            size="default"
            type="button"
            className="rounded px-1 py-0.5 hover:bg-accent"
            aria-expanded={showFilters}
            onClick={() => setShowFilters(!showFilters)}
          >
            {t('searchView.filtersToggle', { defaultValue: 'Files to include/exclude' })}
          </Button>
          {query.length >= 2 ? (
            <>
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="rounded px-1 py-0.5 hover:bg-accent"
                onClick={() => setCollapsed(new Set(results.map((result) => result.path)))}
              >
                {t('searchCollapseAll', { defaultValue: 'Collapse all' })}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="rounded px-1 py-0.5 hover:bg-accent"
                onClick={() => setCollapsed(new Set())}
              >
                {t('searchExpandAll', { defaultValue: 'Expand all' })}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="rounded px-1 py-0.5 hover:bg-accent"
                onClick={() => void search.refetch()}
              >
                {t('searchRefresh', { defaultValue: 'Refresh' })}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="rounded px-1 py-0.5 hover:bg-accent"
                onClick={clearSearch}
              >
                {t('searchClear', { defaultValue: 'Clear search results' })}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="rounded px-1 py-0.5 hover:bg-accent"
                onClick={() =>
                  openSearchEditor({
                    query,
                    caseSensitive,
                    wholeWord,
                    regex,
                    include,
                    exclude,
                  })
                }
              >
                {t('searchEditor.open')}
              </Button>
            </>
          ) : null}
          {query.length >= 2 && !search.isPending ? (
            <span className="ms-auto" role="status" aria-live="polite">
              {t('searchView.summary', {
                defaultValue: '{{count}} results in {{files}} files',
                count: matchCount,
                files: fileCount,
              })}
              {search.data?.truncated ? ' (truncated)' : ''}
            </span>
          ) : null}
        </div>
        {showReplace ? (
          <div className="flex min-w-0 items-center gap-1">
            <Input
              data-search-replace-input
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
              placeholder={t('searchView.replacePlaceholder', { defaultValue: 'Replace…' })}
              aria-label={t('searchView.replacePlaceholder', { defaultValue: 'Replace…' })}
              className="h-8 min-w-0 flex-1 text-sm"
            />
            <Button
              variant="ghost"
              size="sm"
              type="button"
              disabled={query.length < 2 || replace.isPending}
              onClick={() => runReplace(true)}
              className="shrink-0 rounded-md px-2 py-1 text-xs hover:bg-accent disabled:opacity-50"
            >
              {t('searchView.preview', { defaultValue: 'Preview' })}
            </Button>
            <Button
              variant="default"
              size="sm"
              type="button"
              disabled={query.length < 2 || replace.isPending}
              onClick={() => runReplace(false)}
              className="shrink-0 rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground disabled:opacity-50"
            >
              {t('searchView.replaceAll', { defaultValue: 'Replace all' })}
            </Button>
          </div>
        ) : null}
        {showFilters ? (
          <div className="space-y-1">
            <Input
              value={include}
              onChange={(event) => setInclude(event.target.value)}
              placeholder={t('searchView.include', {
                defaultValue: 'Files to include (e.g. packages/client/src/**, *.md)',
              })}
              aria-label={t('searchView.include', {
                defaultValue: 'Files to include (e.g. packages/client/src/**, *.md)',
              })}
              className="h-7 text-xs"
            />
            <Input
              value={exclude}
              onChange={(event) => setExclude(event.target.value)}
              placeholder={t('searchView.exclude', {
                defaultValue: 'Files to exclude (e.g. **/dist/**)',
              })}
              aria-label={t('searchView.exclude', {
                defaultValue: 'Files to exclude (e.g. **/dist/**)',
              })}
              className="h-7 text-xs"
            />
            <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
              <input
                type="checkbox"
                checked={useIgnoreFiles}
                onChange={(event) => setUseIgnoreFiles(event.target.checked)}
              />
              {t('searchView.useIgnore', { defaultValue: 'Use .gitignore / exclude settings' })}
            </label>
            <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
              <input
                type="checkbox"
                checked={openEditorsOnly}
                onChange={(event) => setOpenEditorsOnly(event.target.checked)}
              />
              {t('searchOpenEditorsOnly', { defaultValue: 'Search in open editors only' })}
            </label>
            <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
              <input
                type="checkbox"
                checked={followSymlinks}
                onChange={(event) => setFollowSymlinks(event.target.checked)}
              />
              {t('searchView.followSymlinks', { defaultValue: 'Follow symlinks' })}
            </label>
          </div>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="min-w-0 p-1">
          {query.length >= 2 ? (
            <WorkspaceSearchResults
              query={query}
              density="compact"
              options={options}
              grouped
              data={search.data ? { results, truncated: search.data.truncated } : undefined}
              dismissed={dismissed}
              onDismiss={(key) => setDismissed(new Set([...dismissed, key]))}
              collapsedPaths={collapsed}
              onToggleGroup={(path) => {
                const next = new Set(collapsed);
                if (next.has(path)) next.delete(path);
                else next.add(path);
                setCollapsed(next);
              }}
              replacePreview={
                showReplace ? { replacement, onReplaceSingle: runReplaceSingle } : undefined
              }
            />
          ) : (
            <p className="px-1.5 py-1 text-xs text-muted-foreground">
              Type at least 2 characters to search file names and contents.
            </p>
          )}
        </div>
      </ScrollArea>
    </search>
  );
}
