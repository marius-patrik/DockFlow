import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { isValidActionsName } from '@dockflow/lib/github-org-settings';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ORG_BASE_PERMISSIONS,
  ORG_CREATION_TYPES,
  ORG_PRIVILEGE_FIELDS,
} from '../../functions/github-org-settings';
import { getForgeHost } from '../forge-host/get-forge-host';
import {
  githubErrorToast,
  relativeTime,
  SettingsSection,
  selectClassName,
  ToggleRow,
  useInvalidateGitHub,
} from './shared';

/**
 * Organisation Settings tab (Repository parity slice 21): profile,
 * member privileges, Actions permissions/allowed actions/workflow
 * token defaults, org Actions secrets + variables (slice-7 scoped
 * procedures), audit log, and SAML/SSO state (read-only — GitHub
 * has no SAML write API for user tokens).
 */

const PROFILE_FIELDS = [
  ['name', 'profileName'],
  ['description', 'profileDescription'],
  ['company', 'profileCompany'],
  ['blog', 'profileBlog'],
  ['location', 'profileLocation'],
  ['email', 'profileEmail'],
  ['twitterUsername', 'profileTwitter'],
] as const;

type ProfileKey = (typeof PROFILE_FIELDS)[number][0];

function OrgSecrets({ org }: { org: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [visibility, setVisibility] = useState<'all' | 'private' | 'selected'>('private');
  const scoped = { owner: org, repo: org, scope: 'org' as const };
  const secrets = useQuery(trpc.integrations.githubActionsSecrets.queryOptions(scoped));
  const variables = useQuery(trpc.integrations.githubActionsVariables.queryOptions(scoped));
  const done = (title: string) => () => {
    toast.add({ title });
    setName('');
    setValue('');
    invalidate();
  };
  const setSecret = useMutation(
    trpc.integrations.githubSetActionsSecret.mutationOptions({
      onSuccess: done(t('repository.orgsPage.secretSaved')),
      onError: githubErrorToast(t('repository.orgsPage.secretSaveFailed')),
    }),
  );
  const deleteSecret = useMutation(
    trpc.integrations.githubDeleteActionsSecret.mutationOptions({
      onSuccess: done(t('repository.orgsPage.secretDeleted')),
      onError: githubErrorToast(t('repository.orgsPage.secretDeleteFailed')),
    }),
  );
  const setVariable = useMutation(
    trpc.integrations.githubSetActionsVariable.mutationOptions({
      onSuccess: done(t('repository.orgsPage.variableSaved')),
      onError: githubErrorToast(t('repository.orgsPage.variableSaveFailed')),
    }),
  );
  const deleteVariable = useMutation(
    trpc.integrations.githubDeleteActionsVariable.mutationOptions({
      onSuccess: done(t('repository.orgsPage.variableDeleted')),
      onError: githubErrorToast(t('repository.orgsPage.variableDeleteFailed')),
    }),
  );
  const nameValid = isValidActionsName(name.trim());
  return (
    <SettingsSection
      title={t('repository.orgsPage.secretsTitle')}
      description={t('repository.orgsPage.secretsDesc')}
    >
      {secrets.isError ? (
        <p className="text-xs text-muted-foreground">
          {t('repository.orgsPage.secretsNotVisible')}
        </p>
      ) : (
        (secrets.data?.items ?? []).map((secret) => (
          <span key={secret.name} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate font-mono text-xs">{secret.name}</span>
            {secret.visibility ? (
              <Badge variant="outline">
                {t(
                  `repository.orgsPage.vis${secret.visibility.charAt(0).toUpperCase() + secret.visibility.slice(1)}Badge`,
                )}
              </Badge>
            ) : null}
            <span className="text-xs text-muted-foreground">
              {t('repository.orgsPage.updatedAgo', { time: relativeTime(secret.updatedAt) })}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('repository.orgsPage.deleteSecretAria', { name: secret.name })}
              disabled={deleteSecret.isPending}
              onClick={() => deleteSecret.mutate({ ...scoped, name: secret.name })}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </span>
        ))
      )}
      {(variables.data?.items ?? []).map((variable) => (
        <span key={variable.name} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-mono text-xs">
            {variable.name} = {variable.value}
          </span>
          {variable.visibility ? (
            <Badge variant="outline">
              {t(
                `repository.orgsPage.vis${variable.visibility.charAt(0).toUpperCase() + variable.visibility.slice(1)}Badge`,
              )}
            </Badge>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('repository.orgsPage.deleteVariableAria', { name: variable.name })}
            disabled={deleteVariable.isPending}
            onClick={() => deleteVariable.mutate({ ...scoped, name: variable.name })}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </span>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label={t('repository.orgsPage.secretNameAria')}
          placeholder="NAME"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="h-8 w-44 font-mono text-xs"
        />
        <Input
          aria-label={t('repository.orgsPage.secretValueAria')}
          placeholder={t('repository.orgsPage.valuePlaceholder')}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="h-8 min-w-40 flex-1 text-xs"
        />
        <ChoiceSelect
          aria-label={t('repository.orgsPage.visibility')}
          className={selectClassName}
          value={visibility}
          onValueChange={(event) => setVisibility(event as typeof visibility)}
        >
          <option value="private">{t('repository.orgsPage.visPrivate')}</option>
          <option value="all">{t('repository.orgsPage.visAll')}</option>
          <option value="selected">{t('repository.orgsPage.visSelected')}</option>
        </ChoiceSelect>
        <Button
          size="sm"
          disabled={!nameValid || !value || setSecret.isPending}
          onClick={() => setSecret.mutate({ ...scoped, name: name.trim(), value, visibility })}
        >
          {t('repository.orgsPage.saveSecret')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!nameValid || setVariable.isPending}
          onClick={() => setVariable.mutate({ ...scoped, name: name.trim(), value, visibility })}
        >
          {t('repository.orgsPage.saveVariable')}
        </Button>
      </div>
      {name && !nameValid ? (
        <p className="text-xs text-destructive">{t('repository.orgsPage.nameRule')}</p>
      ) : null}
    </SettingsSection>
  );
}

function OrgAuditLog({ org }: { org: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [applied, setApplied] = useState<{
    actor?: string | undefined;
    action?: string | undefined;
  }>({});
  const audit = useQuery(
    trpc.integrations.githubOrgAuditLog.queryOptions({ org, ...applied, perPage: 50 }),
  );
  return (
    <SettingsSection
      title={t('repository.orgsPage.auditTitle')}
      description={t('repository.orgsPage.auditDesc')}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label={t('repository.orgsPage.auditActorAria')}
          placeholder="actor"
          value={actor}
          onChange={(event) => setActor(event.target.value)}
          className="h-8 w-36 text-xs"
        />
        <Input
          aria-label={t('repository.orgsPage.auditActionAria')}
          placeholder="action"
          value={action}
          onChange={(event) => setAction(event.target.value)}
          className="h-8 w-44 text-xs"
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            setApplied({
              actor: actor.trim() || undefined,
              action: action.trim() || undefined,
            })
          }
        >
          {t('repository.orgsPage.filterAudit')}
        </Button>
      </div>
      {audit.isPending ? (
        <Skeleton className="h-16 w-auto" />
      ) : audit.isError ? (
        <p className="text-xs text-muted-foreground">
          {t('repository.orgsPage.auditNotAvailable')}
        </p>
      ) : audit.data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('repository.orgsPage.auditNoMatch')}</p>
      ) : (
        audit.data.items.map((entry) => (
          <span
            key={`${entry.createdAt}-${entry.action}-${entry.actor}-${entry.repo}-${entry.detail}`}
            className="flex flex-wrap items-baseline gap-x-2 text-xs"
          >
            <span className="font-mono">{entry.action}</span>
            <span className="text-muted-foreground">
              {entry.actor}
              {entry.repo ? ` · ${entry.repo}` : ''}
              {entry.detail ? ` · ${entry.detail}` : ''} · {relativeTime(entry.createdAt)}
            </span>
          </span>
        ))
      )}
    </SettingsSection>
  );
}

export function OrgSettings({ org }: { org: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const settings = useQuery(trpc.integrations.githubOrgSettings.queryOptions({ org }));
  const [profile, setProfile] = useState<Record<ProfileKey, string> | null>(null);
  const [patterns, setPatterns] = useState<string | null>(null);
  const data = settings.data;

  useEffect(() => {
    if (data && profile === null) {
      setProfile({
        name: data.profile.name,
        description: data.profile.description,
        company: data.profile.company,
        blog: data.profile.blog,
        location: data.profile.location,
        email: data.profile.email,
        twitterUsername: data.profile.twitterUsername,
      });
    }
    if (data?.allowedActions && patterns === null)
      setPatterns(data.allowedActions.patternsAllowed.join('\n'));
  }, [data, profile, patterns]);

  const done = (title: string) => () => {
    toast.add({ title });
    invalidate();
  };
  const update = useMutation(
    trpc.integrations.githubUpdateOrgSettings.mutationOptions({
      onSuccess: done(t('repository.orgsPage.settingsSaved')),
      onError: githubErrorToast(t('repository.orgsPage.settingsSaveFailed')),
    }),
  );
  const setActions = useMutation(
    trpc.integrations.githubSetOrgActionsPermissions.mutationOptions({
      onSuccess: done(t('repository.orgsPage.actionsPermSaved')),
      onError: githubErrorToast(t('repository.orgsPage.actionsPermFailed')),
    }),
  );
  const setAllowed = useMutation(
    trpc.integrations.githubSetOrgAllowedActions.mutationOptions({
      onSuccess: done(t('repository.orgsPage.allowedSaved')),
      onError: githubErrorToast(t('repository.orgsPage.allowedFailed')),
    }),
  );
  const setWorkflow = useMutation(
    trpc.integrations.githubSetOrgWorkflowPermissions.mutationOptions({
      onSuccess: done(t('repository.orgsPage.workflowSaved')),
      onError: githubErrorToast(t('repository.orgsPage.workflowFailed')),
    }),
  );

  if (settings.isPending) return <Skeleton className="m-1 h-32 w-auto" />;
  if (settings.isError)
    return (
      <PanelError
        title={t('repository.orgsPage.settingsLoadFailed')}
        error={settings.error}
        onRetry={() => void settings.refetch()}
      />
    );
  if (!data) return null;
  const isOwner = data.viewerRole === 'admin';

  return (
    <div className="grid gap-3 p-1">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {data.viewerRole ? (
          <Badge variant="outline">
            {t('repository.orgsPage.yourRole', { role: data.viewerRole })}
          </Badge>
        ) : null}
        {data.profile.plan ? (
          <Badge variant="outline">
            {t('repository.orgsPage.planBadge', { plan: data.profile.plan })}
          </Badge>
        ) : null}
        {data.profile.twoFactorRequired !== null ? (
          <Badge variant="outline">
            {data.profile.twoFactorRequired
              ? t('repository.orgsPage.twoFactorRequired')
              : t('repository.orgsPage.twoFactorNotRequired')}
          </Badge>
        ) : null}
        {!isOwner ? <span>{t('repository.orgsPage.ownerOnlyNote')}</span> : null}
      </p>

      <SettingsSection
        title={t('repository.orgsPage.profileTitle')}
        description={t('repository.orgsPage.profileDesc')}
      >
        {PROFILE_FIELDS.map(([key, labelKey]) => (
          <div key={key} className="grid gap-1 text-xs text-muted-foreground">
            {t(`repository.orgsPage.${labelKey}`)}
            <Input
              aria-label={t(`repository.orgsPage.${labelKey}`)}
              value={profile?.[key] ?? ''}
              disabled={!isOwner}
              onChange={(event) =>
                setProfile((current) =>
                  current ? { ...current, [key]: event.target.value } : current,
                )
              }
              className="h-8 text-sm"
            />
          </div>
        ))}
        <Button
          size="sm"
          className="justify-self-start"
          disabled={!isOwner || !profile || update.isPending}
          onClick={() => profile && update.mutate({ org, profile })}
        >
          {t('repository.orgsPage.saveProfile')}
        </Button>
      </SettingsSection>

      <SettingsSection
        title={t('repository.orgsPage.privilegesTitle')}
        description={t('repository.orgsPage.privilegesDesc')}
      >
        {ORG_PRIVILEGE_FIELDS.map((field) => {
          const value = data.privileges[field.key];
          const privKey = field.key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
          const privLabel = t(
            `repository.orgsPage.priv${privKey.charAt(0).toUpperCase() + privKey.slice(1)}Label`,
          );
          const privDesc = t(
            `repository.orgsPage.priv${privKey.charAt(0).toUpperCase() + privKey.slice(1)}Desc`,
          );
          if (value === undefined)
            return (
              <p key={field.key} className="text-xs text-muted-foreground">
                {t('repository.orgsPage.notVisibleToRole', { label: privLabel })}
              </p>
            );
          if (field.kind === 'boolean')
            return (
              <ToggleRow
                key={field.key}
                label={privLabel}
                description={privDesc}
                checked={value === true}
                disabled={!isOwner || update.isPending}
                onChange={(checked) => update.mutate({ org, privileges: { [field.key]: checked } })}
              />
            );
          const options = field.kind === 'permission' ? ORG_BASE_PERMISSIONS : ORG_CREATION_TYPES;
          return (
            <div key={field.key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm">{privLabel}</p>
                <p className="text-xs text-muted-foreground">{privDesc}</p>
              </div>
              <ChoiceSelect
                aria-label={privLabel}
                className={selectClassName}
                value={String(value)}
                disabled={!isOwner || update.isPending}
                onValueChange={(event) =>
                  update.mutate({ org, privileges: { [field.key]: event } })
                }
              >
                {options.map((option) => (
                  <option key={option} value={option}>
                    {t(
                      `repository.orgsPage.${field.kind === 'permission' ? 'base' : 'creation'}${option.charAt(0).toUpperCase() + option.slice(1)}`,
                    )}
                  </option>
                ))}
              </ChoiceSelect>
            </div>
          );
        })}
      </SettingsSection>

      <SettingsSection
        title={t('repository.orgsPage.actionsTitle')}
        description={t('repository.orgsPage.actionsDesc')}
      >
        {data.actions ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1">{t('repository.orgsPage.actionsEnabledFor')}</span>
              <ChoiceSelect
                aria-label={t('repository.orgsPage.actionsEnabledAria')}
                className={selectClassName}
                value={data.actions.enabledRepositories}
                disabled={!isOwner || setActions.isPending}
                onValueChange={(event) =>
                  setActions.mutate({
                    org,
                    enabledRepositories: event as 'all' | 'none' | 'selected',
                    allowedActions: data.actions?.allowedActions ?? undefined,
                    shaPinningRequired: data.actions?.shaPinningRequired,
                  })
                }
              >
                <option value="all">{t('repository.orgsPage.enabledAll')}</option>
                <option value="selected">{t('repository.orgsPage.enabledSelected')}</option>
                <option value="none">{t('repository.orgsPage.enabledNone')}</option>
              </ChoiceSelect>
              <ChoiceSelect
                aria-label={t('repository.orgsPage.allowedAria')}
                className={selectClassName}
                value={data.actions.allowedActions ?? 'all'}
                disabled={!isOwner || setActions.isPending}
                onValueChange={(event) =>
                  setActions.mutate({
                    org,
                    enabledRepositories: data.actions?.enabledRepositories ?? 'all',
                    allowedActions: event as 'all' | 'local_only' | 'selected',
                    shaPinningRequired: data.actions?.shaPinningRequired,
                  })
                }
              >
                <option value="all">{t('repository.orgsPage.allowedAll')}</option>
                <option value="local_only">{t('repository.orgsPage.allowedLocal')}</option>
                <option value="selected">{t('repository.orgsPage.allowedSelected')}</option>
              </ChoiceSelect>
            </div>
            <ToggleRow
              label={t('repository.orgsPage.shaPinning')}
              description={t('repository.orgsPage.shaPinningDesc')}
              checked={data.actions.shaPinningRequired}
              disabled={!isOwner || setActions.isPending}
              onChange={(checked) =>
                setActions.mutate({
                  org,
                  enabledRepositories: data.actions?.enabledRepositories ?? 'all',
                  allowedActions: data.actions?.allowedActions ?? undefined,
                  shaPinningRequired: checked,
                })
              }
            />
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t('repository.orgsPage.actionsNotVisible')}
          </p>
        )}
        {data.allowedActions ? (
          <>
            <ToggleRow
              label={t('repository.orgsPage.allowGithubOwned')}
              checked={data.allowedActions.githubOwnedAllowed}
              disabled={!isOwner || setAllowed.isPending}
              onChange={(checked) =>
                setAllowed.mutate({
                  org,
                  githubOwnedAllowed: checked,
                  verifiedAllowed: data.allowedActions?.verifiedAllowed ?? false,
                  patternsText: patterns ?? '',
                })
              }
            />
            <ToggleRow
              label={t('repository.orgsPage.allowVerified')}
              checked={data.allowedActions.verifiedAllowed}
              disabled={!isOwner || setAllowed.isPending}
              onChange={(checked) =>
                setAllowed.mutate({
                  org,
                  githubOwnedAllowed: data.allowedActions?.githubOwnedAllowed ?? false,
                  verifiedAllowed: checked,
                  patternsText: patterns ?? '',
                })
              }
            />
            <div className="grid gap-1 text-xs text-muted-foreground">
              {t('repository.orgsPage.patternsLabel')}
              <Textarea
                aria-label={t('repository.orgsPage.patternsAria')}
                value={patterns ?? ''}
                disabled={!isOwner}
                onChange={(event) => setPatterns(event.target.value)}
                className="font-mono text-xs"
                rows={3}
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              className="justify-self-start"
              disabled={!isOwner || setAllowed.isPending}
              onClick={() =>
                setAllowed.mutate({
                  org,
                  githubOwnedAllowed: data.allowedActions?.githubOwnedAllowed ?? false,
                  verifiedAllowed: data.allowedActions?.verifiedAllowed ?? false,
                  patternsText: patterns ?? '',
                })
              }
            >
              {t('repository.orgsPage.savePatterns')}
            </Button>
          </>
        ) : null}
        {data.workflowPermissions ? (
          <>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span>{t('repository.orgsPage.workflowToken')}</span>
              <ChoiceSelect
                aria-label={t('repository.orgsPage.workflowAria')}
                className={selectClassName}
                value={data.workflowPermissions.defaultWorkflowPermissions}
                disabled={!isOwner || setWorkflow.isPending}
                onValueChange={(event) =>
                  setWorkflow.mutate({
                    org,
                    defaultWorkflowPermissions: event as 'read' | 'write',
                    canApprovePullRequestReviews:
                      data.workflowPermissions?.canApprovePullRequestReviews ?? false,
                  })
                }
              >
                <option value="read">{t('repository.orgsPage.tokenRead')}</option>
                <option value="write">{t('repository.orgsPage.tokenWrite')}</option>
              </ChoiceSelect>
            </div>
            <ToggleRow
              label={t('repository.orgsPage.workflowsApprove')}
              checked={data.workflowPermissions.canApprovePullRequestReviews}
              disabled={!isOwner || setWorkflow.isPending}
              onChange={(checked) =>
                setWorkflow.mutate({
                  org,
                  defaultWorkflowPermissions:
                    data.workflowPermissions?.defaultWorkflowPermissions ?? 'read',
                  canApprovePullRequestReviews: checked,
                })
              }
            />
          </>
        ) : null}
      </SettingsSection>

      <OrgSecrets org={org} />
      <OrgAuditLog org={org} />

      <SettingsSection
        title={t('repository.orgsPage.samlTitle')}
        description={t('repository.orgsPage.samlDesc')}
      >
        {data.saml ? (
          <>
            <p className="flex items-center gap-2 text-sm">
              <Badge variant={data.saml.configured ? 'default' : 'outline'}>
                {data.saml.configured
                  ? t('repository.orgsPage.samlConfigured')
                  : t('repository.orgsPage.samlNotConfigured')}
              </Badge>
              {data.saml.configured
                ? t('repository.orgsPage.samlSummaryConfigured', {
                    count: data.saml.externalIdentities,
                  })
                : t('repository.orgsPage.samlSummaryNot')}
            </p>
            {data.saml.configured ? (
              <dl className="grid gap-1 text-xs text-muted-foreground">
                <span>{t('repository.orgsPage.samlSsoUrl', { url: data.saml.ssoUrl })}</span>
                {data.saml.issuer ? (
                  <span>{t('repository.orgsPage.samlIssuer', { value: data.saml.issuer })}</span>
                ) : null}
                {data.saml.digestMethod ? (
                  <span>
                    {t('repository.orgsPage.samlDigest', { value: data.saml.digestMethod })}
                  </span>
                ) : null}
                {data.saml.signatureMethod ? (
                  <span>
                    {t('repository.orgsPage.samlSignature', { value: data.saml.signatureMethod })}
                  </span>
                ) : null}
              </dl>
            ) : null}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">{t('repository.orgsPage.samlNotVisible')}</p>
        )}
      </SettingsSection>
    </div>
  );
}
