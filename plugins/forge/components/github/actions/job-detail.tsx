import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { formatCount } from '@dockflow/lib/number-format/format-count';
import { filterLogLines } from '@dockflow/lib/panel-ux/filter-log-lines';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import { useTRPC } from '@dockflow/lib/trpc';
import { useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { saveBase64Download } from '../save-base64-download';
import { splitRepo } from '../split-repo';
import { actionsStatusLabel } from './actions-status-label';
import type { JobShape } from './actions-types';
import { RunIcon } from './run-icon';

export function JobDetail({ fullName, job }: { fullName: string; job: JobShape }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const [showLogs, setShowLogs] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const logs = useQuery({
    ...trpc.integrations.githubJobLogs.queryOptions({ ...base, jobId: job.id }),
    enabled: showLogs,
  });
  const annotations = useQuery({
    ...trpc.integrations.githubJobAnnotations.queryOptions({ ...base, jobId: job.id }),
    enabled: showLogs,
  });
  const filteredLog = useMemo(
    () => filterLogLines(logs.data?.text ?? '', logSearch),
    [logs.data?.text, logSearch],
  );
  const visibleLog = filteredLog.lines
    .map((line) => (line.number > 0 ? `${line.number}  ${line.text}` : line.text))
    .join('\n');

  return (
    <div className="grid gap-0.5 py-1">
      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <RunIcon status={job.status} conclusion={job.conclusion} />
        {job.name}
        <span className="text-xs text-muted-foreground">
          {actionsStatusLabel(t, job.conclusion ?? job.status)}
        </span>
        <Button size="sm" variant="ghost" onClick={() => setShowLogs(!showLogs)}>
          {showLogs ? t('repository.actions.hideLogs') : t('repository.actions.logs')}
        </Button>
      </span>
      {job.steps.map((step) => (
        <span
          key={step.number}
          className="ms-6 flex items-center gap-2 text-xs text-muted-foreground"
        >
          <RunIcon status={step.status} conclusion={step.conclusion} />
          {step.name}
        </span>
      ))}
      {showLogs ? (
        <div className="ms-6 grid gap-2 py-1">
          {annotations.data && annotations.data.length > 0 ? (
            <div className="grid gap-1">
              {annotations.data.map((annotation) => (
                <div
                  key={`${annotation.path}-${annotation.startLine}-${annotation.level}-${annotation.message}`}
                  className="rounded-md border border-border px-2 py-1 text-xs"
                >
                  <Badge
                    variant={annotation.level === 'failure' ? 'destructive' : 'secondary'}
                    className="me-2 px-1.5 text-mini"
                  >
                    {annotation.level === 'failure'
                      ? t('repository.actions.levelFailure')
                      : annotation.level === 'warning'
                        ? t('repository.actions.levelWarning')
                        : annotation.level === 'notice'
                          ? t('repository.actions.levelNotice')
                          : annotation.level}
                  </Badge>
                  <span className="font-mono">
                    {annotation.path}:{annotation.startLine}
                  </span>{' '}
                  {annotation.title ? (
                    <span className="font-medium">{annotation.title} — </span>
                  ) : null}
                  {annotation.message}
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative min-w-0 flex-1">
              <Search className="absolute top-1/2 start-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={logSearch}
                onChange={(event) => setLogSearch(event.target.value)}
                placeholder={t('repository.actions.searchLogsPlaceholder')}
                aria-label={t('repository.actions.searchLogs')}
                className="h-7 ps-7 text-xs"
              />
            </span>
            {logSearch.trim() ? (
              <>
                <span className="text-xs text-muted-foreground" role="status">
                  {t('repository.actions.logMatchCount', {
                    count: filteredLog.matchCount,
                    total: formatCount(filteredLog.totalLines, getShellHost().language() ?? 'en'),
                  })}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setLogSearch('')}>
                  {t('repository.actions.clearLogSearch')}
                </Button>
              </>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              disabled={!logs.data}
              onClick={() =>
                logs.data &&
                saveBase64Download(
                  `${job.name.replace(/[^A-Za-z0-9_-]+/g, '-')}.log`,
                  btoa(unescape(encodeURIComponent(logs.data.text))),
                )
              }
            >
              <Download className="size-3.5" /> {t('repository.actions.downloadLog')}
            </Button>
          </div>
          {logs.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : logs.isError ? (
            <PanelError title={t('repository.actions.couldNotLoadLogs')} error={logs.error} />
          ) : (
            <>
              {logs.data.truncated ? (
                <p className="text-xs text-muted-foreground">
                  {t('repository.actions.logTruncated', {
                    count: logs.data.totalChars,
                  })}
                </p>
              ) : null}
              <pre className="max-h-96 min-w-0 overflow-auto rounded-md bg-muted/50 p-2 font-mono text-caption break-all whitespace-pre-wrap">
                {visibleLog || t('repository.actions.noMatchingLogLines')}
              </pre>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
