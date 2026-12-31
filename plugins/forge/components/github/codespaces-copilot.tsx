import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import {
  codespaceStateLabel as englishCodespaceStateLabel,
  copilotPlanLabel as englishCopilotPlanLabel,
  copilotPolicyLabel as englishCopilotPolicyLabel,
} from '@dockflow/lib/github-codespaces-copilot';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Cloud, ExternalLink, Play, Plus, Sparkles, Square, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  codespaceCanStart,
  codespaceCanStop,
  machineLabel,
  parseOwnerRepo,
  summarizeCopilotSeats,
  validateCodespaceSecretName,
} from '../../functions/github-codespaces-copilot';
import { getForgeHost } from '../forge-host/get-forge-host';
import { githubErrorToast, relativeTime, SettingsSection, useInvalidateGitHub } from './shared';

const STATE_KEYS: Record<string, string> = {
  Available: 'stateRunning',
  Shutdown: 'stateStopped',
  Starting: 'stateStarting',
  ShuttingDown: 'stateStopping',
  Provisioning: 'stateProvisioning',
  Queued: 'stateQueued',
  Created: 'stateCreated',
  Awaiting: 'stateAwaiting',
  Unavailable: 'stateUnavailable',
  Archived: 'stateArchived',
  Failed: 'stateFailed',
  Exporting: 'stateExporting',
  Updating: 'stateUpdating',
  Rebuilding: 'stateRebuilding',
  Moved: 'stateMoved',
  Deleted: 'stateDeleted',
  Unknown: 'stateUnknown',
};

/** Localise a GitHub codespace state; unknown values pass through raw. */
export function codespaceStateLabel(state: string): string;
export function codespaceStateLabel(t: (key: string) => string, state: string): string;
export function codespaceStateLabel(
  tOrState: ((key: string) => string) | string,
  maybeState?: string,
): string {
  if (typeof tOrState === 'string') return englishCodespaceStateLabel(tOrState);
  const state = maybeState ?? '';
  const key = STATE_KEYS[state];
  return key ? tOrState(`repository.codespaces.${key}`) : state;
}

const PLAN_KEYS: Record<string, string> = {
  business: 'planBusiness',
  enterprise: 'planEnterprise',
  individual: 'planIndividual',
  free: 'planFree',
};

/** Localise a Copilot plan; unknown values pass through raw. */
export function copilotPlanLabel(plan: string | null | undefined): string;
export function copilotPlanLabel(
  t: (key: string) => string,
  plan: string | null | undefined,
): string;
export function copilotPlanLabel(
  tOrPlan: ((key: string) => string) | string | null | undefined,
  maybePlan?: string | null | undefined,
): string {
  if (typeof tOrPlan !== 'function') return englishCopilotPlanLabel(tOrPlan);
  const plan = maybePlan;
  if (!plan) return tOrPlan('repository.copilot.planNone');
  const key = PLAN_KEYS[plan];
  return key ? tOrPlan(`repository.copilot.${key}`) : plan;
}

const POLICY_KEYS: Record<string, string> = {
  allow: 'policyAllowed',
  block: 'policyBlocked',
  unconfigured: 'policyNotConfigured',
  assign_all: 'policyAssignAll',
  assign_selected: 'policyAssignSelected',
  disabled: 'policyDisabled',
};

/** Localise a Copilot policy value; unknown values pass through raw. */
export function copilotPolicyLabel(policy: string | null | undefined): string;
export function copilotPolicyLabel(
  t: (key: string) => string,
  policy: string | null | undefined,
): string;
export function copilotPolicyLabel(
  tOrPolicy: ((key: string) => string) | string | null | undefined,
  maybePolicy?: string | null | undefined,
): string {
  if (typeof tOrPolicy !== 'function') return englishCopilotPolicyLabel(tOrPolicy);
  const policy = maybePolicy;
  if (!policy) return tOrPolicy('repository.copilot.policyNotConfigured');
  const key = POLICY_KEYS[policy];
  return key ? tOrPolicy(`repository.copilot.${key}`) : policy;
}

export const SECRET_ERROR_KEYS: Array<[string, string]> = [
  ['Secret name is required.', 'secretRequired'],
  ['Secret name is too long.', 'secretTooLong'],
  ['must not start with a digit', 'secretInvalid'],
  ['must not start with GITHUB_', 'secretGithubPrefix'],
];

/** Localise the shared secret-name validation message for display. */
export function codespaceSecretErrorLabel(t: (key: string) => string, error: string): string {
  const match = SECRET_ERROR_KEYS.find(([needle]) => error.includes(needle));
  return match ? t(`repository.codespaces.${match[1]}`) : error;
}

/**
 * Codespaces + Copilot settings (Repository slice 26, §16): codespace
 * lifecycle + user secrets, organisation Copilot billing/seats.
 * Personal Copilot policy settings have no user-token API — stated, not
 * faked.
 */

