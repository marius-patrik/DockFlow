import { useQuery } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, Info, RefreshCw, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppSearchInput } from '@/components/AppSearchInput';
import { isUnauthorized } from '@/components/is-unauthorized';
import { PanelError } from '@/components/panel-error';
import { PanelLoading } from '@/components/panel-loading';
import { SignInRequired } from '@/components/sign-in-required';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth-client';
import { openFileInEditor } from '@/lib/layout';
import { requestLineReveal } from '@/lib/request-line-reveal';
import { useTRPC } from '@/lib/trpc';
import { useAppSearchInputVisible } from '@/lib/use-app-search-input';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';

/**
 * Problems panel (.agents/notes/plans/lsp.md slice 2): every diagnostic from the
 * shared LSP host sessions, grouped by file, filterable by severity
 * and text; selecting one opens the file at the diagnostic. Same data
 * agents get from lsp.diagnostics.
 */

type SeverityFilter = 'all' | 'error' | 'warning';

const SEVERITY_ICON = {
  1: CircleAlert,
  2: TriangleAlert,
  3: Info,
  4: Info,
} as const;

export function ProblemsPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const [filter, setFilter] = useState<SeverityFilter>('all');
  const [search, setSearch] = useState('');
  const showSearchInput = useAppSearchInputVisible() || search.length > 0;
  const diagnostics = useQuery({
    ...trpc.lsp.diagnostics.queryOptions({ severity: 'all' }),
    enabled: Boolean(session),
    refetchInterval: 5000,
  });

  useOmnibarContribution('problems', {
    placeholder: t('problems.search'),
    modeLabel: t('problems.title'),
    value: search,
    onChange: setSearch,
  });
  useToolbarContributions('problems', {
    actions: [
      {
        id: 'problems.refresh',
        label: t('problems.refresh'),
        icon: RefreshCw,
        onSelect: () => void diagnostics.refetch(),
      },
      {
        id: 'problems.filter',
        label: t('problems.filter'),
        submenu: (['all', 'error', 'warning'] as SeverityFilter[]).map((value) => ({
          id: `problems.filter.${value}`,
          label: t(`problems.filter${value.charAt(0).toUpperCase()}${value.slice(1)}`),
          checked: filter === value,
          onSelect: () => setFilter(value),
        })),
      },
    ],
    status: diagnostics.data
      ? [
          {
            id: 'problems.total',
            label: t('problems.total', { count: diagnostics.data.total }),
          },
        ]
      : [],
  });

  const files = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const maxSeverity = filter === 'error' ? 1 : filter === 'warning' ? 2 : 4;
    return (diagnostics.data?.files ?? [])
      .map((file) => ({
        path: file.path,
        diagnostics: file.diagnostics.filter(
          (item) =>
            item.severity <= maxSeverity &&
            (!needle ||
              file.path.toLowerCase().includes(needle) ||
              item.message.toLowerCase().includes(needle)),
        ),
      }))
      .filter((file) => file.diagnostics.length > 0);
  }, [diagnostics.data, filter, search]);

  if (!session || isUnauthorized(diagnostics.error)) return <SignInRequired />;
  if (diagnostics.isPending) return <PanelLoading label={t('problems.loading')} />;
  if (diagnostics.isError) {
    return (
      <PanelError
        title={t('problems.title')}
        error={diagnostics.error}
        onRetry={() => void diagnostics.refetch()}
      />
    );
  }

  const total = files.reduce((sum, file) => sum + file.diagnostics.length, 0);
  return (
    <div className="flex h-full min-h-0 flex-col">
      {showSearchInput ? (
        <div className="p-2 pb-1">
          <AppSearchInput
            value={search}
            onValueChange={setSearch}
            placeholder={t('problems.search')}
            ariaLabel={t('problems.search')}
          />
        </div>
      ) : null}
      {total === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          <CircleCheck className="size-5" />
          {t('problems.empty')}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto pb-2">
          {files.map((file) => (
            <div key={file.path}>
              <div className="flex items-baseline gap-2 px-3 py-1 text-xs font-medium">
                <span className="truncate">{file.path.split('/').pop()}</span>
                <span className="truncate text-muted-foreground">{file.path}</span>
                <span className="ms-auto text-muted-foreground">{file.diagnostics.length}</span>
              </div>
              {file.diagnostics.map((item) => {
                const Icon = SEVERITY_ICON[item.severity as 1 | 2 | 3 | 4] ?? Info;
                return (
                  <Button
                    variant="row"
                    size="sm"
                    key={`${file.path}:${item.range.start.line}:${item.range.start.character}:${item.code ?? ''}:${item.message}`}
                    type="button"
                    className="flex w-full items-start gap-2 px-3 py-1 text-start text-sm hover:bg-accent"
                    onClick={() => {
                      openFileInEditor(file.path);
                      requestLineReveal(file.path, item.range.start.line + 1);
                    }}
                  >
                    <Icon
                      className={`mt-0.5 size-4 shrink-0 ${
                        item.severity === 1
                          ? 'text-destructive'
                          : item.severity === 2
                            ? 'text-warning'
                            : 'text-muted-foreground'
                      }`}
                    />
                    <span className="min-w-0 flex-1">{item.message}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {item.source ? `${item.source} ` : ''}
                      {item.code ? `(${item.code}) ` : ''}[{item.range.start.line + 1},{' '}
                      {item.range.start.character + 1}]
                    </span>
                  </Button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
