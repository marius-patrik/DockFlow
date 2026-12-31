import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { barHeights } from '@dockflow/plugin-forge/functions/bar-heights';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PUNCH_CARD_DAYS } from '../../functions/github-insights';
import { getForgeHost } from '../forge-host/get-forge-host';
import { relativeTime, splitRepo, UserChip } from './shared';

/**
 * Repository Insights tab (parity slice 13): pulse, contributors,
 * commit activity, code frequency, participation, punch card,
 * traffic (views/clones/top paths/referrers) and the fork network.
 * Every section renders its own unavailable state (statistics still
 * computing, traffic needs push access) instead of failing the tab.
 */

function Section({
  title,
  unavailable,
  children,
}: {
  title: string;
  unavailable?: string | null;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-2 rounded-md border border-border p-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {unavailable ? <p className="text-xs text-muted-foreground">{unavailable}</p> : children}
    </section>
  );
}

function Bars({ points, label }: { points: Array<{ key: string; value: number }>; label: string }) {
  const heights = barHeights(points.map((point) => point.value));
  return (
    <div className="flex h-16 items-end gap-px" role="img" aria-label={label}>
      {points.map((point, index) => (
        <div
          key={point.key}
          className="min-w-px flex-1 rounded-t-sm bg-primary/70"
          style={{ height: `${Math.max((heights[index] ?? 0) * 100, point.value ? 4 : 1)}%` }}
        />
      ))}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-base font-semibold">{value}</span>
      <span className="text-caption text-muted-foreground">{label}</span>
    </div>
  );
}

const DAY_KEYS = [
  'repository.insights.daySunday',
  'repository.insights.dayMonday',
  'repository.insights.dayTuesday',
  'repository.insights.dayWednesday',
  'repository.insights.dayThursday',
  'repository.insights.dayFriday',
  'repository.insights.daySaturday',
] as const;

