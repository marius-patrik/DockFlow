import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { NumericInput } from '@/components/NumericInput';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';
import {
  githubErrorToast,
  relativeTime,
  SettingsSection,
  selectClassName,
  splitRepo,
  ToggleChips,
  ToggleRow,
  useInvalidateGitHub,
} from './shared';

/** Actions admin: permissions, secrets, variables, environments (§7, slice 7). */

type Scope = 'repo' | 'org' | 'environment';

function ActionsPermissions({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const permissions = useQuery(trpc.integrations.githubActionsPermissions.queryOptions(base));
  const setPermissions = useMutation(
    trpc.integrations.githubSetActionsPermissions.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update Actions permissions'),
    }),
  );
  const setWorkflow = useMutation(
    trpc.integrations.githubSetWorkflowPermissions.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update workflow permissions'),
    }),
  );
  if (permissions.isPending) return <Skeleton className="h-20" />;
  if (permissions.isError)
    return <PanelError title="Actions permissions unavailable" error={permissions.error} />;
  const data = permissions.data;
  return (
    <SettingsSection
      title="Actions permissions"
      description="Which actions may run in this repository, and the default GITHUB_TOKEN permissions."
    >
      <ToggleRow
        label="Actions enabled"
        checked={data.enabled}
        disabled={setPermissions.isPending}
        onChange={(enabled) =>
          setPermissions.mutate({
            ...base,
            enabled,
            allowedActions:
              data.allowedActions === 'local_only' || data.allowedActions === 'selected'
                ? data.allowedActions
                : 'all',
          })
        }
      />
      {data.enabled ? (
        <label className="flex items-center justify-between gap-3 text-sm">
          Allowed actions
          <select
            className={selectClassName}
            value={data.allowedActions ?? 'all'}
            onChange={(event) =>
              setPermissions.mutate({
                ...base,
                enabled: true,
                allowedActions: event.target.value as 'all' | 'local_only' | 'selected',
              })
            }
          >
            <option value="all">All actions and reusable workflows</option>
            <option value="local_only">Local actions only</option>
            <option value="selected">Selected actions</option>
          </select>
        </label>
      ) : null}
      <ToggleRow
        label="Require SHA pinning"
        description="Third-party actions must be pinned to a full commit SHA."
        checked={data.shaPinningRequired}
        disabled={setPermissions.isPending || !data.enabled}
        onChange={(shaPinningRequired) =>
          setPermissions.mutate({ ...base, enabled: data.enabled, shaPinningRequired })
        }
      />
      <label className="flex items-center justify-between gap-3 text-sm">
        Workflow token permissions
        <select
          className={selectClassName}
          value={data.defaultWorkflowPermissions}
          onChange={(event) =>
            setWorkflow.mutate({
              ...base,
              defaultWorkflowPermissions: event.target.value as 'read' | 'write',
              canApprovePullRequestReviews: data.canApprovePullRequestReviews,
            })
          }
        >
          <option value="read">Read repository contents</option>
          <option value="write">Read and write</option>
        </select>
      </label>
      <ToggleRow
        label="Actions can approve pull requests"
        checked={data.canApprovePullRequestReviews}
        disabled={setWorkflow.isPending}
        onChange={(canApprovePullRequestReviews) =>
          setWorkflow.mutate({
            ...base,
            defaultWorkflowPermissions: data.defaultWorkflowPermissions,
            canApprovePullRequestReviews,
          })
        }
      />
    </SettingsSection>
  );
}

