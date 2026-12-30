import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { useTRPC } from '@/lib/trpc';
import { DangerZone } from './danger-zone';
import { DeployKeysSettings } from './deploy-keys-settings';
import { githubErrorToast } from './github-error-toast';
import { ModerationSettings } from './moderation-settings';
import { PagesSettings } from './pages-settings';
import { relativeTime } from './relative-time';
import { ActionsAdminSections } from './settings-actions';
import { SettingsRequiredField } from './settings-required-field';
import { SettingsSection } from './settings-section';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { ToggleRow } from './toggle-row';
import { useInvalidateGitHub } from './use-invalidate-git-hub';
import { UserChip } from './user-chip';

/** Repository settings / admin tab (parity slice 7, §16). */

const PERMISSIONS = ['pull', 'triage', 'push', 'maintain', 'admin'] as const;

type Translate = (key: string) => string;

/** Permission label localised in-component; unknown values pass through raw. */
function permissionLabel(t: Translate, permission: string): string {
  const key = `${'repository.settingsPage.perm'}${permission.charAt(0).toUpperCase()}${permission.slice(1)}`;
  const label = t(key);
  return label === key ? permission : label;
}

function GeneralSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const settings = useQuery(trpc.integrations.githubRepoSettings.queryOptions(base));
  const update = useMutation(
    trpc.integrations.githubUpdateRepoSettings.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.generalUpdateFailed')),
    }),
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [homepage, setHomepage] = useState('');
  const [defaultBranch, setDefaultBranch] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? collectFormErrors([
        {
          fieldId: 'repo-settings-name',
          label: t('repository.settingsPage.repoName'),
          message: name.trim() ? null : t('formFieldRequired'),
        },
        {
          fieldId: 'repo-settings-default-branch',
          label: t('repository.settingsPage.defaultBranch'),
          message: defaultBranch.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const submit = () => {
    setSubmitted(true);
    if (!name.trim()) return focusFormField('repo-settings-name');
    if (!defaultBranch.trim()) return focusFormField('repo-settings-default-branch');
    setSubmitted(false);
    update.mutate({
      ...base,
      name: name.trim(),
      description: description.trim() || null,
      homepage: homepage.trim() || null,
      defaultBranch: defaultBranch.trim(),
    });
  };
  useEffect(() => {
    if (!settings.data) return;
    setName(settings.data.name);
    setDescription(settings.data.description ?? '');
    setHomepage(settings.data.homepage ?? '');
    setDefaultBranch(settings.data.defaultBranch);
  }, [settings.data]);

  if (settings.isPending) return <Skeleton className="h-32" />;
  if (settings.isError)
    return (
      <PanelError title={t('repository.settingsPage.generalUnavailable')} error={settings.error} />
    );
  const data = settings.data;
  const toggle = (fields: Record<string, boolean>) => update.mutate({ ...base, ...fields });

  return (
    <SettingsSection
      title={t('repository.settingsPage.generalTitle')}
      description={
        data.permissions?.admin
          ? t('repository.settingsPage.adminAccess')
          : t('repository.settingsPage.adminNeeded')
      }
    >
      <FormErrorSummary errors={errors} />
      <div className="grid gap-2 sm:grid-cols-2">
        <SettingsRequiredField
          id="repo-settings-name"
          label={t('repository.settingsPage.repoName')}
          value={name}
          onChange={setName}
          onEnter={submit}
          error={errors.find((e) => e.fieldId === 'repo-settings-name')?.message ?? ''}
        />
        <SettingsRequiredField
          id="repo-settings-default-branch"
          label={t('repository.settingsPage.defaultBranch')}
          value={defaultBranch}
          onChange={setDefaultBranch}
          onEnter={submit}
          error={errors.find((e) => e.fieldId === 'repo-settings-default-branch')?.message ?? ''}
        />
        <div className="grid gap-1 text-xs text-muted-foreground sm:col-span-2">
          {t('repository.settingsPage.description')}
          <Input
            aria-label={t('repository.settingsPage.description')}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="h-7"
          />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground sm:col-span-2">
          {t('repository.settingsPage.homepage')}
          <Input
            aria-label={t('repository.settingsPage.homepage')}
            value={homepage}
            onChange={(event) => setHomepage(event.target.value)}
            className="h-7"
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button size="sm" disabled={update.isPending} onClick={submit}>
          {t('repository.settingsPage.saveGeneral')}
        </Button>
      </div>
      <ToggleRow
        label={t('repository.settingsPage.privateRepo')}
        checked={data.private}
        disabled={update.isPending}
        onChange={(value) => toggle({ private: value })}
      />
      <ToggleRow
        label={t('repository.settingsPage.templateRepo')}
        checked={data.isTemplate}
        disabled={update.isPending}
        onChange={(value) => toggle({ isTemplate: value })}
      />
      <h4 className="text-xs font-medium text-muted-foreground">
        {t('repository.settingsPage.features')}
      </h4>
      <ToggleRow
        label={t('repository.settingsPage.featureIssues')}
        checked={data.hasIssues}
        onChange={(v) => toggle({ hasIssues: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.featureProjects')}
        checked={data.hasProjects}
        onChange={(v) => toggle({ hasProjects: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.featureWiki')}
        checked={data.hasWiki}
        onChange={(v) => toggle({ hasWiki: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.featureDiscussions')}
        checked={data.hasDiscussions}
        onChange={(v) => toggle({ hasDiscussions: v })}
      />
      <h4 className="text-xs font-medium text-muted-foreground">
        {t('repository.settingsPage.pullRequests')}
      </h4>
      <ToggleRow
        label={t('repository.settingsPage.allowMerge')}
        checked={data.allowMergeCommit}
        onChange={(v) => toggle({ allowMergeCommit: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.allowSquash')}
        checked={data.allowSquashMerge}
        onChange={(v) => toggle({ allowSquashMerge: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.allowRebase')}
        checked={data.allowRebaseMerge}
        onChange={(v) => toggle({ allowRebaseMerge: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.allowAutoMerge')}
        checked={data.allowAutoMerge}
        onChange={(v) => toggle({ allowAutoMerge: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.deleteHead')}
        checked={data.deleteBranchOnMerge}
        onChange={(v) => toggle({ deleteBranchOnMerge: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.requireSignoff')}
        checked={data.webCommitSignoffRequired}
        onChange={(v) => toggle({ webCommitSignoffRequired: v })}
      />
      <ToggleRow
        label={t('repository.settingsPage.allowForking')}
        checked={data.allowForking}
        onChange={(v) => toggle({ allowForking: v })}
      />
    </SettingsSection>
  );
}

function AccessSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const access = useQuery(trpc.integrations.githubCollaborators.queryOptions(base));
  const [username, setUsername] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? collectFormErrors([
        {
          fieldId: 'repo-settings-username',
          label: t('repository.settingsPage.usernamePlaceholder'),
          message: username.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const [permission, setPermission] = useState<(typeof PERMISSIONS)[number]>('push');
  const add = useMutation(
    trpc.integrations.githubAddCollaborator.mutationOptions({
      onSuccess: (result) => {
        setUsername('');
        invalidate();
        toast.add({
          title: result.invited
            ? t('repository.settingsPage.invitationSent')
            : t('repository.settingsPage.permissionUpdated'),
        });
      },
      onError: githubErrorToast(t('repository.settingsPage.addCollaboratorFailed')),
    }),
  );
  const submit = () => {
    setSubmitted(true);
    if (!username.trim()) return focusFormField('repo-settings-username');
    setSubmitted(false);
    add.mutate({ ...base, username: username.trim(), permission });
  };
  const remove = useMutation(
    trpc.integrations.githubRemoveCollaborator.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.removeCollaboratorFailed')),
    }),
  );
  const updateInvitation = useMutation(
    trpc.integrations.githubUpdateInvitation.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.updateInvitationFailed')),
    }),
  );
  const deleteInvitation = useMutation(
    trpc.integrations.githubDeleteInvitation.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.deleteInvitationFailed')),
    }),
  );

  return (
    <SettingsSection
      title={t('repository.settingsPage.accessTitle')}
      description={t('repository.settingsPage.accessDesc')}
    >
      {access.isPending ? <Skeleton className="h-20" /> : null}
      {access.isError ? (
        <PanelError title={t('repository.settingsPage.accessUnavailable')} error={access.error} />
      ) : null}
      {access.data?.collaborators.map((collaborator) => (
        <div key={collaborator.user?.login} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1">
            <UserChip user={collaborator.user} />
          </span>
          {collaborator.permission ? (
            <Badge variant="outline">{permissionLabel(t, collaborator.permission)}</Badge>
          ) : null}
          {collaborator.user ? (
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('repository.settingsPage.removeCollaboratorAria', {
                login: collaborator.user.login,
              })}
              onClick={() =>
                collaborator.user && remove.mutate({ ...base, username: collaborator.user.login })
              }
            >
              <Trash2 className="size-4" />
            </Button>
          ) : null}
        </div>
      ))}
      {access.data?.invitations.map((invitation) => (
        <div key={invitation.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1">
            <UserChip user={invitation.invitee} />{' '}
            <span className="text-xs text-muted-foreground">
              {t('repository.settingsPage.invitedAgo', {
                time: relativeTime(invitation.createdAt),
              })}
              {invitation.expired ? ` · ${t('repository.settingsPage.expired')}` : ''}
            </span>
          </span>
          <select
            className={selectClassName}
            value={invitation.permission}
            aria-label={t('repository.settingsPage.invitationPermission')}
            onChange={(event) =>
              updateInvitation.mutate({
                ...base,
                invitationId: invitation.id,
                permission: event.target.value as (typeof PERMISSIONS)[number],
              })
            }
          >
            {PERMISSIONS.map((option) => (
              <option key={option} value={option}>
                {permissionLabel(t, option)}
              </option>
            ))}
          </select>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('repository.settingsPage.deleteInvitation')}
            onClick={() => deleteInvitation.mutate({ ...base, invitationId: invitation.id })}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      {access.data?.teams.map((team) => (
        <div key={team.id} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate">
            {team.name} <span className="text-xs text-muted-foreground">@{team.slug}</span>
          </span>
          <Badge variant="outline">{permissionLabel(t, team.permission)}</Badge>
        </div>
      ))}
      <FormErrorSummary errors={errors} />
      <div className="flex flex-wrap items-end gap-2">
        <SettingsRequiredField
          id="repo-settings-username"
          label={t('repository.settingsPage.usernamePlaceholder')}
          value={username}
          onChange={setUsername}
          onEnter={submit}
          error={errors[0]?.message ?? ''}
          className="h-7 w-48"
        />
        <select
          className={selectClassName}
          value={permission}
          aria-label={t('repository.settingsPage.permission')}
          onChange={(event) => setPermission(event.target.value as typeof permission)}
        >
          {PERMISSIONS.map((option) => (
            <option key={option} value={option}>
              {permissionLabel(t, option)}
            </option>
          ))}
        </select>
        <Button size="sm" disabled={add.isPending} onClick={submit}>
          <Plus className="size-4" /> {t('repository.settingsPage.addCollaborator')}
        </Button>
      </div>
    </SettingsSection>
  );
}

const RULESET_RULES = [
  ['deletion', 'repository.settingsPage.ruleDeletion'],
  ['non_fast_forward', 'repository.settingsPage.ruleNonFastForward'],
  ['required_linear_history', 'repository.settingsPage.ruleLinearHistory'],
  ['required_signatures', 'repository.settingsPage.ruleSignatures'],
  ['pull_request', 'repository.settingsPage.rulePullRequest'],
  ['creation', 'repository.settingsPage.ruleCreation'],
  ['update', 'repository.settingsPage.ruleUpdate'],
] as const;

function RulesetsSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const rulesets = useQuery(trpc.integrations.githubRulesets.queryOptions(base));
  const [name, setName] = useState('');
  const [include, setInclude] = useState('~DEFAULT_BRANCH');
  const [selected, setSelected] = useState<string[]>(['deletion', 'non_fast_forward']);
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? collectFormErrors([
        {
          fieldId: 'repo-settings-ruleset-name',
          label: t('repository.settingsPage.rulesetNamePlaceholder'),
          message: name.trim() ? null : t('formFieldRequired'),
        },
        {
          fieldId: 'repo-settings-ruleset-rules',
          label: t('repository.settingsPage.rulesetsTitle'),
          message: selected.length ? null : t('repository.settingsPage.rulesetRulesRequired'),
        },
      ])
    : [];
  const create = useMutation(
    trpc.integrations.githubCreateRuleset.mutationOptions({
      onSuccess: () => {
        setName('');
        invalidate();
        toast.add({ title: t('repository.settingsPage.rulesetCreated') });
      },
      onError: githubErrorToast(t('repository.settingsPage.createRulesetFailed')),
    }),
  );
  const submit = () => {
    setSubmitted(true);
    if (!name.trim() || selected.length === 0) return focusFormField('repo-settings-ruleset-name');
    setSubmitted(false);
    create.mutate({
      ...base,
      name: name.trim(),
      include: include
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean),
      rules: selected as Array<(typeof RULESET_RULES)[number][0]>,
    });
  };
  const setEnforcement = useMutation(
    trpc.integrations.githubUpdateRulesetEnforcement.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.updateRulesetFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteRuleset.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.deleteRulesetFailed')),
    }),
  );

  return (
    <SettingsSection
      title={t('repository.settingsPage.rulesetsTitle')}
      description={t('repository.settingsPage.rulesetsDesc')}
    >
      {rulesets.isPending ? <Skeleton className="h-16" /> : null}
      {rulesets.isError ? (
        <PanelError
          title={t('repository.settingsPage.rulesetsUnavailable')}
          error={rulesets.error}
        />
      ) : null}
      {rulesets.data?.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('repository.settingsPage.noRulesets')}</p>
      ) : null}
      {rulesets.data?.items.map((ruleset) => (
        <div key={ruleset.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{ruleset.name}</span>
          <Badge variant="outline">
            {ruleset.target === 'branch'
              ? t('repository.settingsPage.targetBranch')
              : ruleset.target === 'tag'
                ? t('repository.settingsPage.targetTag')
                : ruleset.target}
          </Badge>
          <select
            className={selectClassName}
            value={ruleset.enforcement}
            aria-label={t('repository.settingsPage.enforcementAria', { name: ruleset.name })}
            onChange={(event) =>
              setEnforcement.mutate({
                ...base,
                rulesetId: ruleset.id,
                enforcement: event.target.value as 'disabled' | 'active' | 'evaluate',
              })
            }
          >
            <option value="active">{t('repository.settingsPage.enforcementActive')}</option>
            <option value="evaluate">{t('repository.settingsPage.enforcementEvaluate')}</option>
            <option value="disabled">{t('repository.settingsPage.enforcementDisabled')}</option>
          </select>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('repository.settingsPage.deleteRulesetAria', { name: ruleset.name })}
            onClick={() => remove.mutate({ ...base, rulesetId: ruleset.id })}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <FormErrorSummary errors={errors} />
      <div className="flex flex-wrap items-end gap-2">
        <SettingsRequiredField
          id="repo-settings-ruleset-name"
          label={t('repository.settingsPage.rulesetNamePlaceholder')}
          value={name}
          onChange={setName}
          onEnter={submit}
          error={errors.find((e) => e.fieldId === 'repo-settings-ruleset-name')?.message ?? ''}
          className="h-7 w-44"
        />
        <Input
          value={include}
          onChange={(event) => setInclude(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
          }}
          aria-label={t('repository.settingsPage.rulesetsTitle')}
          placeholder="~DEFAULT_BRANCH or refs/heads/main"
          className="h-7 min-w-48 flex-1"
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {RULESET_RULES.map(([rule, label]) => (
          <Button
            variant="secondary"
            size="sm"
            key={rule}
            type="button"
            aria-pressed={selected.includes(rule)}
            data-highlight-active={selected.includes(rule) || undefined}
            onClick={() =>
              setSelected((current) =>
                current.includes(rule)
                  ? current.filter((item) => item !== rule)
                  : [...current, rule],
              )
            }
            className={
              selected.includes(rule)
                ? 'rounded-md px-2 py-1 text-xs font-medium'
                : 'rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent'
            }
          >
            {t(label)}
          </Button>
        ))}
      </div>
      <div className="flex justify-end">
        <Button size="sm" disabled={create.isPending} onClick={submit}>
          <Plus className="size-4" /> {t('repository.settingsPage.createRuleset')}
        </Button>
      </div>
    </SettingsSection>
  );
}

function WebhooksSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const webhooks = useQuery(trpc.integrations.githubWebhooks.queryOptions(base));
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState('push');
  const [secret, setSecret] = useState('');
  const [deliveriesFor, setDeliveriesFor] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? collectFormErrors([
        {
          fieldId: 'repo-settings-webhook-url',
          label: t('repository.settingsPage.webhooksTitle'),
          message: url.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const deliveries = useQuery({
    ...trpc.integrations.githubWebhookDeliveries.queryOptions({
      ...base,
      hookId: deliveriesFor ?? 0,
    }),
    enabled: deliveriesFor !== null,
  });
  const create = useMutation(
    trpc.integrations.githubCreateWebhook.mutationOptions({
      onSuccess: () => {
        setUrl('');
        setSecret('');
        invalidate();
        toast.add({ title: t('repository.settingsPage.webhookCreated') });
      },
      onError: githubErrorToast(t('repository.settingsPage.createWebhookFailed')),
    }),
  );
  const submit = () => {
    setSubmitted(true);
    if (!url.trim()) return focusFormField('repo-settings-webhook-url');
    setSubmitted(false);
    create.mutate({
      ...base,
      url: url.trim(),
      events: events
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean),
      secret: secret || undefined,
    });
  };
  const update = useMutation(
    trpc.integrations.githubUpdateWebhook.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.updateWebhookFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteWebhook.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.deleteWebhookFailed')),
    }),
  );
  const ping = useMutation(
    trpc.integrations.githubPingWebhook.mutationOptions({
      onSuccess: () => toast.add({ title: t('repository.settingsPage.pingSent') }),
      onError: githubErrorToast(t('repository.settingsPage.pingFailed')),
    }),
  );
  const redeliver = useMutation(
    trpc.integrations.githubRedeliverWebhook.mutationOptions({
      onSuccess: () => toast.add({ title: t('repository.settingsPage.redeliveryQueued') }),
      onError: githubErrorToast(t('repository.settingsPage.redeliverFailed')),
    }),
  );

  return (
    <SettingsSection
      title={t('repository.settingsPage.webhooksTitle')}
      description={t('repository.settingsPage.webhooksDesc')}
    >
      {webhooks.isPending ? <Skeleton className="h-16" /> : null}
      {webhooks.isError ? (
        <PanelError
          title={t('repository.settingsPage.webhooksUnavailable')}
          error={webhooks.error}
        />
      ) : null}
      {webhooks.data?.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('repository.settingsPage.noWebhooks')}</p>
      ) : null}
      {webhooks.data?.items.map((hook) => (
        <div key={hook.id} className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{hook.url}</span>
            <Badge variant="outline">{hook.events.join(', ')}</Badge>
            {hook.lastResponse ? (
              <Badge variant="outline">
                {hook.lastResponse.code} {hook.lastResponse.status}
              </Badge>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => update.mutate({ ...base, hookId: hook.id, active: !hook.active })}
            >
              {hook.active
                ? t('repository.settingsPage.disable')
                : t('repository.settingsPage.enable')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => ping.mutate({ ...base, hookId: hook.id })}
            >
              {t('repository.settingsPage.ping')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeliveriesFor(deliveriesFor === hook.id ? null : hook.id)}
            >
              {t('repository.settingsPage.deliveries')}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('repository.settingsPage.deleteWebhook')}
              onClick={() => remove.mutate({ ...base, hookId: hook.id })}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          {deliveriesFor === hook.id ? (
            <div className="grid gap-1 ps-3">
              {deliveries.isPending ? <Skeleton className="h-10" /> : null}
              {deliveries.data?.items.map((delivery) => (
                <div key={delivery.id} className="flex items-center gap-2 text-xs">
                  <span className="min-w-0 flex-1 truncate">
                    {delivery.event}
                    {delivery.action ? `.${delivery.action}` : ''} · {delivery.statusCode}{' '}
                    {delivery.status} · {relativeTime(delivery.deliveredAt)}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      redeliver.mutate({ ...base, hookId: hook.id, deliveryId: delivery.id })
                    }
                  >
                    {t('repository.settingsPage.redeliver')}
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ))}
      <FormErrorSummary errors={errors} />
      <div className="flex flex-wrap items-end gap-2">
        <SettingsRequiredField
          id="repo-settings-webhook-url"
          label={t('repository.settingsPage.webhooksTitle')}
          value={url}
          onChange={setUrl}
          onEnter={submit}
          placeholder="https://example.com/hook"
          error={errors[0]?.message ?? ''}
          className="h-7 min-w-56 flex-1"
        />
        <Input
          value={events}
          onChange={(event) => setEvents(event.target.value)}
          aria-label={t('repository.settingsPage.webhookEvents')}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
          }}
          placeholder="push, pull_request"
          className="h-7 w-48"
        />
        <Input
          type="password"
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
          aria-label={t('repository.settingsPage.secretPlaceholder')}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
          }}
          placeholder={t('repository.settingsPage.secretPlaceholder')}
          className="h-7 w-44"
        />
        <Button size="sm" disabled={create.isPending} onClick={submit}>
          <Plus className="size-4" /> {t('repository.settingsPage.addWebhook')}
        </Button>
      </div>
    </SettingsSection>
  );
}

export function SettingsTab({ fullName }: { fullName: string }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-3 p-3">
        <GeneralSettings fullName={fullName} />
        <AccessSettings fullName={fullName} />
        <RulesetsSettings fullName={fullName} />
        <ActionsAdminSections fullName={fullName} />
        <WebhooksSettings fullName={fullName} />
        <DeployKeysSettings fullName={fullName} />
        <PagesSettings fullName={fullName} />
        <ModerationSettings fullName={fullName} />
        <DangerZone fullName={fullName} />
      </div>
    </ScrollArea>
  );
}
