import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import { SettingsSection } from './settings-section';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { ToggleChips } from './toggle-chips';
import { ToggleRow } from './toggle-row';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

/** Actions admin: permissions, secrets, variables, environments (§7, slice 7). */

type Scope = 'repo' | 'org' | 'environment';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Secret/variable visibility label localised; unknown values pass through. */
function visibilityLabel(t: Translate, visibility: string): string {
  const key = `${'repository.settingsPage.visibility'}${visibility.charAt(0).toUpperCase()}${visibility.slice(1)}`;
  const label = t(key);
  return label === key ? visibility : label;
}

function ActionsPermissions({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const permissions = useQuery(trpc.integrations.githubActionsPermissions.queryOptions(base));
  const setPermissions = useMutation(
    trpc.integrations.githubSetActionsPermissions.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.actionsPermUpdateFailed')),
    }),
  );
  const setWorkflow = useMutation(
    trpc.integrations.githubSetWorkflowPermissions.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.workflowPermUpdateFailed')),
    }),
  );
  if (permissions.isPending) return <Skeleton className="h-20" />;
  if (permissions.isError)
    return (
      <PanelError
        title={t('repository.settingsPage.actionsPermUnavailable')}
        error={permissions.error}
      />
    );
  const data = permissions.data;
  return (
    <SettingsSection
      title={t('repository.settingsPage.actionsPermTitle')}
      description={t('repository.settingsPage.actionsPermDesc')}
    >
      <ToggleRow
        label={t('repository.settingsPage.actionsEnabled')}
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
          {t('repository.settingsPage.allowedActions')}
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
            <option value="all">{t('repository.settingsPage.allowedAll')}</option>
            <option value="local_only">{t('repository.settingsPage.allowedLocalOnly')}</option>
            <option value="selected">{t('repository.settingsPage.allowedSelected')}</option>
          </select>
        </label>
      ) : null}
      <ToggleRow
        label={t('repository.settingsPage.shaPinning')}
        description={t('repository.settingsPage.shaPinningDesc')}
        checked={data.shaPinningRequired}
        disabled={setPermissions.isPending || !data.enabled}
        onChange={(shaPinningRequired) =>
          setPermissions.mutate({ ...base, enabled: data.enabled, shaPinningRequired })
        }
      />
      <label className="flex items-center justify-between gap-3 text-sm">
        {t('repository.settingsPage.workflowToken')}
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
          <option value="read">{t('repository.settingsPage.tokenRead')}</option>
          <option value="write">{t('repository.settingsPage.tokenWrite')}</option>
        </select>
      </label>
      <ToggleRow
        label={t('repository.settingsPage.canApprove')}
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
  const { t } = useTranslation();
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
  const [secretSubmitted, setSecretSubmitted] = useState(false);
  const [variableSubmitted, setVariableSubmitted] = useState(false);
  const setSecret = useMutation(
    trpc.integrations.githubSetActionsSecret.mutationOptions({
      onSuccess: () => {
        setSecretName('');
        setSecretValue('');
        setSecretSubmitted(false);
        invalidate();
        toast.add({ title: t('repository.settingsPage.secretSaved') });
      },
      onError: githubErrorToast(t('repository.settingsPage.saveSecretFailed')),
    }),
  );
  const deleteSecret = useMutation(
    trpc.integrations.githubDeleteActionsSecret.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.deleteSecretFailed')),
    }),
  );
  const setVariable = useMutation(
    trpc.integrations.githubSetActionsVariable.mutationOptions({
      onSuccess: () => {
        setVariableName('');
        setVariableValue('');
        setVariableSubmitted(false);
        invalidate();
        toast.add({ title: t('repository.settingsPage.variableSaved') });
      },
      onError: githubErrorToast(t('repository.settingsPage.saveVariableFailed')),
    }),
  );
  const deleteVariable = useMutation(
    trpc.integrations.githubDeleteActionsVariable.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.deleteVariableFailed')),
    }),
  );

  const secretErrors = secretSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-secret-name',
            label: t('repository.settingsPage.secretNameAria'),
            value: secretName,
          },
          {
            fieldId: 'github-secret-value',
            label: t('repository.settingsPage.valuePlaceholder'),
            value: secretValue,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitSecret = () => {
    setSecretSubmitted(true);
    const first = validateRequiredText(
      [
        { fieldId: 'github-secret-name', label: '', value: secretName },
        { fieldId: 'github-secret-value', label: '', value: secretValue },
      ],
      t('formFieldRequired'),
    )[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    setSecret.mutate({ ...scoped, name: secretName.trim(), value: secretValue });
  };
  const variableErrors = variableSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-variable-name',
            label: t('repository.settingsPage.secretNameAria'),
            value: variableName,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitVariable = () => {
    setVariableSubmitted(true);
    if (!variableName.trim()) {
      focusFormField('github-variable-name');
      return;
    }
    setVariable.mutate({
      ...scoped,
      name: variableName.trim(),
      value: variableValue,
      create: !variables.data?.items.some((item) => item.name === variableName.trim()),
    });
  };
  const secretNameError = secretErrors.find((e) => e.fieldId === 'github-secret-name');
  const secretValueError = secretErrors.find((e) => e.fieldId === 'github-secret-value');

  return (
    <SettingsSection
      title={t('repository.settingsPage.secretsTitle')}
      description={t('repository.settingsPage.secretsDesc')}
    >
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChips
          ariaLabel={t('repository.settingsPage.scopeAria')}
          value={scope}
          onChange={setScope}
          options={[
            ['repo', t('repository.settingsPage.scopeRepo')],
            ['environment', t('repository.settingsPage.scopeEnvironment')],
            ['org', t('repository.settingsPage.scopeOrg')],
          ]}
        />
        {scope === 'environment' ? (
          <Input
            value={environment}
            onChange={(event) => setEnvironment(event.target.value)}
            placeholder={t('repository.settingsPage.environmentPlaceholder')}
            className="h-7 w-44"
          />
        ) : null}
      </div>
      {!ready ? (
        <p className="text-xs text-muted-foreground">
          {t('repository.settingsPage.enterEnvironment')}
        </p>
      ) : (
        <>
          <h4 className="text-xs font-medium text-muted-foreground">
            {t('repository.settingsPage.secrets')}
          </h4>
          {secrets.isPending ? <Skeleton className="h-10" /> : null}
          {secrets.isError ? (
            <PanelError
              title={t('repository.settingsPage.secretsUnavailable')}
              error={secrets.error}
            />
          ) : null}
          {secrets.data?.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('repository.settingsPage.noSecrets')}
            </p>
          ) : null}
          {secrets.data?.items.map((secret) => (
            <div key={secret.name} className="flex items-center gap-2 text-sm">
              <code className="min-w-0 flex-1 truncate">{secret.name}</code>
              {secret.visibility ? (
                <Badge variant="outline">{visibilityLabel(t, secret.visibility)}</Badge>
              ) : null}
              <span className="text-xs text-muted-foreground">
                {t('repository.settingsPage.updatedAgo', { time: relativeTime(secret.updatedAt) })}
              </span>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('repository.settingsPage.deleteSecretAria', { name: secret.name })}
                onClick={() => deleteSecret.mutate({ ...scoped, name: secret.name })}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <FormErrorSummary errors={secretErrors} />
          <div className="flex flex-wrap items-end gap-2">
            <span className="grid gap-1">
              <label htmlFor="github-secret-name" className="text-xs text-muted-foreground">
                {t('repository.settingsPage.secretNameAria')}
                <RequiredMark />
              </label>
              <Input
                id="github-secret-name"
                value={secretName}
                onChange={(event) => setSecretName(event.target.value.toUpperCase())}
                placeholder="SECRET_NAME"
                className="h-7 w-48"
                aria-required="true"
                aria-invalid={!!secretNameError}
                aria-describedby={secretNameError ? 'github-secret-name-error' : undefined}
              />
              {secretNameError && (
                <span id="github-secret-name-error" className="text-xs text-destructive">
                  {secretNameError.message}
                </span>
              )}
            </span>
            <span className="grid min-w-40 flex-1 gap-1">
              <label htmlFor="github-secret-value" className="text-xs text-muted-foreground">
                {t('repository.settingsPage.valuePlaceholder')}
                <RequiredMark />
              </label>
              <Input
                id="github-secret-value"
                type="password"
                value={secretValue}
                onChange={(event) => setSecretValue(event.target.value)}
                placeholder={t('repository.settingsPage.valuePlaceholder')}
                className="h-7"
                aria-required="true"
                aria-invalid={!!secretValueError}
                aria-describedby={secretValueError ? 'github-secret-value-error' : undefined}
              />
              {secretValueError && (
                <span id="github-secret-value-error" className="text-xs text-destructive">
                  {secretValueError.message}
                </span>
              )}
            </span>
            <Button size="sm" disabled={setSecret.isPending} onClick={submitSecret}>
              <Plus className="size-4" /> {t('repository.settingsPage.saveSecret')}
            </Button>
          </div>
          <h4 className="text-xs font-medium text-muted-foreground">
            {t('repository.settingsPage.variables')}
          </h4>
          {variables.isPending ? <Skeleton className="h-10" /> : null}
          {variables.isError ? (
            <PanelError
              title={t('repository.settingsPage.variablesUnavailable')}
              error={variables.error}
            />
          ) : null}
          {variables.data?.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('repository.settingsPage.noVariables')}
            </p>
          ) : null}
          {variables.data?.items.map((variable) => (
            <div key={variable.name} className="flex items-center gap-2 text-sm">
              <code className="shrink-0">{variable.name}</code>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {variable.value}
              </span>
              {variable.visibility ? (
                <Badge variant="outline">{visibilityLabel(t, variable.visibility)}</Badge>
              ) : null}
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('repository.settingsPage.deleteVariableAria', {
                  name: variable.name,
                })}
                onClick={() => deleteVariable.mutate({ ...scoped, name: variable.name })}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <FormErrorSummary errors={variableErrors} />
          <div className="flex flex-wrap items-end gap-2">
            <span className="grid gap-1">
              <label htmlFor="github-variable-name" className="text-xs text-muted-foreground">
                {t('repository.settingsPage.secretNameAria')}
                <RequiredMark />
              </label>
              <Input
                id="github-variable-name"
                value={variableName}
                onChange={(event) => setVariableName(event.target.value.toUpperCase())}
                placeholder="VARIABLE_NAME"
                className="h-7 w-48"
                aria-required="true"
                aria-invalid={variableErrors.length > 0}
                aria-describedby={variableErrors.length ? 'github-variable-name-error' : undefined}
              />
              {variableErrors.length > 0 && (
                <span id="github-variable-name-error" className="text-xs text-destructive">
                  {variableErrors[0]?.message}
                </span>
              )}
            </span>
            <Input
              value={variableValue}
              onChange={(event) => setVariableValue(event.target.value)}
              placeholder={t('repository.settingsPage.valuePlaceholder')}
              aria-label={t('repository.settingsPage.secretValueAria')}
              className="h-7 min-w-40 flex-1"
            />
            <Button size="sm" disabled={setVariable.isPending} onClick={submitVariable}>
              <Plus className="size-4" /> {t('repository.settingsPage.saveVariable')}
            </Button>
          </div>
        </>
      )}
    </SettingsSection>
  );
}

function Environments({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const environments = useQuery(trpc.integrations.githubEnvironments.queryOptions(base));
  const [name, setName] = useState('');
  const [waitTimer, setWaitTimer] = useState(0);
  const [reviewerIds, setReviewerIds] = useState('');
  const [branchPolicy, setBranchPolicy] = useState<'none' | 'protected' | 'custom'>('none');
  const [submitted, setSubmitted] = useState(false);
  const upsert = useMutation(
    trpc.integrations.githubUpsertEnvironment.mutationOptions({
      onSuccess: () => {
        setName('');
        setSubmitted(false);
        invalidate();
        toast.add({ title: t('repository.settingsPage.environmentSaved') });
      },
      onError: githubErrorToast(t('repository.settingsPage.saveEnvironmentFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteEnvironment.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.deleteEnvironmentFailed')),
    }),
  );
  const parseIds = (value: string) =>
    value
      .split(/[\s,]+/)
      .map((part) => Number(part))
      .filter((id) => Number.isInteger(id) && id > 0);
  const formErrors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-environment-name',
            label: t('repository.settingsPage.envName'),
            value: name,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const nameError = formErrors[0];
  const submitEnvironment = () => {
    setSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'github-environment-name',
          label: t('repository.settingsPage.envName'),
          value: name,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    upsert.mutate({
      ...base,
      name: name.trim(),
      waitTimer: Math.round(waitTimer),
      reviewerUserIds: parseIds(reviewerIds),
      protectedBranches: branchPolicy === 'protected' ? true : undefined,
      customBranchPolicies: branchPolicy === 'custom' ? true : undefined,
    });
  };

  return (
    <SettingsSection
      title={t('repository.settingsPage.environmentsTitle')}
      description={t('repository.settingsPage.environmentsDesc')}
    >
      {environments.isPending ? <Skeleton className="h-16" /> : null}
      {environments.isError ? (
        <PanelError
          title={t('repository.settingsPage.environmentsUnavailable')}
          error={environments.error}
        />
      ) : null}
      {environments.data?.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('repository.settingsPage.noEnvironments')}
        </p>
      ) : null}
      {environments.data?.items.map((environment) => (
        <div key={environment.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{environment.name}</span>
          {environment.protectionRules.map((rule) => (
            <Badge key={rule.id} variant="outline">
              {rule.type === 'wait_timer'
                ? t('repository.settingsPage.waitBadge', { minutes: rule.waitTimer ?? 0 })
                : rule.type === 'required_reviewers'
                  ? t(
                      rule.reviewers.length === 1
                        ? 'repository.settingsPage.reviewerBadge'
                        : 'repository.settingsPage.reviewersBadge',
                      { count: rule.reviewers.length },
                    )
                  : rule.type}
            </Badge>
          ))}
          {environment.deploymentBranchPolicy ? (
            <Badge variant="outline">
              {environment.deploymentBranchPolicy.protectedBranches
                ? t('repository.settingsPage.protectedBranchesBadge')
                : t('repository.settingsPage.customPoliciesBadge')}
            </Badge>
          ) : null}
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('repository.settingsPage.deleteEnvironmentAria', {
              name: environment.name,
            })}
            onClick={() => remove.mutate({ ...base, name: environment.name })}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <FormErrorSummary errors={formErrors} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1 text-xs text-muted-foreground">
          <label htmlFor="github-environment-name">
            {t('repository.settingsPage.envName')}
            <RequiredMark />
          </label>
          <Input
            id="github-environment-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                submitEnvironment();
              }
            }}
            placeholder="production"
            className="h-7 w-40"
            aria-required="true"
            aria-invalid={!!nameError}
            aria-describedby={nameError ? 'github-environment-name-error' : undefined}
          />
          {nameError ? (
            <span id="github-environment-name-error" className="text-destructive">
              {nameError.message}
            </span>
          ) : null}
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          {t('repository.settingsPage.waitTimer')}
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
          {t('repository.settingsPage.reviewerIds')}
          <Input
            value={reviewerIds}
            onChange={(event) => setReviewerIds(event.target.value)}
            placeholder="123, 456"
            className="h-7 w-36"
          />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          {t('repository.settingsPage.branchPolicy')}
          <select
            aria-label={t('repository.settingsPage.branchPolicy')}
            className={selectClassName}
            value={branchPolicy}
            onChange={(event) => setBranchPolicy(event.target.value as typeof branchPolicy)}
          >
            <option value="none">{t('repository.settingsPage.policyAllBranches')}</option>
            <option value="protected">{t('repository.settingsPage.policyProtectedOnly')}</option>
            <option value="custom">{t('repository.settingsPage.policyCustom')}</option>
          </select>
        </div>
        <Button size="sm" disabled={upsert.isPending} onClick={submitEnvironment}>
          <Plus className="size-4" /> {t('repository.settingsPage.saveEnvironment')}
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
