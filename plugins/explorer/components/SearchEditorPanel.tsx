import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { Search } from '@dockflow/lib/components/AnimatedIcon';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { SignInRequired } from '@dockflow/lib/components/PanelStates';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { useSetting } from '@dockflow/lib/settings';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizeSearchEditorSpec } from '../functions/workspace-search/normalize-search-editor-spec';
import type { SearchEditorSpec } from '../functions/workspace-search/search-editor-spec';
import { searchEditorTitle } from '../functions/workspace-search/search-editor-title';
import type { WorkspaceSearchOptions } from '../functions/workspace-search/search-options';
import { getExplorerHost } from './explorer-host/get-explorer-host';
import { WorkspaceSearchResults } from './WorkspaceSearch';

interface SearchEditorPanelProps {
  api?: {
    id: string;
    setTitle: (title: string) => void;
    updateParameters: (params: { spec: SearchEditorSpec }) => void;
  };
  params?: { spec?: unknown };
}

function loadStoredSpec(panelId: string, paramsSpec: unknown): SearchEditorSpec {
  try {
    const stored = readScopedMirror(`dockflow-search-editor:${panelId}`);
    if (stored) return normalizeSearchEditorSpec(JSON.parse(stored));
  } catch {
    // Corrupt mirror: fall back to the layout params.
  }
  return normalizeSearchEditorSpec(paramsSpec);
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
 * Search editor (VS Code §10): a search as an editor tab — editable
 * query/toggles/include/exclude/context lines, rerun, grouped results
 * with context; clicking a match opens the file with the match
 * selected and decorated. Spec persists in Dockview params plus a
 * localStorage mirror per panel id. Processing is server-side
 * (files.search with contextLines, auto-MCP).
 */
export function SearchEditorPanel(props: SearchEditorPanelProps) {
  const { t } = useTranslation();
  const trpc = getExplorerHost().useExplorerApi();
  const { data: session } = getExplorerHost().useSession();
  const panelId = props.api?.id ?? 'search:default';
  const [spec, setSpec] = useState<SearchEditorSpec>(() =>
    loadStoredSpec(panelId, props.params?.spec),
  );
  const [submitted, setSubmitted] = useState<SearchEditorSpec>(spec);
  const [searchAttempted, setSearchAttempted] = useState(false);
  const maxResultsSetting = useSetting<number>('search.maxResults');

  // Persist edits: layout params (restore) + localStorage mirror, and
  // keep the tab title carrying the query.
  useEffect(() => {
    try {
      writeScopedMirror(`dockflow-search-editor:${panelId}`, JSON.stringify(spec));
    } catch {
      // Mirror is best-effort; params still carry the spec.
    }
    props.api?.updateParameters({ spec });
    props.api?.setTitle(searchEditorTitle(spec));
  }, [panelId, props.api, spec]);

  const update = (patch: Partial<SearchEditorSpec>, rerun = false) => {
    const next = normalizeSearchEditorSpec({ ...spec, ...patch });
    setSpec(next);
    if (rerun) setSubmitted(next);
  };

  const queryFieldId = `search-editor-query-${panelId}`;
  const queryTooShort = spec.query.trim().length < 2;
  const formErrors = searchAttempted
    ? collectFormErrors([
        {
          fieldId: queryFieldId,
          label: t('searchEditor.query'),
          message: queryTooShort
            ? t('searchEditor.queryTooShort', {
                defaultValue: 'Enter at least 2 characters to search.',
              })
            : null,
        },
      ])
    : [];
  const queryError = formErrors[0]?.message;
  const submitSearch = () => {
    const errors = collectFormErrors([
      {
        fieldId: queryFieldId,
        label: t('searchEditor.query'),
        message: queryTooShort
          ? t('searchEditor.queryTooShort', {
              defaultValue: 'Enter at least 2 characters to search.',
            })
          : null,
      },
    ]);
    if (errors.length > 0) {
      setSearchAttempted(true);
      const first = firstFormErrorFieldId(errors);
      if (first) focusFormField(first);
      return;
    }
    setSearchAttempted(false);
    setSubmitted(spec);
  };

  const options: WorkspaceSearchOptions = useMemo(
    () => ({
      caseSensitive: submitted.caseSensitive,
      wholeWord: submitted.wholeWord,
      regex: submitted.regex,
      include: submitted.include.trim() || undefined,
      exclude: submitted.exclude.trim() || undefined,
      contextLines: submitted.contextLines,
      maxResults:
        typeof maxResultsSetting === 'number' && Number.isFinite(maxResultsSetting)
          ? Math.min(Math.max(Math.round(maxResultsSetting), 10), 2000)
          : 200,
    }),
    [submitted, maxResultsSetting],
  );
  const query = submitted.query.trim();
  const search = useQuery({
    ...trpc.files.search.queryOptions({ query, options }),
    enabled: Boolean(session) && query.length >= 2,
  });
  const results = search.data?.results ?? [];
  const matchCount = results.filter((result) => result.line !== null).length;
  const fileCount = new Set(results.map((result) => result.path)).size;

  useToolbarContributions(panelId, {
    actions: [
      {
        id: 'search-editor.rerun',
        label: t('searchEditor.rerun'),
        icon: RefreshCw,
        onSelect: submitSearch,
      },
    ],
  });

  if (!session) return <SignInRequired />;
  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div className="min-w-0 shrink-0 space-y-1.5 p-2 pb-1">
        <FormErrorSummary errors={formErrors} />
        <label htmlFor={queryFieldId} className="block text-xs font-medium text-muted-foreground">
          {t('searchEditor.query')}
          <RequiredMark />
        </label>
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={queryFieldId}
            value={spec.query}
            autoFocus
            onChange={(event) => update({ query: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitSearch();
            }}
            placeholder={t('searchInWorkspace')}
            className="h-8 pe-20 ps-7 text-sm"
            aria-required
            aria-invalid={queryError ? true : undefined}
            aria-describedby={queryError ? `${queryFieldId}-error` : undefined}
          />
          <div className="absolute top-1/2 end-1 flex -translate-y-1/2 items-center gap-0.5">
            <Toggle
              label="Aa"
              title={t('searchView.matchCase')}
              active={spec.caseSensitive}
              onClick={() => update({ caseSensitive: !spec.caseSensitive }, true)}
            />
            <Toggle
              label="ab|"
              title={t('searchView.wholeWord')}
              active={spec.wholeWord}
              onClick={() => update({ wholeWord: !spec.wholeWord }, true)}
            />
            <Toggle
              label=".*"
              title={t('searchView.regex')}
              active={spec.regex}
              onClick={() => update({ regex: !spec.regex }, true)}
            />
          </div>
        </div>
        {queryError ? (
          <p id={`${queryFieldId}-error`} className="text-xs text-destructive">
            {queryError}
          </p>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Input
            value={spec.include}
            onChange={(event) => update({ include: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitSearch();
            }}
            placeholder={t('searchView.include')}
            className="h-7 min-w-40 flex-1 text-xs"
            aria-label={t('searchView.include')}
          />
          <Input
            value={spec.exclude}
            onChange={(event) => update({ exclude: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitSearch();
            }}
            placeholder={t('searchView.exclude')}
            className="h-7 min-w-40 flex-1 text-xs"
            aria-label={t('searchView.exclude')}
          />
          <span className="flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
            {t('searchEditor.contextLines')}
            <NumericInput
              id="search-editor-context-lines"
              min={0}
              max={10}
              step={1}
              value={spec.contextLines}
              onChange={(contextLines) => update({ contextLines: Math.round(contextLines) }, true)}
              className="h-7 w-14 text-xs"
              aria-label={t('searchEditor.contextLines')}
            />
          </span>
          <Button
            variant="default"
            size="sm"
            type="button"
            disabled={search.isFetching}
            onClick={submitSearch}
            className="shrink-0 rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground disabled:opacity-50"
          >
            {t('searchEditor.rerun')}
          </Button>
          {query.length >= 2 && !search.isPending ? (
            <span className="ms-auto text-caption text-[var(--search-results-info-foreground,var(--muted-foreground))]">
              {t('searchView.summary', { count: matchCount, files: fileCount })}
              {search.data?.truncated ? ' (truncated)' : ''}
            </span>
          ) : null}
        </div>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="min-w-0 p-1">
          {query.length >= 2 ? (
            search.isError ? (
              <p className="p-2 text-sm text-destructive">{search.error.message}</p>
            ) : (
              <WorkspaceSearchResults
                query={query}
                density="comfortable"
                options={options}
                grouped
                data={search.data}
              />
            )
          ) : (
            <p className="px-1.5 py-1 text-xs text-muted-foreground">{t('searchEditor.hint')}</p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