export function InsightsTab({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const { owner, repo } = splitRepo(fullName);
  const insights = useQuery(trpc.integrations.githubInsights.queryOptions({ owner, repo }));

  if (insights.isPending) {
    return (
      <div className="grid gap-2 p-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (insights.isError)
    return <PanelError title={t('repository.insights.couldNotLoad')} error={insights.error} />;
  const data = insights.data;

  return (
    <ScrollArea className="min-h-0 min-w-0 flex-1">
      <div className="grid gap-3 p-3">
        <Section title={t('repository.insights.pulse')} unavailable={data.pulseUnavailable}>
          {data.pulse ? (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Stat label={t('repository.insights.stars')} value={data.pulse.stars} />
              <Stat label={t('repository.insights.forks')} value={data.pulse.forks} />
              <Stat label={t('repository.insights.watchers')} value={data.pulse.watchers} />
              <Stat label={t('repository.insights.openIssues')} value={data.pulse.openIssues} />
              <Stat
                label={t('repository.insights.commitsLastWeek')}
                value={data.pulse.commitsLastWeek ?? '—'}
              />
              <Stat
                label={t('repository.insights.commitsLastFourWeeks')}
                value={data.pulse.commitsLastFourWeeks ?? '—'}
              />
              <Stat
                label={t('repository.insights.size')}
                value={`${Math.round(data.pulse.sizeKb / 102.4) / 10} MB`}
              />
              <Stat
                label={t('repository.insights.lastPush')}
                value={relativeTime(data.pulse.pushedAt)}
              />
            </div>
          ) : null}
        </Section>

        <Section
          title={t('repository.insights.commitActivity')}
          unavailable={data.commitActivityUnavailable}
        >
          {data.commitActivity ? (
            <>
              <Bars
                points={data.commitActivity.weeks.map((week) => ({
                  key: String(week.weekStart),
                  value: week.total,
                }))}
                label={t('repository.insights.commitsPerWeek')}
              />
              <p className="text-xs text-muted-foreground">
                {t('repository.insights.commitActivitySummary', {
                  total: data.commitActivity.total,
                  busiest: data.commitActivity.busiestWeekTotal,
                  average: data.commitActivity.averagePerActiveWeek,
                })}
              </p>
            </>
          ) : null}
        </Section>

        <Section
          title={t('repository.insights.codeFrequency')}
          unavailable={data.codeFrequencyUnavailable}
        >
          {data.codeFrequency ? (
            <>
              <Bars
                points={data.codeFrequency.weeks.map((week) => ({
                  key: String(week.weekStart),
                  value: week.additions + week.deletions,
                }))}
                label={t('repository.insights.linesChangedPerWeek')}
              />
              <p className="text-xs text-muted-foreground">
                <span className="text-success">+{data.codeFrequency.additions}</span>{' '}
                <span className="text-destructive">−{data.codeFrequency.deletions}</span>{' '}
                {t('repository.insights.netLines', {
                  net: `${data.codeFrequency.net >= 0 ? '+' : ''}${data.codeFrequency.net}`,
                })}
              </p>
            </>
          ) : null}
        </Section>

        <Section
          title={t('repository.insights.contributors')}
          unavailable={data.contributorsUnavailable}
        >
          {data.contributors?.length ? (
            <div className="grid gap-1">
              {data.contributors.map((contributor, index) => (
                <div
                  key={contributor.author?.login ?? index}
                  className="flex min-w-0 items-center gap-2 text-sm"
                >
                  <UserChip user={contributor.author} />
                  <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                    {t('repository.insights.commitsCount', { count: contributor.totalCommits })} ·{' '}
                    <span className="text-success">+{contributor.additions}</span>{' '}
                    <span className="text-destructive">−{contributor.deletions}</span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t('repository.insights.noContributorStats')}
            </p>
          )}
        </Section>

        <div className="grid gap-3 lg:grid-cols-2">
          <Section
            title={t('repository.insights.participation')}
            unavailable={data.participationUnavailable}
          >
            {data.participation ? (
              <>
                <Bars
                  points={data.participation.weeks.map((week, index) => ({
                    key: `participation-${index}`,
                    value: week.all,
                  }))}
                  label={t('repository.insights.commitsPerWeekAll')}
                />
                <p className="text-xs text-muted-foreground">
                  {t('repository.insights.ownerShare', {
                    percent: data.participation.ownerSharePercent,
                    total: data.participation.totalAll,
                  })}
                </p>
              </>
            ) : null}
          </Section>

          <Section
            title={t('repository.insights.punchCard')}
            unavailable={data.punchCardUnavailable}
          >
            {data.punchCard ? (
              <>
                <div className="grid gap-1">
                  {data.punchCard.byDay.map((count, day) => (
                    <div key={PUNCH_CARD_DAYS[day]} className="flex items-center gap-2 text-xs">
                      <span className="w-20 shrink-0 text-muted-foreground">
                        {t(DAY_KEYS[day] ?? DAY_KEYS[0])}
                      </span>
                      <div className="h-2 min-w-0 flex-1 rounded bg-muted">
                        <div
                          className="h-full rounded bg-primary/70"
                          style={{
                            width: `${(barHeights(data.punchCard?.byDay ?? [])[day] ?? 0) * 100}%`,
                          }}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-end">{count}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('repository.insights.busiest', {
                    day: data.punchCard.busiestDay
                      ? t(
                          DAY_KEYS[PUNCH_CARD_DAYS.indexOf(data.punchCard.busiestDay)] ??
                            DAY_KEYS[0],
                        )
                      : '—',
                    hour: data.punchCard.busiestHour ?? '—',
                    count: data.punchCard.busiestCommits,
                  })}
                </p>
              </>
            ) : null}
          </Section>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <Section
            title={t('repository.insights.trafficViews')}
            unavailable={data.viewsUnavailable}
          >
            {data.views ? (
              <>
                <Bars
                  points={data.views.points.map((point) => ({
                    key: point.timestamp,
                    value: point.count,
                  }))}
                  label={t('repository.insights.viewsPerDay')}
                />
                <p className="text-xs text-muted-foreground">
                  {t('repository.insights.viewsSummary', {
                    count: data.views.count,
                    uniques: data.views.uniques,
                  })}
                </p>
              </>
            ) : null}
          </Section>
          <Section
            title={t('repository.insights.trafficClones')}
            unavailable={data.clonesUnavailable}
          >
            {data.clones ? (
              <>
                <Bars
                  points={data.clones.points.map((point) => ({
                    key: point.timestamp,
                    value: point.count,
                  }))}
                  label={t('repository.insights.clonesPerDay')}
                />
                <p className="text-xs text-muted-foreground">
                  {t('repository.insights.clonesSummary', {
                    count: data.clones.count,
                    uniques: data.clones.uniques,
                  })}
                </p>
              </>
            ) : null}
          </Section>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <Section
            title={t('repository.insights.popularContent')}
            unavailable={data.topPathsUnavailable}
          >
            {data.topPaths?.length ? (
              <div className="grid gap-1 text-sm">
                {data.topPaths.map((path) => (
                  <div key={path.path} className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 truncate">{path.title || path.path}</span>
                    <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                      {t('repository.insights.pathViews', {
                        count: path.count,
                        uniques: path.uniques,
                      })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{t('repository.insights.noTraffic')}</p>
            )}
          </Section>
          <Section
            title={t('repository.insights.referringSites')}
            unavailable={data.topReferrersUnavailable}
          >
            {data.topReferrers?.length ? (
              <div className="grid gap-1 text-sm">
                {data.topReferrers.map((referrer) => (
                  <div key={referrer.referrer} className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 truncate">{referrer.referrer}</span>
                    <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                      {t('repository.insights.pathViews', {
                        count: referrer.count,
                        uniques: referrer.uniques,
                      })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('repository.insights.noReferrers')}
              </p>
            )}
          </Section>
        </div>

        <Section title={t('repository.insights.forkNetwork')} unavailable={data.forksUnavailable}>
          {data.forks?.length ? (
            <div className="grid gap-1">
              {data.forks.map((fork) => (
                <div key={fork.fullName} className="flex min-w-0 items-center gap-2 text-sm">
                  <UserChip user={fork.owner} />
                  <span className="min-w-0 truncate">{fork.fullName}</span>
                  <Badge variant="outline" className="shrink-0 px-1.5 text-mini">
                    {fork.defaultBranch}
                  </Badge>
                  <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                    {t('repository.insights.forkPushed', {
                      stars: fork.stars,
                      time: relativeTime(fork.pushedAt),
                    })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t('repository.insights.noForks')}</p>
          )}
        </Section>
      </div>
    </ScrollArea>
  );
}
