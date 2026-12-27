import { useQuery } from '@tanstack/react-query';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { barHeights, PUNCH_CARD_DAYS } from '@/lib/github-insights';
import { useTRPC } from '@/lib/trpc';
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
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </div>
  );
}

export function InsightsTab({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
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
    return <PanelError title="Could not load insights" error={insights.error} />;
  const data = insights.data;

  return (
    <ScrollArea className="min-h-0 min-w-0 flex-1">
      <div className="grid gap-3 p-3">
        <Section title="Pulse" unavailable={data.pulseUnavailable}>
          {data.pulse ? (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Stat label="stars" value={data.pulse.stars} />
              <Stat label="forks" value={data.pulse.forks} />
              <Stat label="watchers" value={data.pulse.watchers} />
              <Stat label="open issues" value={data.pulse.openIssues} />
              <Stat label="commits last week" value={data.pulse.commitsLastWeek ?? '—'} />
              <Stat label="commits last 4 weeks" value={data.pulse.commitsLastFourWeeks ?? '—'} />
              <Stat label="size" value={`${Math.round(data.pulse.sizeKb / 102.4) / 10} MB`} />
              <Stat label="last push" value={relativeTime(data.pulse.pushedAt)} />
            </div>
          ) : null}
        </Section>

        <Section title="Commit activity (52 weeks)" unavailable={data.commitActivityUnavailable}>
          {data.commitActivity ? (
            <>
              <Bars
                points={data.commitActivity.weeks.map((week) => ({
                  key: String(week.weekStart),
                  value: week.total,
                }))}
                label="Commits per week"
              />
              <p className="text-xs text-muted-foreground">
                {data.commitActivity.total} commits · busiest week{' '}
                {data.commitActivity.busiestWeekTotal} · average{' '}
                {data.commitActivity.averagePerActiveWeek} per active week
              </p>
            </>
          ) : null}
        </Section>

        <Section title="Code frequency" unavailable={data.codeFrequencyUnavailable}>
          {data.codeFrequency ? (
            <>
              <Bars
                points={data.codeFrequency.weeks.map((week) => ({
                  key: String(week.weekStart),
                  value: week.additions + week.deletions,
                }))}
                label="Lines changed per week"
              />
              <p className="text-xs text-muted-foreground">
                <span className="text-success">+{data.codeFrequency.additions}</span>{' '}
                <span className="text-destructive">−{data.codeFrequency.deletions}</span> · net{' '}
                {data.codeFrequency.net >= 0 ? '+' : ''}
                {data.codeFrequency.net} lines
              </p>
            </>
          ) : null}
        </Section>

        <Section title="Contributors" unavailable={data.contributorsUnavailable}>
          {data.contributors?.length ? (
            <div className="grid gap-1">
              {data.contributors.map((contributor, index) => (
                <div
                  key={contributor.author?.login ?? index}
                  className="flex min-w-0 items-center gap-2 text-sm"
                >
                  <UserChip user={contributor.author} />
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                    {contributor.totalCommits} commits ·{' '}
                    <span className="text-success">+{contributor.additions}</span>{' '}
                    <span className="text-destructive">−{contributor.deletions}</span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No contributor statistics yet.</p>
          )}
        </Section>

        <div className="grid gap-3 lg:grid-cols-2">
          <Section title="Participation" unavailable={data.participationUnavailable}>
            {data.participation ? (
              <>
                <Bars
                  points={data.participation.weeks.map((week, index) => ({
                    key: `participation-${index}`,
                    value: week.all,
                  }))}
                  label="Commits per week, all contributors"
                />
                <p className="text-xs text-muted-foreground">
                  Owner share {data.participation.ownerSharePercent}% of{' '}
                  {data.participation.totalAll} commits (52 weeks)
                </p>
              </>
            ) : null}
          </Section>

          <Section title="Punch card" unavailable={data.punchCardUnavailable}>
            {data.punchCard ? (
              <>
                <div className="grid gap-1">
                  {data.punchCard.byDay.map((count, day) => (
                    <div key={PUNCH_CARD_DAYS[day]} className="flex items-center gap-2 text-xs">
                      <span className="w-20 shrink-0 text-muted-foreground">
                        {PUNCH_CARD_DAYS[day]}
                      </span>
                      <div className="h-2 min-w-0 flex-1 rounded bg-muted">
                        <div
                          className="h-full rounded bg-primary/70"
                          style={{
                            width: `${barHeights(data.punchCard.byDay)[day] * 100}%`,
                          }}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-right">{count}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Busiest {data.punchCard.busiestDay ?? '—'} at {data.punchCard.busiestHour ?? '—'}
                  :00 UTC ({data.punchCard.busiestCommits} commits)
                </p>
              </>
            ) : null}
          </Section>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <Section title="Traffic — views (14 days)" unavailable={data.viewsUnavailable}>
            {data.views ? (
              <>
                <Bars
                  points={data.views.points.map((point) => ({
                    key: point.timestamp,
                    value: point.count,
                  }))}
                  label="Views per day"
                />
                <p className="text-xs text-muted-foreground">
                  {data.views.count} views · {data.views.uniques} unique visitors
                </p>
              </>
            ) : null}
          </Section>
          <Section title="Traffic — clones (14 days)" unavailable={data.clonesUnavailable}>
            {data.clones ? (
              <>
                <Bars
                  points={data.clones.points.map((point) => ({
                    key: point.timestamp,
                    value: point.count,
                  }))}
                  label="Clones per day"
                />
                <p className="text-xs text-muted-foreground">
                  {data.clones.count} clones · {data.clones.uniques} unique cloners
                </p>
              </>
            ) : null}
          </Section>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <Section title="Popular content" unavailable={data.topPathsUnavailable}>
            {data.topPaths?.length ? (
              <div className="grid gap-1 text-sm">
                {data.topPaths.map((path) => (
                  <div key={path.path} className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 truncate">{path.title || path.path}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {path.count} views · {path.uniques} uniques
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No traffic recorded.</p>
            )}
          </Section>
          <Section title="Referring sites" unavailable={data.topReferrersUnavailable}>
            {data.topReferrers?.length ? (
              <div className="grid gap-1 text-sm">
                {data.topReferrers.map((referrer) => (
                  <div key={referrer.referrer} className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 truncate">{referrer.referrer}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {referrer.count} views · {referrer.uniques} uniques
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No referrers recorded.</p>
            )}
          </Section>
        </div>

        <Section title="Fork network" unavailable={data.forksUnavailable}>
          {data.forks?.length ? (
            <div className="grid gap-1">
              {data.forks.map((fork) => (
                <div key={fork.fullName} className="flex min-w-0 items-center gap-2 text-sm">
                  <UserChip user={fork.owner} />
                  <span className="min-w-0 truncate">{fork.fullName}</span>
                  <Badge variant="outline" className="shrink-0 px-1.5 text-[10px]">
                    {fork.defaultBranch}
                  </Badge>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                    ★ {fork.stars} · pushed {relativeTime(fork.pushedAt)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No forks yet.</p>
          )}
        </Section>
      </div>
    </ScrollArea>
  );
}
