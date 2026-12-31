import { codespaceCanStart } from '@dockflow/lib/codespace-can-start';
import { codespaceCanStop } from '@dockflow/lib/codespace-can-stop';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { machineLabel } from '@dockflow/lib/machine-label';
import { parseOwnerRepo } from '@dockflow/lib/parse-owner-repo';
import { validateCodespaceSecretName } from '@dockflow/lib/validate-codespace-secret-name';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Cloud, ExternalLink, Play, Plus, Square, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { codespaceSecretErrorLabel } from './codespace-secret-error-label';
import { codespaceStateLabel } from './codespace-state-label';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import { SettingsSection } from './settings-section';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function CodespacesSection() {
  const { t } = useTranslation();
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
          <select
            value={machine}
            onChange={(event) => setMachine(event.target.value)}
            className="h-7 rounded-md border bg-transparent px-1 text-xs"
            aria-label={t('repository.codespaces.machineType')}
          >
            <option value="">{t('repository.codespaces.defaultMachine')}</option>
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
