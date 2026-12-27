import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';
import { ActionsAdminSections } from './settings-actions';
import { DangerZone, DeployKeysSettings, ModerationSettings, PagesSettings } from './settings-more';
import {
  githubErrorToast,
  relativeTime,
  SettingsSection,
  selectClassName,
  splitRepo,
  ToggleRow,
  UserChip,
  useInvalidateGitHub,
} from './shared';

/** Repository settings / admin tab (parity slice 7, §16). */

const PERMISSIONS = ['pull', 'triage', 'push', 'maintain', 'admin'] as const;

function GeneralSettings({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const settings = useQuery(trpc.integrations.githubRepoSettings.queryOptions(base));
  const update = useMutation(
    trpc.integrations.githubUpdateRepoSettings.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update repository settings'),
    }),
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [homepage, setHomepage] = useState('');
  const [defaultBranch, setDefaultBranch] = useState('');
  useEffect(() => {
    if (!settings.data) return;
    setName(settings.data.name);
    setDescription(settings.data.description ?? '');
    setHomepage(settings.data.homepage ?? '');
    setDefaultBranch(settings.data.defaultBranch);
  }, [settings.data]);

  if (settings.isPending) return <Skeleton className="h-32" />;
  if (settings.isError)
    return <PanelError title="Repository settings unavailable" error={settings.error} />;
  const data = settings.data;
  const toggle = (fields: Record<string, boolean>) => update.mutate({ ...base, ...fields });

  return (
    <SettingsSection
      title="General"
      description={
        data.permissions?.admin
          ? 'You have admin access to this repository.'
          : 'Changes need admin access; GitHub rejects them otherwise.'
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="grid gap-1 text-xs text-muted-foreground">
          Repository name
          <Input value={name} onChange={(event) => setName(event.target.value)} className="h-7" />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          Default branch
          <Input
            value={defaultBranch}
            onChange={(event) => setDefaultBranch(event.target.value)}
            className="h-7"
          />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground sm:col-span-2">
          Description
          <Input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="h-7"
          />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground sm:col-span-2">
          Homepage
          <Input
            value={homepage}
            onChange={(event) => setHomepage(event.target.value)}
            className="h-7"
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button
          size="sm"
          disabled={update.isPending || !name.trim() || !defaultBranch.trim()}
          onClick={() =>
            update.mutate({
              ...base,
              name: name.trim(),
              description: description.trim() || null,
              homepage: homepage.trim() || null,
              defaultBranch: defaultBranch.trim(),
            })
          }
        >
          Save general settings
        </Button>
      </div>
      <ToggleRow
        label="Private repository"
        checked={data.private}
        disabled={update.isPending}
        onChange={(value) => toggle({ private: value })}
      />
      <ToggleRow
        label="Template repository"
        checked={data.isTemplate}
        disabled={update.isPending}
        onChange={(value) => toggle({ isTemplate: value })}
      />
      <h4 className="text-xs font-medium text-muted-foreground">Features</h4>
      <ToggleRow
        label="Issues"
        checked={data.hasIssues}
        onChange={(v) => toggle({ hasIssues: v })}
      />
      <ToggleRow
        label="Projects"
        checked={data.hasProjects}
        onChange={(v) => toggle({ hasProjects: v })}
      />
      <ToggleRow label="Wiki" checked={data.hasWiki} onChange={(v) => toggle({ hasWiki: v })} />
      <ToggleRow
        label="Discussions"
        checked={data.hasDiscussions}
        onChange={(v) => toggle({ hasDiscussions: v })}
      />
      <h4 className="text-xs font-medium text-muted-foreground">Pull requests</h4>
      <ToggleRow
        label="Allow merge commits"
        checked={data.allowMergeCommit}
        onChange={(v) => toggle({ allowMergeCommit: v })}
      />
      <ToggleRow
        label="Allow squash merging"
        checked={data.allowSquashMerge}
        onChange={(v) => toggle({ allowSquashMerge: v })}
      />
      <ToggleRow
        label="Allow rebase merging"
        checked={data.allowRebaseMerge}
        onChange={(v) => toggle({ allowRebaseMerge: v })}
      />
      <ToggleRow
        label="Allow auto-merge"
        checked={data.allowAutoMerge}
        onChange={(v) => toggle({ allowAutoMerge: v })}
      />
      <ToggleRow
        label="Delete head branch after merge"
        checked={data.deleteBranchOnMerge}
        onChange={(v) => toggle({ deleteBranchOnMerge: v })}
      />
      <ToggleRow
        label="Require sign-off on web commits"
        checked={data.webCommitSignoffRequired}
        onChange={(v) => toggle({ webCommitSignoffRequired: v })}
      />
      <ToggleRow
        label="Allow forking"
        checked={data.allowForking}
        onChange={(v) => toggle({ allowForking: v })}
      />
    </SettingsSection>
  );
}

function AccessSettings({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const access = useQuery(trpc.integrations.githubCollaborators.queryOptions(base));
  const [username, setUsername] = useState('');
  const [permission, setPermission] = useState<(typeof PERMISSIONS)[number]>('push');
  const add = useMutation(
    trpc.integrations.githubAddCollaborator.mutationOptions({
      onSuccess: (result) => {
        setUsername('');
        invalidate();
        toast.add({ title: result.invited ? 'Invitation sent' : 'Permission updated' });
      },
      onError: githubErrorToast('Could not add collaborator'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubRemoveCollaborator.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not remove collaborator'),
    }),
  );
  const updateInvitation = useMutation(
    trpc.integrations.githubUpdateInvitation.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update invitation'),
    }),
  );
  const deleteInvitation = useMutation(
    trpc.integrations.githubDeleteInvitation.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete invitation'),
    }),
  );

  return (
    <SettingsSection title="Collaborators and teams" description="Who can access this repository.">
      {access.isPending ? <Skeleton className="h-20" /> : null}
      {access.isError ? <PanelError title="Access unavailable" error={access.error} /> : null}
      {access.data?.collaborators.map((collaborator) => (
        <div key={collaborator.user?.login} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1">
            <UserChip user={collaborator.user} />
          </span>
          {collaborator.permission ? (
            <Badge variant="outline">{collaborator.permission}</Badge>
          ) : null}
          {collaborator.user ? (
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Remove ${collaborator.user.login}`}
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
              invited {relativeTime(invitation.createdAt)}
              {invitation.expired ? ' · expired' : ''}
            </span>
          </span>
          <select
            className={selectClassName}
            value={invitation.permission}
            aria-label="Invitation permission"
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
                {option}
              </option>
            ))}
          </select>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Delete invitation"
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
          <Badge variant="outline">{team.permission}</Badge>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="GitHub username"
          className="h-7 w-48"
        />
        <select
          className={selectClassName}
          value={permission}
          aria-label="Permission"
          onChange={(event) => setPermission(event.target.value as typeof permission)}
        >
          {PERMISSIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          disabled={!username.trim() || add.isPending}
          onClick={() => add.mutate({ ...base, username: username.trim(), permission })}
        >
          <Plus className="size-4" /> Add collaborator
        </Button>
      </div>
    </SettingsSection>
  );
}

const RULESET_RULES = [
  ['deletion', 'Restrict deletions'],
  ['non_fast_forward', 'Block force pushes'],
  ['required_linear_history', 'Require linear history'],
  ['required_signatures', 'Require signed commits'],
  ['pull_request', 'Require a pull request'],
  ['creation', 'Restrict creations'],
  ['update', 'Restrict updates'],
] as const;

function RulesetsSettings({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const rulesets = useQuery(trpc.integrations.githubRulesets.queryOptions(base));
  const [name, setName] = useState('');
  const [include, setInclude] = useState('~DEFAULT_BRANCH');
  const [selected, setSelected] = useState<string[]>(['deletion', 'non_fast_forward']);
  const create = useMutation(
    trpc.integrations.githubCreateRuleset.mutationOptions({
      onSuccess: () => {
        setName('');
        invalidate();
        toast.add({ title: 'Ruleset created' });
      },
      onError: githubErrorToast('Could not create ruleset'),
    }),
  );
  const setEnforcement = useMutation(
    trpc.integrations.githubUpdateRulesetEnforcement.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update ruleset'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteRuleset.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete ruleset'),
    }),
  );

  return (
    <SettingsSection title="Rulesets" description="Branch and tag protection rules as data.">
      {rulesets.isPending ? <Skeleton className="h-16" /> : null}
      {rulesets.isError ? <PanelError title="Rulesets unavailable" error={rulesets.error} /> : null}
      {rulesets.data?.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No rulesets yet.</p>
      ) : null}
      {rulesets.data?.items.map((ruleset) => (
        <div key={ruleset.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{ruleset.name}</span>
          <Badge variant="outline">{ruleset.target}</Badge>
          <select
            className={selectClassName}
            value={ruleset.enforcement}
            aria-label={`Enforcement for ${ruleset.name}`}
            onChange={(event) =>
              setEnforcement.mutate({
                ...base,
                rulesetId: ruleset.id,
                enforcement: event.target.value as 'disabled' | 'active' | 'evaluate',
              })
            }
          >
            <option value="active">Active</option>
            <option value="evaluate">Evaluate</option>
            <option value="disabled">Disabled</option>
          </select>
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Delete ruleset ${ruleset.name}`}
            onClick={() => remove.mutate({ ...base, rulesetId: ruleset.id })}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ruleset name"
          className="h-7 w-44"
        />
        <Input
          value={include}
          onChange={(event) => setInclude(event.target.value)}
          placeholder="~DEFAULT_BRANCH or refs/heads/main"
          className="h-7 min-w-48 flex-1"
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {RULESET_RULES.map(([rule, label]) => (
          <button
            key={rule}
            type="button"
            aria-pressed={selected.includes(rule)}
            onClick={() =>
              setSelected((current) =>
                current.includes(rule)
                  ? current.filter((item) => item !== rule)
                  : [...current, rule],
              )
            }
            className={
              selected.includes(rule)
                ? 'rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground'
                : 'rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent'
            }
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex justify-end">
        <Button
          size="sm"
          disabled={!name.trim() || selected.length === 0 || create.isPending}
          onClick={() =>
            create.mutate({
              ...base,
              name: name.trim(),
              include: include
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean),
              rules: selected as Array<(typeof RULESET_RULES)[number][0]>,
            })
          }
        >
          <Plus className="size-4" /> Create ruleset
        </Button>
      </div>
    </SettingsSection>
  );
}

function WebhooksSettings({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const webhooks = useQuery(trpc.integrations.githubWebhooks.queryOptions(base));
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState('push');
  const [secret, setSecret] = useState('');
  const [deliveriesFor, setDeliveriesFor] = useState<number | null>(null);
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
        toast.add({ title: 'Webhook created' });
      },
      onError: githubErrorToast('Could not create webhook'),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateWebhook.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update webhook'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteWebhook.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete webhook'),
    }),
  );
  const ping = useMutation(
    trpc.integrations.githubPingWebhook.mutationOptions({
      onSuccess: () => toast.add({ title: 'Ping sent' }),
      onError: githubErrorToast('Could not ping webhook'),
    }),
  );
  const redeliver = useMutation(
    trpc.integrations.githubRedeliverWebhook.mutationOptions({
      onSuccess: () => toast.add({ title: 'Redelivery queued' }),
      onError: githubErrorToast('Could not redeliver'),
    }),
  );

  return (
    <SettingsSection title="Webhooks" description="Payloads are sent to your endpoint on events.">
      {webhooks.isPending ? <Skeleton className="h-16" /> : null}
      {webhooks.isError ? <PanelError title="Webhooks unavailable" error={webhooks.error} /> : null}
      {webhooks.data?.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No webhooks yet.</p>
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
              {hook.active ? 'Disable' : 'Enable'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => ping.mutate({ ...base, hookId: hook.id })}
            >
              Ping
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeliveriesFor(deliveriesFor === hook.id ? null : hook.id)}
            >
              Deliveries
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Delete webhook"
              onClick={() => remove.mutate({ ...base, hookId: hook.id })}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          {deliveriesFor === hook.id ? (
            <div className="grid gap-1 pl-3">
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
                    Redeliver
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://example.com/hook"
          className="h-7 min-w-56 flex-1"
        />
        <Input
          value={events}
          onChange={(event) => setEvents(event.target.value)}
          placeholder="push, pull_request"
          className="h-7 w-48"
        />
        <Input
          type="password"
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
          placeholder="Secret (optional)"
          className="h-7 w-44"
        />
        <Button
          size="sm"
          disabled={!url.trim() || create.isPending}
          onClick={() =>
            create.mutate({
              ...base,
              url: url.trim(),
              events: events
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean),
              secret: secret || undefined,
            })
          }
        >
          <Plus className="size-4" /> Add webhook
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
