import { useMutation, useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  isValidActionsName,
  ORG_BASE_PERMISSIONS,
  ORG_CREATION_TYPES,
  ORG_PRIVILEGE_FIELDS,
} from '@/lib/github-org-settings';
import { useTRPC } from '@/lib/trpc';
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
  ['name', 'Name'],
  ['description', 'Description'],
  ['company', 'Company'],
  ['blog', 'Website'],
  ['location', 'Location'],
  ['email', 'Public email'],
  ['twitterUsername', 'Twitter / X username'],
] as const;

type ProfileKey = (typeof PROFILE_FIELDS)[number][0];

function OrgSecrets({ org }: { org: string }) {
  const trpc = useTRPC();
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
      onSuccess: done('Organisation secret saved'),
      onError: githubErrorToast('Could not save secret'),
    }),
  );
  const deleteSecret = useMutation(
    trpc.integrations.githubDeleteActionsSecret.mutationOptions({
      onSuccess: done('Organisation secret deleted'),
      onError: githubErrorToast('Could not delete secret'),
    }),
  );
  const setVariable = useMutation(
    trpc.integrations.githubSetActionsVariable.mutationOptions({
      onSuccess: done('Organisation variable saved'),
      onError: githubErrorToast('Could not save variable'),
    }),
  );
  const deleteVariable = useMutation(
    trpc.integrations.githubDeleteActionsVariable.mutationOptions({
      onSuccess: done('Organisation variable deleted'),
      onError: githubErrorToast('Could not delete variable'),
    }),
  );
  const nameValid = isValidActionsName(name.trim());
  return (
    <SettingsSection
      title="Actions secrets and variables"
      description="Organisation scope. Secret values are sealed server-side and never shown again; visibility controls which repositories can use them."
    >
      {secrets.isError ? (
        <p className="text-xs text-muted-foreground">
          Secrets are not visible to your role in this organisation.
        </p>
      ) : (
        (secrets.data?.items ?? []).map((secret) => (
          <span key={secret.name} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate font-mono text-xs">{secret.name}</span>
            {secret.visibility ? (
              <Badge variant="outline">{String(secret.visibility)}</Badge>
            ) : null}
            <span className="text-xs text-muted-foreground">
              updated {relativeTime(secret.updatedAt)}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Delete secret ${secret.name}`}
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
            <Badge variant="outline">{String(variable.visibility)}</Badge>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Delete variable ${variable.name}`}
            disabled={deleteVariable.isPending}
            onClick={() => deleteVariable.mutate({ ...scoped, name: variable.name })}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </span>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Secret or variable name"
          placeholder="NAME"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="h-8 w-44 font-mono text-xs"
        />
        <Input
          aria-label="Secret or variable value"
          placeholder="Value"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="h-8 min-w-40 flex-1 text-xs"
        />
        <select
          aria-label="Visibility"
          className={selectClassName}
          value={visibility}
          onChange={(event) => setVisibility(event.target.value as typeof visibility)}
        >
          <option value="private">private repos</option>
          <option value="all">all repos</option>
          <option value="selected">selected repos</option>
        </select>
        <Button
          size="sm"
          disabled={!nameValid || !value || setSecret.isPending}
          onClick={() => setSecret.mutate({ ...scoped, name: name.trim(), value, visibility })}
        >
          Save secret
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!nameValid || setVariable.isPending}
          onClick={() => setVariable.mutate({ ...scoped, name: name.trim(), value, visibility })}
        >
          Save variable
        </Button>
      </div>
      {name && !nameValid ? (
        <p className="text-xs text-destructive">
          Names use letters, digits and underscores, and cannot start with GITHUB_.
        </p>
      ) : null}
    </SettingsSection>
  );
}

function OrgAuditLog({ org }: { org: string }) {
  const trpc = useTRPC();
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
      title="Audit log"
      description="Owner-only on GitHub. Filter by actor or action (for example repo.create)."
    >
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Audit actor filter"
          placeholder="actor"
          value={actor}
          onChange={(event) => setActor(event.target.value)}
          className="h-8 w-36 text-xs"
        />
        <Input
          aria-label="Audit action filter"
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
          Filter audit log
        </Button>
      </div>
      {audit.isPending ? (
        <Skeleton className="h-16 w-auto" />
      ) : audit.isError ? (
        <p className="text-xs text-muted-foreground">
          The audit log is not available to your role in this organisation.
        </p>
      ) : audit.data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No audit entries match.</p>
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
  const trpc = useTRPC();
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
      onSuccess: done('Organisation settings saved'),
      onError: githubErrorToast('Could not save organisation settings'),
    }),
  );
  const setActions = useMutation(
    trpc.integrations.githubSetOrgActionsPermissions.mutationOptions({
      onSuccess: done('Actions permissions saved'),
      onError: githubErrorToast('Could not save Actions permissions'),
    }),
  );
  const setAllowed = useMutation(
    trpc.integrations.githubSetOrgAllowedActions.mutationOptions({
      onSuccess: done('Allowed actions saved'),
      onError: githubErrorToast('Could not save allowed actions'),
    }),
  );
  const setWorkflow = useMutation(
    trpc.integrations.githubSetOrgWorkflowPermissions.mutationOptions({
      onSuccess: done('Workflow permissions saved'),
      onError: githubErrorToast('Could not save workflow permissions'),
    }),
  );

  if (settings.isPending) return <Skeleton className="m-1 h-32 w-auto" />;
  if (settings.isError)
    return (
      <PanelError
        title="Could not load organisation settings"
        error={settings.error}
        onRetry={() => void settings.refetch()}
      />
    );
  if (!data) return null;
  const isOwner = data.viewerRole === 'admin';

  return (
    <div className="grid gap-3 p-1">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {data.viewerRole ? <Badge variant="outline">your role: {data.viewerRole}</Badge> : null}
        {data.profile.plan ? <Badge variant="outline">plan: {data.profile.plan}</Badge> : null}
        {data.profile.twoFactorRequired !== null ? (
          <Badge variant="outline">
            2FA {data.profile.twoFactorRequired ? 'required' : 'not required'}
          </Badge>
        ) : null}
        {!isOwner ? <span>Owner-only sections show what your role can see.</span> : null}
      </p>

      <SettingsSection title="Profile" description="Shown on the organisation page.">
        {PROFILE_FIELDS.map(([key, label]) => (
          <div key={key} className="grid gap-1 text-xs text-muted-foreground">
            {label}
            <Input
              aria-label={label}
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
          Save profile
        </Button>
      </SettingsSection>

      <SettingsSection
        title="Member privileges"
        description="What members may do across the organisation. Changes apply immediately."
      >
        {ORG_PRIVILEGE_FIELDS.map((field) => {
          const value = data.privileges[field.key];
          if (value === undefined)
            return (
              <p key={field.key} className="text-xs text-muted-foreground">
                {field.label}: not visible to your role
              </p>
            );
          if (field.kind === 'boolean')
            return (
              <ToggleRow
                key={field.key}
                label={field.label}
                description={field.description}
                checked={value === true}
                disabled={!isOwner || update.isPending}
                onChange={(checked) => update.mutate({ org, privileges: { [field.key]: checked } })}
              />
            );
          const options = field.kind === 'permission' ? ORG_BASE_PERMISSIONS : ORG_CREATION_TYPES;
          return (
            <div key={field.key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm">{field.label}</p>
                <p className="text-xs text-muted-foreground">{field.description}</p>
              </div>
              <select
                aria-label={field.label}
                className={selectClassName}
                value={String(value)}
                disabled={!isOwner || update.isPending}
                onChange={(event) =>
                  update.mutate({ org, privileges: { [field.key]: event.target.value } })
                }
              >
                {options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </SettingsSection>

      <SettingsSection
        title="Actions"
        description="Which repositories may run Actions, which actions they may use, and workflow token defaults."
      >
        {data.actions ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1">Actions enabled for</span>
              <select
                aria-label="Actions enabled repositories"
                className={selectClassName}
                value={data.actions.enabledRepositories}
                disabled={!isOwner || setActions.isPending}
                onChange={(event) =>
                  setActions.mutate({
                    org,
                    enabledRepositories: event.target.value as 'all' | 'none' | 'selected',
                    allowedActions: data.actions?.allowedActions ?? undefined,
                    shaPinningRequired: data.actions?.shaPinningRequired,
                  })
                }
              >
                <option value="all">all repositories</option>
                <option value="selected">selected repositories</option>
                <option value="none">no repositories</option>
              </select>
              <select
                aria-label="Allowed actions"
                className={selectClassName}
                value={data.actions.allowedActions ?? 'all'}
                disabled={!isOwner || setActions.isPending}
                onChange={(event) =>
                  setActions.mutate({
                    org,
                    enabledRepositories: data.actions?.enabledRepositories ?? 'all',
                    allowedActions: event.target.value as 'all' | 'local_only' | 'selected',
                    shaPinningRequired: data.actions?.shaPinningRequired,
                  })
                }
              >
                <option value="all">all actions</option>
                <option value="local_only">local actions only</option>
                <option value="selected">selected actions</option>
              </select>
            </div>
            <ToggleRow
              label="Require SHA pinning"
              description="Actions must be pinned to a full-length commit SHA."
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
            Actions permissions are not visible to your role.
          </p>
        )}
        {data.allowedActions ? (
          <>
            <ToggleRow
              label="Allow GitHub-owned actions"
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
              label="Allow verified-creator actions"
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
              Allowed action patterns (one per line, for example actions/*)
              <Textarea
                aria-label="Allowed action patterns"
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
              Save allowed patterns
            </Button>
          </>
        ) : null}
        {data.workflowPermissions ? (
          <>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span>Default workflow token permissions</span>
              <select
                aria-label="Default workflow permissions"
                className={selectClassName}
                value={data.workflowPermissions.defaultWorkflowPermissions}
                disabled={!isOwner || setWorkflow.isPending}
                onChange={(event) =>
                  setWorkflow.mutate({
                    org,
                    defaultWorkflowPermissions: event.target.value as 'read' | 'write',
                    canApprovePullRequestReviews:
                      data.workflowPermissions?.canApprovePullRequestReviews ?? false,
                  })
                }
              >
                <option value="read">read</option>
                <option value="write">write</option>
              </select>
            </div>
            <ToggleRow
              label="Workflows can approve pull requests"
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
        title="SAML single sign-on"
        description="State only: GitHub exposes no SAML write API for user tokens, so configuration stays in organisation settings on GitHub."
      >
        {data.saml ? (
          <>
            <p className="flex items-center gap-2 text-sm">
              <Badge variant={data.saml.configured ? 'default' : 'outline'}>
                {data.saml.configured ? 'configured' : 'not configured'}
              </Badge>
              {data.saml.summary}
            </p>
            {data.saml.configured ? (
              <dl className="grid gap-1 text-xs text-muted-foreground">
                <span>SSO URL: {data.saml.ssoUrl}</span>
                {data.saml.issuer ? <span>Issuer: {data.saml.issuer}</span> : null}
                {data.saml.digestMethod ? <span>Digest: {data.saml.digestMethod}</span> : null}
                {data.saml.signatureMethod ? (
                  <span>Signature: {data.saml.signatureMethod}</span>
                ) : null}
              </dl>
            ) : null}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            SAML state is not visible to your role in this organisation.
          </p>
        )}
      </SettingsSection>
    </div>
  );
}
