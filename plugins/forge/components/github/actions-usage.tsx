import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { useTRPC } from '@dockflow/lib/trpc';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { relativeTime } from './relative-time';
import { splitRepo } from './split-repo';

/** Usage/billing minutes over the most recent completed runs. */
export function ActionsUsage({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const [runs, setRuns] = useState(30);
  const usage = useQuery(trpc.integrations.githubActionsUsage.queryOptions({ ...base, runs }));
  return (
    <div className="grid gap-1.5 px-2 py-1">
      <div className="flex flex-wrap items-center gap-1">
        {[10, 30, 50].map((count) => (
          <Button
            key={count}
            size="sm"
            variant={runs === count ? 'secondary' : 'ghost'}
            onClick={() => setRuns(count)}
          >
            {t('repository.actions.lastRuns', { count })}
          </Button>
        ))}
      </div>
      {usage.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : usage.isError ? (
        <PanelError title={t('repository.actions.couldNotLoadUsage')} error={usage.error} />
      ) : usage.data.runs === 0 ? (
        <p className="text-sm text-muted-foreground">{t('repository.actions.noCompletedRuns')}</p>
      ) : (
        <>
          <p className="text-sm">
            <span className="font-medium">
              {t('repository.actions.billableMinutes', { count: usage.data.billableMinutes })}
            </span>{' '}
            <span className="text-muted-foreground">
              ·{' '}
              {t('repository.actions.usageSummary', {
                jobMinutes: usage.data.jobMinutes,
                jobs: usage.data.jobs,
                runs: usage.data.runs,
              })}
              {usage.data.windowFrom
                ? ` ${t('repository.actions.since', { time: relativeTime(usage.data.windowFrom) })}`
                : ''}
            </span>
          </p>
          <div className="grid gap-0.5">
            {usage.data.byOs.map((row) => (
              <div key={row.os} className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="outline" className="px-1.5 text-mini capitalize">
                  {row.os}
                </Badge>
                <span className="text-muted-foreground">
                  {t('repository.actions.osUsage', {
                    jobs: row.jobs,
                    jobMinutes: row.jobMinutes,
                    billable: row.billableMinutes,
                  })}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {usage.data.private
              ? t('repository.actions.billableNotePrivate')
              : t('repository.actions.billableNotePublic')}
          </p>
          {usage.data.conclusions.length ? (
            <p className="text-xs text-muted-foreground">
              {t('repository.actions.conclusions', {
                list: usage.data.conclusions
                  .map((row) => `${row.conclusion} ${row.count}`)
                  .join(' · '),
              })}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