export function CodespacesSection() {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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
        toast.add({ title: t('repository.codespaces.created') });
      },
      onError: githubErrorToast(t('repository.codespaces.createFailed')),
    }),
  );
  const action = useMutation(
    trpc.integrations.githubCodespaceAction.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.codespaces.actionFailed')),
    }),
  );
  const setSecret = useMutation(
    trpc.integrations.githubSetCodespaceSecret.mutationOptions({
      onSuccess: () => {
        invalidate();
        setSecretName('');
        setSecretValue('');
        toast.add({ title: t('repository.codespaces.secretSaved') });
      },
      onError: githubErrorToast(t('repository.codespaces.secretSaveFailed')),
    }),
  );
  const deleteSecret = useMutation(
    trpc.integrations.githubDeleteCodespaceSecret.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.codespaces.secretDeleteFailed')),
    }),
  );
  const secretError = secretName ? validateCodespaceSecretName(secretName) : null;
  return (
    <SettingsSection
      title={t('repository.codespaces.title')}
      description={t('repository.codespaces.description')}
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
                {space.lastUsedAt
                  ? ` · ${t('repository.codespaces.used', { time: relativeTime(space.lastUsedAt) })}`
                  : ''}
                {space.hasUnpushedChanges ? ` · ${t('repository.codespaces.unpushedChanges')}` : ''}
              </span>
            </span>
            <Badge variant="outline">{codespaceStateLabel(t, space.state)}</Badge>
            {codespaceCanStart(space.state) ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('repository.codespaces.start', { name: space.displayName })}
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
                aria-label={t('repository.codespaces.stop', { name: space.displayName })}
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
              aria-label={t('repository.codespaces.open', { name: space.displayName })}
              className="inline-flex h-7 items-center rounded-lg px-2.5 text-xs hover:bg-muted"
            >
              <ExternalLink className="size-3.5" />
            </a>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('repository.codespaces.delete', { name: space.displayName })}
              disabled={action.isPending}
              onClick={() => action.mutate({ name: space.name, action: 'delete' })}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">{t('repository.codespaces.none')}</p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Input
          value={repoText}
          onChange={(event) => setRepoText(event.target.value)}
          placeholder="owner/repository"
          className="h-7 w-52 text-xs"
          aria-label={t('repository.codespaces.repoForNew')}
        />
        <Input
          value={branch}
          onChange={(event) => setBranch(event.target.value)}
          placeholder={t('repository.codespaces.branchPlaceholder')}
          className="h-7 w-36 text-xs"
          aria-label={t('repository.codespaces.branchForNew')}
        />
        {machines.data?.length ? (
          <ChoiceSelect
            value={machine}
            onValueChange={(event) => setMachine(event)}
            className="h-7 rounded-md border bg-transparent px-1 text-xs"
            aria-label={t('repository.codespaces.machineType')}
          >
            <option value="">{t('repository.codespaces.defaultMachine')}</option>
            {machines.data.map((entry) => (
              <option key={entry.name} value={entry.name}>
                {machineLabel(entry)}
              </option>
            ))}
          </ChoiceSelect>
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
          <Plus className="size-3.5" /> {t('repository.codespaces.newCodespace')}
        </Button>
      </div>
      <div className="grid gap-1.5">
        <p className="text-xs font-medium">{t('repository.codespaces.secretsTitle')}</p>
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
                {t('repository.codespaces.updated', { time: relativeTime(secret.updatedAt) })}
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('repository.codespaces.deleteSecret', { name: secret.name })}
                disabled={deleteSecret.isPending}
                onClick={() => deleteSecret.mutate({ name: secret.name })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">{t('repository.codespaces.noSecrets')}</p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            value={secretName}
            onChange={(event) => setSecretName(event.target.value)}
            placeholder="SECRET_NAME"
            className="h-7 w-44 font-mono text-xs"
            aria-label={t('repository.codespaces.secretName')}
          />
          <Input
            value={secretValue}
            onChange={(event) => setSecretValue(event.target.value)}
            placeholder={t('repository.codespaces.secretValuePlaceholder')}
            type="password"
            className="h-7 w-44 text-xs"
            aria-label={t('repository.codespaces.secretValue')}
          />
          <Button
            size="sm"
            disabled={Boolean(secretError) || !secretName || !secretValue || setSecret.isPending}
            onClick={() => setSecret.mutate({ name: secretName.trim(), value: secretValue })}
          >
            {t('repository.codespaces.saveSecret')}
          </Button>
          {secretError ? (
            <span className="text-xs text-destructive">
              {codespaceSecretErrorLabel(t, secretError)}
            </span>
          ) : null}
        </div>
      </div>
    </SettingsSection>
  );
}

export function CopilotSection() {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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
