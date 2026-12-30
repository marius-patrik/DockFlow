<<<<<<<< HEAD:plugins/forge/components/github/orgs/team-panel.tsx
========
/** Part 1 of 2 — split from ../orgs.tsx; entry re-exports all parts. */

import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/orgs/part-01.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Lock, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
<<<<<<<< HEAD:plugins/forge/components/github/orgs/team-panel.tsx
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { UserChip } from '../user-chip';
import { REPO_PERMISSIONS, type RepoPermission, type TeamSummary } from './org-types';
import { permissionLabel } from './permission-label';
========
import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
import {
  githubErrorToast,
  selectClassName,
  splitRepo,
  UserChip,
  useInvalidateGitHub,
} from '../shared';

export type OrgTab = 'repos' | 'people' | 'teams' | 'outside' | 'invitations' | 'settings';
export type TeamPrivacy = 'closed' | 'secret';
export type RepoPermission = 'pull' | 'triage' | 'push' | 'maintain' | 'admin';

export const REPO_PERMISSIONS: RepoPermission[] = ['pull', 'triage', 'push', 'maintain', 'admin'];

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  pending,
  onClose,
  onConfirm,
}: {
  title: string | null;
  description: string;
  confirmLabel: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={title !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{description}</p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.cancel')}
          </Button>
          <Button variant="destructive" disabled={pending} onClick={onConfirm}>
            {pending ? t('repository.orgsPage.working') : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function OrgList({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const orgs = useQuery(trpc.integrations.githubOrgs.queryOptions());
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <h2 className="px-3 pt-3 text-base font-semibold">{t('repository.orgsPage.title')}</h2>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {orgs.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : orgs.isError ? (
            <PanelError
              title={t('repository.orgsPage.loadFailed')}
              error={orgs.error}
              onRetry={() => void orgs.refetch()}
            />
          ) : orgs.data.items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {t('repository.orgsPage.none')}
            </p>
          ) : (
            orgs.data.items.map((org) => (
              <Button
                variant="ghost"
                size="default"
                key={org.login}
                type="button"
                className="flex min-w-0 items-center gap-2.5 rounded-md px-2 py-2 text-start hover:bg-accent"
                onClick={() => navigate({ kind: 'org', org: org.login })}
              >
                <Avatar className="size-8 shrink-0 rounded-md">
                  <AvatarImage src={org.avatarUrl} alt="" />
                  <AvatarFallback className="rounded-md text-mini">
                    {org.login.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{org.login}</span>
                  {org.description ? (
                    <span className="block truncate text-xs text-muted-foreground">
                      {org.description}
                    </span>
                  ) : null}
                </span>
                {org.role ? <Badge variant="outline">{org.role}</Badge> : null}
              </Button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

export interface TeamSummary {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  privacy: string | null;
  parentSlug: string | null;
}

export function TeamDialog({
  org,
  team,
  teams,
  onClose,
}: {
  org: string;
  /** null creates a team; a team edits it. */
  team: TeamSummary | null;
  teams: TeamSummary[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [name, setName] = useState(team?.name ?? '');
  const [description, setDescription] = useState(team?.description ?? '');
  const [privacy, setPrivacy] = useState<TeamPrivacy>(
    team?.privacy === 'secret' ? 'secret' : 'closed',
  );
  const [parentTeamId, setParentTeamId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const done = (title: string) => () => {
    toast.add({ title });
    invalidate();
    onClose();
  };
  const create = useMutation(
    trpc.integrations.githubCreateTeam.mutationOptions({
      onSuccess: done(t('repository.orgsPage.teamCreated')),
      onError: githubErrorToast(t('repository.orgsPage.teamCreateFailed')),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateTeam.mutationOptions({
      onSuccess: done(t('repository.orgsPage.teamUpdated')),
      onError: githubErrorToast(t('repository.orgsPage.teamUpdateFailed')),
    }),
  );
  const pending = create.isPending || update.isPending;
  const errors = submitted
    ? validateRequiredText(
        [{ fieldId: 'github-team-name', label: t('repository.orgsPage.teamName'), value: name }],
        t('formFieldRequired'),
      )
    : [];
  const submit = () => {
    setSubmitted(true);
    if (!name.trim()) {
      focusFormField('github-team-name');
      return;
    }
    if (team) {
      update.mutate({
        org,
        teamSlug: team.slug,
        name: name.trim(),
        description: description.trim(),
        privacy,
      });
    } else {
      create.mutate({
        org,
        name: name.trim(),
        description: description.trim() || undefined,
        privacy,
        parentTeamId: parentTeamId ? Number(parentTeamId) : undefined,
      });
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {team
              ? t('repository.orgsPage.editTeam', { name: team.name })
              : t('repository.orgsPage.newTeam')}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <FormErrorSummary errors={errors} />
          <span className="grid gap-1">
            <label htmlFor="github-team-name" className="text-xs text-muted-foreground">
              {t('repository.orgsPage.teamName')}
              <RequiredMark />
            </label>
            <Input
              id="github-team-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('repository.orgsPage.teamName')}
              aria-required="true"
              aria-invalid={errors.length > 0}
              aria-describedby={errors.length ? 'github-team-name-error' : undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submit();
              }}
            />
            {errors.length > 0 && (
              <span id="github-team-name-error" className="text-xs text-destructive">
                {errors[0]?.message}
              </span>
            )}
          </span>
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t('repository.orgsPage.descriptionOptional')}
            aria-label={t('repository.orgsPage.teamDescription')}
            rows={3}
          />
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-muted-foreground">
              {t('repository.orgsPage.privacy')}
              <select
                aria-label={t('repository.orgsPage.teamPrivacy')}
                className={selectClassName}
                value={privacy}
                onChange={(event) => setPrivacy(event.target.value as TeamPrivacy)}
              >
                <option value="closed">{t('repository.orgsPage.privacyClosed')}</option>
                <option value="secret">{t('repository.orgsPage.privacySecret')}</option>
              </select>
            </label>
            {!team && teams.length ? (
              <label className="flex items-center gap-1.5 text-muted-foreground">
                {t('repository.orgsPage.parent')}
                <select
                  aria-label={t('repository.orgsPage.parentTeam')}
                  className={selectClassName}
                  value={parentTeamId}
                  onChange={(event) => setParentTeamId(event.target.value)}
                >
                  <option value="">{t('repository.orgsPage.parentNone')}</option>
                  {teams.map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {parent.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </span>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.cancel')}
          </Button>
          <Button disabled={pending} onClick={submit}>
            {pending
              ? t('repository.saving')
              : team
                ? t('repository.orgsPage.saveTeam')
                : t('repository.orgsPage.createTeam')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Team repo permission may arrive as a name or GitHub's boolean map. */
export function permissionLabel(permissions: unknown): string {
  if (typeof permissions === 'string') return permissions;
  if (permissions && typeof permissions === 'object') {
    const map = permissions as Record<string, unknown>;
    for (const permission of [...REPO_PERMISSIONS].reverse()) {
      if (map[permission]) return permission;
    }
  }
  return 'pull';
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/orgs/part-01.tsx

export function TeamPanel({ org, team }: { org: string; team: TeamSummary }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [newMember, setNewMember] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<'member' | 'maintainer'>('member');
  const [newRepo, setNewRepo] = useState('');
  const [newRepoPermission, setNewRepoPermission] = useState<RepoPermission>('push');
  const [memberSubmitted, setMemberSubmitted] = useState(false);
  const members = useQuery(
    trpc.integrations.githubTeamMembers.queryOptions({ org, teamSlug: team.slug }),
  );
  const repos = useQuery(
    trpc.integrations.githubTeamRepos.queryOptions({ org, teamSlug: team.slug }),
  );
  const done = (title: string) => () => {
    toast.add({ title });
    invalidate();
  };
  const addMember = useMutation(
    trpc.integrations.githubAddTeamMember.mutationOptions({
      onSuccess: () => {
        setNewMember('');
        setMemberSubmitted(false);
        done(t('repository.orgsPage.memberAdded'))();
      },
      onError: githubErrorToast(t('repository.orgsPage.memberAddFailed')),
    }),
  );
  const removeMember = useMutation(
    trpc.integrations.githubRemoveTeamMember.mutationOptions({
      onSuccess: done(t('repository.orgsPage.memberRemoved')),
      onError: githubErrorToast(t('repository.orgsPage.memberRemoveFailed')),
    }),
  );
  const setRepo = useMutation(
    trpc.integrations.githubSetTeamRepo.mutationOptions({
      onSuccess: () => {
        setNewRepo('');
        done(t('repository.orgsPage.repoAccessUpdated'))();
      },
      onError: githubErrorToast(t('repository.orgsPage.repoAccessFailed')),
    }),
  );
  const removeRepo = useMutation(
    trpc.integrations.githubRemoveTeamRepo.mutationOptions({
      onSuccess: done(t('repository.orgsPage.repoRemovedFromTeam')),
      onError: githubErrorToast(t('repository.orgsPage.repoRemoveFailed')),
    }),
  );
  const newRepoParts = splitRepo(newRepo.trim());
  const memberFieldId = `github-team-member-${team.slug}`;
  const memberErrors = memberSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: memberFieldId,
            label: t('repository.orgsPage.usernameToAdd'),
            value: newMember,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const memberError = memberErrors[0];
  const submitMember = () => {
    setMemberSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: memberFieldId,
          label: t('repository.orgsPage.usernameToAdd'),
          value: newMember,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    addMember.mutate({ org, teamSlug: team.slug, username: newMember.trim(), role: newMemberRole });
  };

  return (
    <div className="ms-6 grid gap-3 border-s border-border py-2 ps-3">
      <div className="grid gap-1">
        <h4 className="text-xs font-medium text-muted-foreground">
          {t('repository.orgsPage.members')}
        </h4>
        {members.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : members.isError ? (
          <PanelError
            title={t('repository.orgsPage.teamMembersLoadFailed')}
            error={members.error}
          />
        ) : members.data.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('repository.orgsPage.noMembersYet')}</p>
        ) : (
          members.data.items.map((member) => (
            <span key={member.login} className="flex min-w-0 items-center gap-2 text-sm">
              <UserChip user={member} />
              <select
                aria-label={t('repository.orgsPage.roleOf', { login: member.login })}
                className={cn(selectClassName, 'ms-auto')}
                value={member.role === 'maintainer' || member.role === 'member' ? member.role : ''}
                disabled={addMember.isPending}
                onChange={(event) =>
                  addMember.mutate({
                    org,
                    teamSlug: team.slug,
                    username: member.login,
                    role: event.target.value as 'member' | 'maintainer',
                  })
                }
              >
                <option value="" disabled>
                  {t('repository.orgsPage.setRole')}
                </option>
                <option value="member">{t('repository.orgsPage.roleMember')}</option>
                <option value="maintainer">{t('repository.orgsPage.roleMaintainer')}</option>
              </select>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1.5 text-destructive"
                disabled={removeMember.isPending}
                onClick={() =>
                  removeMember.mutate({ org, teamSlug: team.slug, username: member.login })
                }
              >
                {t('repository.orgsPage.removeMember')}
              </Button>
            </span>
          ))
        )}
        <FormErrorSummary errors={memberErrors} />
        <span className="flex flex-wrap items-end gap-1.5 pt-1">
          <span className="grid gap-1">
            <label htmlFor={memberFieldId} className="text-xs text-muted-foreground">
              {t('repository.orgsPage.usernameToAdd')}
              <RequiredMark />
            </label>
            <Input
              id={memberFieldId}
              value={newMember}
              onChange={(event) => setNewMember(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  submitMember();
                }
              }}
              placeholder={t('repository.orgsPage.username')}
              className="h-7 w-40 text-xs"
              aria-required="true"
              aria-invalid={!!memberError}
              aria-describedby={memberError ? `${memberFieldId}-error` : undefined}
            />
            {memberError ? (
              <span id={`${memberFieldId}-error`} className="text-xs text-destructive">
                {memberError.message}
              </span>
            ) : null}
          </span>
          <select
            aria-label={t('repository.orgsPage.newMemberRole')}
            className={selectClassName}
            value={newMemberRole}
            onChange={(event) => setNewMemberRole(event.target.value as typeof newMemberRole)}
          >
            <option value="member">{t('repository.orgsPage.roleMember')}</option>
            <option value="maintainer">{t('repository.orgsPage.roleMaintainer')}</option>
          </select>
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={addMember.isPending}
            onClick={submitMember}
          >
            <Plus className="size-3.5" /> {t('repository.orgsPage.addMember')}
          </Button>
        </span>
      </div>

      <div className="grid gap-1">
        <h4 className="text-xs font-medium text-muted-foreground">
          {t('repository.orgsPage.repositories')}
        </h4>
        {repos.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : repos.isError ? (
          <PanelError title={t('repository.orgsPage.teamReposLoadFailed')} error={repos.error} />
        ) : repos.data.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('repository.orgsPage.noTeamRepos')}</p>
        ) : (
          repos.data.items.map((repo) => {
            const parts = splitRepo(repo.fullName);
            return (
              <span key={repo.fullName} className="flex min-w-0 items-center gap-2 text-sm">
                <span className="min-w-0 truncate font-medium">{repo.fullName}</span>
                {repo.private ? (
                  <Badge variant="outline">
                    <Lock className="size-3" /> {t('repository.orgsPage.privateBadge')}
                  </Badge>
                ) : null}
                <select
                  aria-label={t('repository.orgsPage.permissionFor', { name: repo.fullName })}
                  className={cn(selectClassName, 'ms-auto')}
                  value={permissionLabel(repo.permissions)}
                  disabled={setRepo.isPending}
                  onChange={(event) =>
                    setRepo.mutate({
                      org,
                      teamSlug: team.slug,
                      owner: parts.owner,
                      repo: parts.repo,
                      permission: event.target.value as RepoPermission,
                    })
                  }
                >
                  {REPO_PERMISSIONS.map((permission) => (
                    <option key={permission} value={permission}>
                      {t(
                        `repository.orgsPage.perm${permission.charAt(0).toUpperCase() + permission.slice(1)}`,
                      )}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5 text-destructive"
                  disabled={removeRepo.isPending}
                  onClick={() =>
                    removeRepo.mutate({
                      org,
                      teamSlug: team.slug,
                      owner: parts.owner,
                      repo: parts.repo,
                    })
                  }
                >
                  {t('repository.orgsPage.removeTeamRepository')}
                </Button>
              </span>
            );
          })
        )}
        <span className="flex flex-wrap items-center gap-1.5 pt-1">
          <Input
            value={newRepo}
            onChange={(event) => setNewRepo(event.target.value)}
            placeholder="owner/repository"
            aria-label={t('repository.orgsPage.repoToAdd')}
            className="h-7 w-52 text-xs"
          />
          <select
            aria-label={t('repository.orgsPage.newRepoPermission')}
            className={selectClassName}
            value={newRepoPermission}
            onChange={(event) => setNewRepoPermission(event.target.value as RepoPermission)}
          >
            {REPO_PERMISSIONS.map((permission) => (
              <option key={permission} value={permission}>
                {t(
                  `repository.orgsPage.perm${permission.charAt(0).toUpperCase() + permission.slice(1)}`,
                )}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={!newRepoParts.owner || !newRepoParts.repo || setRepo.isPending}
            onClick={() =>
              setRepo.mutate({
                org,
                teamSlug: team.slug,
                owner: newRepoParts.owner,
                repo: newRepoParts.repo,
                permission: newRepoPermission,
              })
            }
          >
            <Plus className="size-3.5" /> {t('repository.orgsPage.addRepository')}
          </Button>
        </span>
      </div>
    </div>
  );
}
