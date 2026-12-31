import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { useTRPC } from '@dockflow/lib/trpc';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { relativeTime } from '../relative-time';
import { UserChip } from '../user-chip';

export function ThreadTimeline({
  owner,
  repo,
  number,
}: {
  owner: string;
  repo: string;
  number: number;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [open, setOpen] = useState(false);
  const timeline = useQuery(
    trpc.integrations.githubThreadTimeline.queryOptions({ owner, repo, number }, { enabled: open }),
  );
  const dependencies = useQuery(
    trpc.integrations.githubIssueDependencies.queryOptions(
      { owner, repo, number },
      { enabled: open },
    ),
  );
  return (
    <div className="grid gap-1">
      <Button
        size="sm"
        variant="ghost"
        className="h-7 justify-start px-1.5"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? t('repository.thread.hideTimeline') : t('repository.thread.timeline')}
      </Button>
      {open ? (
        <div className="grid gap-1 text-xs text-muted-foreground">
          {(dependencies.data?.blockedBy ?? []).map((ref) => (
            <span key={`blocked-${ref.repoFullName}-${ref.number}`}>
              {t('repository.thread.blockedBy', {
                ref: `${ref.repoFullName}#${ref.number}`,
                title: ref.title,
                state: ref.state,
              })}
            </span>
          ))}
          {(dependencies.data?.blocking ?? []).map((ref) => (
            <span key={`blocking-${ref.repoFullName}-${ref.number}`}>
              {t('repository.thread.blocking', {
                ref: `${ref.repoFullName}#${ref.number}`,
                title: ref.title,
                state: ref.state,
              })}
            </span>
          ))}
          {(timeline.data?.items ?? [])
            .filter((event) => event.event !== 'commented')
            .map((event) => (
              <span key={event.id} className="flex flex-wrap items-center gap-1">
                <UserChip user={event.actor} />
                <span>{event.event.replaceAll('_', ' ')}</span>
                {event.label ? (
                  <Badge
                    variant="outline"
                    className="px-1.5 text-mini"
                    style={{ borderColor: `#${event.label.color}`, color: `#${event.label.color}` }}
                  >
                    {event.label.name}
                  </Badge>
                ) : null}
                {event.assignee ? <UserChip user={event.assignee} /> : null}
                {event.rename ? (
                  <span>
                    “{event.rename.from}” → “{event.rename.to}”
                  </span>
                ) : null}
                {event.stateReason ? <span>({event.stateReason.replaceAll('_', ' ')})</span> : null}
                {event.createdAt ? <span>{relativeTime(event.createdAt)}</span> : null}
              </span>
            ))}
          {timeline.isPending ? <span>{t('repository.thread.loadingTimeline')}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