function SecretsAndVariables({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const [scope, setScope] = useState<Scope>('repo');
  const [environment, setEnvironment] = useState('');
  const scoped = { ...base, scope, environment: environment || undefined };
  const ready = scope !== 'environment' || environment.trim().length > 0;
  const secrets = useQuery({
    ...trpc.integrations.githubActionsSecrets.queryOptions(scoped),
    enabled: ready,
  });
  const variables = useQuery({
    ...trpc.integrations.githubActionsVariables.queryOptions(scoped),
    enabled: ready,
  });
  const [secretName, setSecretName] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [variableName, setVariableName] = useState('');
  const [variableValue, setVariableValue] = useState('');
  const setSecret = useMutation(
    trpc.integrations.githubSetActionsSecret.mutationOptions({
      onSuccess: () => {
        setSecretName('');
        setSecretValue('');
        invalidate();
        toast.add({ title: 'Secret saved' });
      },
      onError: githubErrorToast('Could not save secret'),
    }),
  );
  const deleteSecret = useMutation(
    trpc.integrations.githubDeleteActionsSecret.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete secret'),
    }),
  );
  const setVariable = useMutation(
    trpc.integrations.githubSetActionsVariable.mutationOptions({
      onSuccess: () => {
        setVariableName('');
        setVariableValue('');
        invalidate();
        toast.add({ title: 'Variable saved' });
      },
      onError: githubErrorToast('Could not save variable'),
    }),
  );
  const deleteVariable = useMutation(
    trpc.integrations.githubDeleteActionsVariable.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete variable'),
    }),
  );

  return (
    <SettingsSection
      title="Secrets and variables"
      description="Secret values are encrypted on the server with GitHub's public key and are never shown again."
    >
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChips
          ariaLabel="Secret scope"
          value={scope}
          onChange={setScope}
          options={[
            ['repo', 'Repository'],
            ['environment', 'Environment'],
            ['org', 'Organisation'],
          ]}
        />
        {scope === 'environment' ? (
          <Input
            value={environment}
            onChange={(event) => setEnvironment(event.target.value)}
            placeholder="Environment name"
            className="h-7 w-44"
          />
        ) : null}
      </div>
      {!ready ? (
        <p className="text-xs text-muted-foreground">
          Enter an environment name to list its secrets.
        </p>
      ) : (
        <>
          <h4 className="text-xs font-medium text-muted-foreground">Secrets</h4>
          {secrets.isPending ? <Skeleton className="h-10" /> : null}
          {secrets.isError ? (
            <PanelError title="Secrets unavailable" error={secrets.error} />
          ) : null}
          {secrets.data?.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">No secrets at this scope.</p>
          ) : null}
          {secrets.data?.items.map((secret) => (
            <div key={secret.name} className="flex items-center gap-2 text-sm">
              <code className="min-w-0 flex-1 truncate">{secret.name}</code>
              {secret.visibility ? <Badge variant="outline">{secret.visibility}</Badge> : null}
              <span className="text-xs text-muted-foreground">
                updated {relativeTime(secret.updatedAt)}
              </span>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete secret ${secret.name}`}
                onClick={() => deleteSecret.mutate({ ...scoped, name: secret.name })}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Input
              value={secretName}
              onChange={(event) => setSecretName(event.target.value.toUpperCase())}
              placeholder="SECRET_NAME"
              className="h-7 w-48"
            />
            <Input
              type="password"
              value={secretValue}
              onChange={(event) => setSecretValue(event.target.value)}
              placeholder="Value"
              className="h-7 min-w-40 flex-1"
            />
            <Button
              size="sm"
              disabled={!secretName.trim() || !secretValue || setSecret.isPending}
              onClick={() =>
                setSecret.mutate({ ...scoped, name: secretName.trim(), value: secretValue })
              }
            >
              <Plus className="size-4" /> Save secret
            </Button>
          </div>
          <h4 className="text-xs font-medium text-muted-foreground">Variables</h4>
          {variables.isPending ? <Skeleton className="h-10" /> : null}
          {variables.isError ? (
            <PanelError title="Variables unavailable" error={variables.error} />
          ) : null}
          {variables.data?.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">No variables at this scope.</p>
          ) : null}
          {variables.data?.items.map((variable) => (
            <div key={variable.name} className="flex items-center gap-2 text-sm">
              <code className="shrink-0">{variable.name}</code>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {variable.value}
              </span>
              {variable.visibility ? <Badge variant="outline">{variable.visibility}</Badge> : null}
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete variable ${variable.name}`}
                onClick={() => deleteVariable.mutate({ ...scoped, name: variable.name })}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Input
              value={variableName}
              onChange={(event) => setVariableName(event.target.value.toUpperCase())}
              placeholder="VARIABLE_NAME"
              className="h-7 w-48"
            />
            <Input
              value={variableValue}
              onChange={(event) => setVariableValue(event.target.value)}
              placeholder="Value"
              className="h-7 min-w-40 flex-1"
            />
            <Button
              size="sm"
              disabled={!variableName.trim() || setVariable.isPending}
              onClick={() =>
                setVariable.mutate({
                  ...scoped,
                  name: variableName.trim(),
                  value: variableValue,
                  create: !variables.data?.items.some((item) => item.name === variableName.trim()),
                })
              }
            >
              <Plus className="size-4" /> Save variable
            </Button>
          </div>
        </>
      )}
    </SettingsSection>
  );
}

