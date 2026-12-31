import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { summarizeCopilotSeats } from '@dockflow/lib/github-codespaces-copilot';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { copilotPlanLabel } from './copilot-plan-label';
import { copilotPolicyLabel } from './copilot-policy-label';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import { SettingsSection } from './settings-section';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function CopilotSection() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const orgs = useQuery(trpc.integrations.githubCopilotOrgs.queryOptions());
  const [selectedOrg, setSelectedOrg] = useState('');
  const [usernames, setUsernames] = useState('');
  const seats = useQuery({
    ...trpc.integrations.githubCopilotSeats.queryOptions({ org: selectedOrg }),
    enabled: Boolean(selectedOrg),
  });
  const seatAction = useMutation(
    trpc.integrations.githubCopilotSeatAction.mutationOptions({
      onSuccess: () => {
        invalidate();
        setUsernames('');
        toast.add({ title: t('repository.copilot.seatsUpdated') });
      },
      onError: githubErrorToast(t('repository.copilot.seatsUpdateFailed')),
    }),
  );
  const parsedUsernames = usernames.split(/[\s,]+/).filter(Boolean);
  const summary = seats.data ? summarizeCopilotSeats(seats.data.seats) : null;
  return (
    <SettingsSection
      title={t('repository.copilot.title')}
      description={t('repository.copilot.description')}
    >
      {orgs.isPending ? (
        <Skeleton className="h-16" />
      ) : orgs.isError ? (
        <PanelError error={orgs.error} />
      ) : orgs.data.length ? (
        orgs.data.map((entry) => (
          <div key={entry.org} className="flex items-center gap-2 text-sm">
            <Sparkles className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="font-medium">{entry.org}</span>{' '}
              <span className="text-muted-foreground">
                {entry.available
                  ? `${copilotPlanLabel(t, entry.plan)}${
                      entry.seatBreakdown
                        ? ` · ${t('repository.copilot.seatsCount', {
                            count: entry.seatBreakdown.total,
                            active: entry.seatBreakdown.activeThisCycle,
                          })}`
                        : ''
                    } · ${t('repository.copilot.publicCodeSuggestions', {
                      policy: copilotPolicyLabel(t, entry.publicCodeSuggestions).toLowerCase(),
                    })} · ${t('repository.copilot.seatManagement', {
                      policy: copilotPolicyLabel(t, entry.seatManagementSetting).toLowerCase(),
                    })}`
                  : entry.note}
              </span>
            </span>
            {entry.available ? (
              <Button
                size="sm"
                variant={selectedOrg === entry.org ? 'secondary' : 'ghost'}
                onClick={() => setSelectedOrg(selectedOrg === entry.org ? '' : entry.org)}
              >
                {t('repository.copilot.seats')}
              </Button>
            ) : null}
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">{t('repository.copilot.noOrgs')}</p>
      )}
      {selectedOrg ? (
        <div className="grid gap-1.5">
          <p className="text-xs font-medium">
            {t('repository.copilot.seatsIn', { org: selectedOrg })}
            {summary
              ? ` — ${t('repository.copilot.seatsSummary', {
                  total: summary.total,
                  active: summary.active,
                  pending: summary.pendingCancellation,
                })}`
              : ''}
          </p>
          {seats.isPending ? (
            <Skeleton className="h-12" />
          ) : seats.isError ? (
            <PanelError error={seats.error} />
          ) : seats.data.seats.length ? (
            seats.data.seats.map((seat) => (
              <div
                key={seat.assignee ?? seat.createdAt}
                className="flex items-center gap-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">{seat.assignee ?? '—'}</span>
                {seat.team ? <Badge variant="outline">{seat.team}</Badge> : null}
                <span className="text-xs text-muted-foreground">
                  {seat.lastActivityAt
                    ? seat.lastActivityEditor
                      ? t('repository.copilot.activeIn', {
                          time: relativeTime(seat.lastActivityAt),
                          editor: seat.lastActivityEditor,
                        })
                      : t('repository.copilot.active', {
                          time: relativeTime(seat.lastActivityAt),
                        })
                    : t('repository.copilot.neverActive')}
                  {seat.pendingCancellationDate
                    ? ` · ${t('repository.copilot.cancels', {
                        time: relativeTime(seat.pendingCancellationDate),
                      })}`
                    : ''}
                </span>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">{t('repository.copilot.noSeats')}</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <Input
              value={usernames}
              onChange={(event) => setUsernames(event.target.value)}
              placeholder={t('repository.copilot.usernamesPlaceholder')}
              className="h-7 w-64 text-xs"
              aria-label={t('repository.copilot.usernamesForChange')}
            />
            <Button
              size="sm"
              disabled={!parsedUsernames.length || seatAction.isPending}
              onClick={() =>
                seatAction.mutate({ org: selectedOrg, usernames: parsedUsernames, action: 'add' })
              }
            >
              {t('repository.copilot.assignSeats')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!parsedUsernames.length || seatAction.isPending}
              onClick={() =>
                seatAction.mutate({
                  org: selectedOrg,
                  usernames: parsedUsernames,
                  action: 'cancel',
                })
              }
            >
              {t('repository.copilot.cancelSeats')}
            </Button>
          </div>
        </div>
      ) : null}
    </SettingsSection>
  );
}
