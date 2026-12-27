import { useMutation, useQuery } from '@tanstack/react-query';
import { Cloud, ExternalLink, Play, Plus, Sparkles, Square, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  codespaceCanStart,
  codespaceCanStop,
  codespaceStateLabel,
  copilotPlanLabel,
  copilotPolicyLabel,
  machineLabel,
  parseOwnerRepo,
  summarizeCopilotSeats,
  validateCodespaceSecretName,
} from '@/lib/github-codespaces-copilot';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast, relativeTime, SettingsSection, useInvalidateGitHub } from './shared';

/**
 * Codespaces + Copilot settings (Repository slice 26, §16): codespace
 * lifecycle + user secrets, organisation Copilot billing/seats.
 * Personal Copilot policy settings have no user-token API — stated, not
 * faked.
 */

export function CodespacesSection() {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const spaces = useQuery(trpc.integrations.githubCodespaces.queryOptions());
  const secrets = useQuery(trpc.integrations.githubCodespaceSecrets.queryOptions());
  const [repoText, setRepoText] = useState('');
  const [branch, setBranch] = useState('');
  const [secretName, setSecretName] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const parsedRepo = parseOwnerRepo(repoText);
  const machines = useQuery({
    ...trpc.integrations.githubCodespaceMachines.queryOptions(
      parsedRepo ?? { owner: '', repo: '' },
    ),
    enabled: Boolean(parsedRepo),
  });
  const [machine, setMachine] = useState('');
  const create = useMutation(
    trpc.integrations.githubCreateCodespace.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: 'Codespace created' });
      },
      onError: githubErrorToast('Could not create codespace'),
    }),
  );
  const action = useMutation(
    trpc.integrations.githubCodespaceAction.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Codespace action failed'),
    }),
  );
  const setSecret = useMutation(
    trpc.integrations.githubSetCodespaceSecret.mutationOptions({
      onSuccess: () => {
        invalidate();
        setSecretName('');
        setSecretValue('');
        toast.add({ title: 'Codespaces secret saved' });
      },
      onError: githubErrorToast('Could not save secret'),
    }),
  );
  const deleteSecret = useMutation(
    trpc.integrations.githubDeleteCodespaceSecret.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete secret'),
    }),
  );
  const secretError = secretName ? validateCodespaceSecretName(secretName) : null;
  return (
    <SettingsSection
      title="Codespaces"
      description="Your cloud development environments and the secrets available to them."
    >
      {spaces.isPending ? (
        <Skeleton className="h-16" />
      ) : spaces.isError ? (
        <PanelError error={spaces.error} />
      ) : spaces.data.length ? (
        spaces.data.map((space) => (
          <div key={space.name} className="flex items-center gap-2 text-sm">
            <Cloud className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="font-medium">{space.displayName}</span>{' '}
              <span className="text-muted-foreground">
                {space.repository}
                {space.branch ? ` · ${space.branch}` : ''}
                {space.machine ? ` · ${machineLabel(space.machine)}` : ''}
                {space.lastUsedAt ? ` · used ${relativeTime(space.lastUsedAt)}` : ''}
                {space.hasUnpushedChanges ? ' · unpushed changes' : ''}
              </span>
            </span>
            <Badge variant="outline">{codespaceStateLabel(space.state)}</Badge>
            {codespaceCanStart(space.state) ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Start ${space.displayName}`}
                disabled={action.isPending}
                onClick={() => action.mutate({ name: space.name, action: 'start' })}
              >
                <Play className="size-3.5" />
              </Button>
            ) : null}
            {codespaceCanStop(space.state) ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Stop ${space.displayName}`}
                disabled={action.isPending}
                onClick={() => action.mutate({ name: space.name, action: 'stop' })}
              >
                <Square className="size-3.5" />
              </Button>
            ) : null}
            <a
              href={space.webUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${space.displayName}`}
              className="inline-flex h-7 items-center rounded-lg px-2.5 text-xs hover:bg-muted"
            >
              <ExternalLink className="size-3.5" />
            </a>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Delete ${space.displayName}`}
              disabled={action.isPending}
              onClick={() => action.mutate({ name: space.name, action: 'delete' })}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">No codespaces yet.</p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Input
          value={repoText}
          onChange={(event) => setRepoText(event.target.value)}
          placeholder="owner/repository"
          className="h-7 w-52 text-xs"
          aria-label="Repository for new codespace"
        />
        <Input
          value={branch}
          onChange={(event) => setBranch(event.target.value)}
          placeholder="branch (default)"
          className="h-7 w-36 text-xs"
          aria-label="Branch for new codespace"
        />
        {machines.data?.length ? (
          <select
            value={machine}
            onChange={(event) => setMachine(event.target.value)}
            className="h-7 rounded-md border bg-transparent px-1 text-xs"
            aria-label="Machine type"
          >
            <option value="">Default machine</option>
            {machines.data.map((entry) => (
              <option key={entry.name} value={entry.name}>
                {machineLabel(entry)}
              </option>
            ))}
          </select>
        ) : null}
        <Button
          size="sm"
          disabled={!parsedRepo || create.isPending}
          onClick={() =>
            parsedRepo &&
            create.mutate({
              ...parsedRepo,
              ...(branch.trim() ? { branch: branch.trim() } : {}),
              ...(machine ? { machine } : {}),
            })
          }
        >
          <Plus className="size-3.5" /> New codespace
        </Button>
      </div>
      <div className="grid gap-1.5">
        <p className="text-xs font-medium">Development environment secrets</p>
        {secrets.isPending ? (
          <Skeleton className="h-10" />
        ) : secrets.isError ? (
          <PanelError error={secrets.error} />
        ) : secrets.data.length ? (
          secrets.data.map((secret) => (
            <div key={secret.name} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{secret.name}</span>
              <Badge variant="outline">{secret.visibility}</Badge>
              <span className="text-xs text-muted-foreground">
                updated {relativeTime(secret.updatedAt)}
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Delete secret ${secret.name}`}
                disabled={deleteSecret.isPending}
                onClick={() => deleteSecret.mutate({ name: secret.name })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">No codespaces secrets.</p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            value={secretName}
            onChange={(event) => setSecretName(event.target.value)}
            placeholder="SECRET_NAME"
            className="h-7 w-44 font-mono text-xs"
            aria-label="Secret name"
          />
          <Input
            value={secretValue}
            onChange={(event) => setSecretValue(event.target.value)}
            placeholder="value (write-only)"
            type="password"
            className="h-7 w-44 text-xs"
            aria-label="Secret value"
          />
          <Button
            size="sm"
            disabled={Boolean(secretError) || !secretName || !secretValue || setSecret.isPending}
            onClick={() => setSecret.mutate({ name: secretName.trim(), value: secretValue })}
          >
            Save secret
          </Button>
          {secretError ? <span className="text-xs text-destructive">{secretError}</span> : null}
        </div>
      </div>
    </SettingsSection>
  );
}

export function CopilotSection() {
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
        toast.add({ title: 'Copilot seats updated' });
      },
      onError: githubErrorToast('Could not update Copilot seats'),
    }),
  );
  const parsedUsernames = usernames.split(/[\s,]+/).filter(Boolean);
  const summary = seats.data ? summarizeCopilotSeats(seats.data.seats) : null;
  return (
    <SettingsSection
      title="Copilot"
      description="Organisation Copilot plan, policies and seat assignments. Personal Copilot settings have no GitHub API, so they stay on github.com."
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
                  ? `${copilotPlanLabel(entry.plan)}${
                      entry.seatBreakdown
                        ? ` · ${entry.seatBreakdown.total} seats (${entry.seatBreakdown.activeThisCycle} active this cycle)`
                        : ''
                    } · public code suggestions ${copilotPolicyLabel(entry.publicCodeSuggestions).toLowerCase()} · seat management ${copilotPolicyLabel(entry.seatManagementSetting).toLowerCase()}`
                  : entry.note}
              </span>
            </span>
            {entry.available ? (
              <Button
                size="sm"
                variant={selectedOrg === entry.org ? 'secondary' : 'ghost'}
                onClick={() => setSelectedOrg(selectedOrg === entry.org ? '' : entry.org)}
              >
                Seats
              </Button>
            ) : null}
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">You are not in any organisations.</p>
      )}
      {selectedOrg ? (
        <div className="grid gap-1.5">
          <p className="text-xs font-medium">
            Seats in {selectedOrg}
            {summary
              ? ` — ${summary.total} total, ${summary.active} ever active, ${summary.pendingCancellation} pending cancellation`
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
                    ? `active ${relativeTime(seat.lastActivityAt)}${seat.lastActivityEditor ? ` in ${seat.lastActivityEditor}` : ''}`
                    : 'never active'}
                  {seat.pendingCancellationDate
                    ? ` · cancels ${relativeTime(seat.pendingCancellationDate)}`
                    : ''}
                </span>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No seats assigned.</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <Input
              value={usernames}
              onChange={(event) => setUsernames(event.target.value)}
              placeholder="usernames, comma separated"
              className="h-7 w-64 text-xs"
              aria-label="Usernames for seat change"
            />
            <Button
              size="sm"
              disabled={!parsedUsernames.length || seatAction.isPending}
              onClick={() =>
                seatAction.mutate({ org: selectedOrg, usernames: parsedUsernames, action: 'add' })
              }
            >
              Assign seats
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
              Cancel seats
            </Button>
          </div>
        </div>
      ) : null}
    </SettingsSection>
  );
}