function Environments({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const environments = useQuery(trpc.integrations.githubEnvironments.queryOptions(base));
  const [name, setName] = useState('');
  const [waitTimer, setWaitTimer] = useState(0);
  const [reviewerIds, setReviewerIds] = useState('');
  const [branchPolicy, setBranchPolicy] = useState<'none' | 'protected' | 'custom'>('none');
  const upsert = useMutation(
    trpc.integrations.githubUpsertEnvironment.mutationOptions({
      onSuccess: () => {
        setName('');
        invalidate();
        toast.add({ title: 'Environment saved' });
      },
      onError: githubErrorToast('Could not save environment'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteEnvironment.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete environment'),
    }),
  );
  const parseIds = (value: string) =>
    value
      .split(/[\s,]+/)
      .map((part) => Number(part))
      .filter((id) => Number.isInteger(id) && id > 0);

  return (
    <SettingsSection
      title="Environments"
      description="Deployment environments with wait timers, required reviewers and branch policies."
    >
      {environments.isPending ? <Skeleton className="h-16" /> : null}
      {environments.isError ? (
        <PanelError title="Environments unavailable" error={environments.error} />
      ) : null}
      {environments.data?.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No environments yet.</p>
      ) : null}
      {environments.data?.items.map((environment) => (
        <div key={environment.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{environment.name}</span>
          {environment.protectionRules.map((rule) => (
            <Badge key={rule.id} variant="outline">
              {rule.type === 'wait_timer'
                ? `wait ${rule.waitTimer ?? 0}m`
                : rule.type === 'required_reviewers'
                  ? `${rule.reviewers.length} reviewer${rule.reviewers.length === 1 ? '' : 's'}`
                  : rule.type}
            </Badge>
          ))}
          {environment.deploymentBranchPolicy ? (
            <Badge variant="outline">
              {environment.deploymentBranchPolicy.protectedBranches
                ? 'protected branches'
                : 'custom branch policies'}
            </Badge>
          ) : null}
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Delete environment ${environment.name}`}
            onClick={() => remove.mutate({ ...base, name: environment.name })}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1 text-xs text-muted-foreground">
          Name
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="production"
            className="h-7 w-40"
          />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          <label htmlFor="environment-wait-timer">Wait timer (minutes)</label>
          <NumericInput
            id="environment-wait-timer"
            min={0}
            step={1}
            unit="min"
            value={waitTimer}
            onChange={setWaitTimer}
            className="h-7 w-24"
          />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          Reviewer user ids
          <Input
            value={reviewerIds}
            onChange={(event) => setReviewerIds(event.target.value)}
            placeholder="123, 456"
            className="h-7 w-36"
          />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          Branch policy
          <select
            className={selectClassName}
            value={branchPolicy}
            onChange={(event) => setBranchPolicy(event.target.value as typeof branchPolicy)}
          >
            <option value="none">All branches</option>
            <option value="protected">Protected branches only</option>
            <option value="custom">Custom policies</option>
          </select>
        </div>
        <Button
          size="sm"
          disabled={!name.trim() || upsert.isPending}
          onClick={() =>
            upsert.mutate({
              ...base,
              name: name.trim(),
              waitTimer: Math.round(waitTimer),
              reviewerUserIds: parseIds(reviewerIds),
              protectedBranches: branchPolicy === 'protected' ? true : undefined,
              customBranchPolicies: branchPolicy === 'custom' ? true : undefined,
            })
          }
        >
          <Plus className="size-4" /> Save environment
        </Button>
      </div>
    </SettingsSection>
  );
}

export function ActionsAdminSections({ fullName }: { fullName: string }) {
  return (
    <>
      <ActionsPermissions fullName={fullName} />
      <SecretsAndVariables fullName={fullName} />
      <Environments fullName={fullName} />
    </>
  );
}
