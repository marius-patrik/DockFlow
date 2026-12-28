import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronRight,
  Lock,
  MapPin,
  Plus,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormErrorSummary, focusFormField, RequiredMark } from '@/components/FormErrorSummary';
import { PanelError } from '@/components/PanelStates';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { OrgSettings } from './org-settings';
import {
  githubErrorToast,
  relativeTime,
  selectClassName,
  splitRepo,
  ToggleChips,
  UserChip,
  useInvalidateGitHub,
} from './shared';

type OrgTab = 'repos' | 'people' | 'teams' | 'outside' | 'invitations' | 'settings';
type TeamPrivacy = 'closed' | 'secret';
type RepoPermission = 'pull' | 'triage' | 'push' | 'maintain' | 'admin';

const REPO_PERMISSIONS: RepoPermission[] = ['pull', 'triage', 'push', 'maintain', 'admin'];

function ConfirmDialog({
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
  const trpc = useTRPC();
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
              <button
                key={org.login}
                type="button"
                className="flex min-w-0 items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-accent"
                onClick={() => navigate({ kind: 'org', org: org.login })}
              >
                <Avatar className="size-8 shrink-0 rounded-md">
                  <AvatarImage src={org.avatarUrl} alt="" />
                  <AvatarFallback className="rounded-md text-[10px]">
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
              </button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

interface TeamSummary {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  privacy: string | null;
  parentSlug: string | null;
}

function TeamDialog({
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
  const trpc = useTRPC();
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
function permissionLabel(permissions: unknown): string {
  if (typeof permissions === 'string') return permissions;
  if (permissions && typeof permissions === 'object') {
    const map = permissions as Record<string, unknown>;
    for (const permission of [...REPO_PERMISSIONS].reverse()) {
      if (map[permission]) return permission;
    }
  }
  return 'pull';
}

function TeamPanel({ org, team }: { org: string; team: TeamSummary }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [newMember, setNewMember] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<'member' | 'maintainer'>('member');
  const [newRepo, setNewRepo] = useState('');
  const [newRepoPermission, setNewRepoPermission] = useState<RepoPermission>('push');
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

  return (
    <div className="ml-6 grid gap-3 border-l border-border py-2 pl-3">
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
                className={cn(selectClassName, 'ml-auto')}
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
                {t('repository.orgsPage.remove')}
              </Button>
            </span>
          ))
        )}
        <span className="flex flex-wrap items-center gap-1.5 pt-1">
          <Input
            value={newMember}
            onChange={(event) => setNewMember(event.target.value)}
            placeholder={t('repository.orgsPage.username')}
            aria-label={t('repository.orgsPage.usernameToAdd')}
            className="h-7 w-40 text-xs"
          />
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
            disabled={!newMember.trim() || addMember.isPending}
            onClick={() =>
              addMember.mutate({
                org,
                teamSlug: team.slug,
                username: newMember.trim(),
                role: newMemberRole,
              })
            }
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
                  className={cn(selectClassName, 'ml-auto')}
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
                        `repository.orgsPage.perm${permission[0].toUpperCase() + permission.slice(1)}`,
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
                  {t('repository.orgsPage.remove')}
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
                {t(`repository.orgsPage.perm${permission[0].toUpperCase() + permission.slice(1)}`)}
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

export function OrgDetail({
  org,
  navigate,
}: {
  org: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [tab, setTab] = useState<OrgTab>('repos');
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const [teamDialog, setTeamDialog] = useState<{ team: TeamSummary | null } | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    run: () => void;
  } | null>(null);
  const detail = useQuery(trpc.integrations.githubOrg.queryOptions({ org }));

  const done = (title: string) => () => {
    toast.add({ title });
    setConfirm(null);
    invalidate();
  };
  const memberRole = useMutation(
    trpc.integrations.githubOrgMemberRole.mutationOptions({
      onSuccess: done(t('repository.orgsPage.memberRoleUpdated')),
      onError: githubErrorToast(t('repository.orgsPage.memberRoleFailed')),
    }),
  );
  const removeMember = useMutation(
    trpc.integrations.githubRemoveOrgMember.mutationOptions({
      onSuccess: done(t('repository.orgsPage.orgMemberRemoved')),
      onError: githubErrorToast(t('repository.orgsPage.orgMemberRemoveFailed')),
    }),
  );
  const deleteTeam = useMutation(
    trpc.integrations.githubDeleteTeam.mutationOptions({
      onSuccess: done(t('repository.orgsPage.teamDeleted')),
      onError: githubErrorToast(t('repository.orgsPage.teamDeleteFailed')),
    }),
  );

  if (detail.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (detail.isError)
    return (
      <PanelError
        title={t('repository.orgsPage.orgLoadFailed')}
        error={detail.error}
        onRetry={() => void detail.refetch()}
      />
    );
  const data = detail.data;

  const confirmRemoveMember = (username: string) =>
    setConfirm({
      title: t('repository.orgsPage.removeMemberTitle', { username }),
      description: t('repository.orgsPage.removeMemberDesc', { username, org }),
      confirmLabel: t('repository.orgsPage.removeMember'),
      run: () => removeMember.mutate({ org, username }),
    });

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-w-0 items-center gap-2 px-3 pt-3 text-xs">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'orgs' })}
        >
          <ArrowLeft className="size-3.5" /> {t('repository.orgsPage.title')}
        </Button>
      </div>
      <div className="grid gap-1 px-3 pt-1">
        <span className="flex min-w-0 items-center gap-2.5">
          <Avatar className="size-9 shrink-0 rounded-md">
            <AvatarImage src={data.avatarUrl} alt="" />
            <AvatarFallback className="rounded-md">
              <Building2 className="size-4" />
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0">
            <h2 className="truncate text-base font-semibold">{data.name || data.login}</h2>
            <span className="block truncate text-xs text-muted-foreground">@{data.login}</span>
          </span>
        </span>
        {data.description ? (
          <p className="text-sm text-muted-foreground">{data.description}</p>
        ) : null}
        <span className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {data.location ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" /> {data.location}
            </span>
          ) : null}
          {data.blog ? <span className="truncate">{data.blog}</span> : null}
          <span>{t('repository.orgsPage.publicRepos', { count: data.publicRepos })}</span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" />{' '}
            {t('repository.orgsPage.followers', { count: data.followers })}
          </span>
          <span>{t('repository.orgsPage.since', { time: relativeTime(data.createdAt) })}</span>
        </span>
        <ToggleChips
          ariaLabel={t('repository.orgsPage.sectionsAria')}
          options={[
            ['repos', t('repository.orgsPage.tabRepos', { count: data.repos.length })],
            ['people', t('repository.orgsPage.tabPeople', { count: data.members.length })],
            ['teams', t('repository.orgsPage.tabTeams', { count: data.teams.length })],
            [
              'outside',
              t('repository.orgsPage.tabOutside', { count: data.outsideCollaborators.length }),
            ],
            [
              'invitations',
              t('repository.orgsPage.tabInvitations', { count: data.invitations.length }),
            ],
            ['settings', t('repository.orgsPage.tabSettings')],
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {tab === 'repos' ? (
            data.repos.length === 0 ? (
              <p className="px-2 py-2 text-sm text-muted-foreground">
                {t('repository.orgsPage.noRepositories')}
              </p>
            ) : (
              data.repos.map((repo) => (
                <button
                  key={repo.fullName}
                  type="button"
                  className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent"
                  onClick={() => navigate({ kind: 'repo', repo: repo.fullName, tab: 'overview' })}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 truncate text-sm font-medium">{repo.name}</span>
                      {repo.private ? (
                        <Badge variant="outline">
                          <Lock className="size-3" /> {t('repository.orgsPage.privateBadge')}
                        </Badge>
                      ) : null}
                    </span>
                    {repo.description ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {repo.description}
                      </span>
                    ) : null}
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {repo.language ? <span>{repo.language}</span> : null}
                      <span className="inline-flex items-center gap-0.5">
                        <Star className="size-3" /> {repo.stars}
                      </span>
                      <span>
                        {t('repository.orgsPage.updatedAgo', {
                          time: relativeTime(repo.updatedAt),
                        })}
                      </span>
                    </span>
                  </span>
                </button>
              ))
            )
          ) : tab === 'people' ? (
            data.members.length === 0 ? (
              <p className="px-2 py-2 text-sm text-muted-foreground">
                {t('repository.orgsPage.noMembers')}
              </p>
            ) : (
              data.members.map((member) => (
                <span
                  key={member.login}
                  className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm"
                >
                  <UserChip user={member} />
                  <select
                    aria-label={t('repository.orgsPage.roleOf', { login: member.login })}
                    className={cn(selectClassName, 'ml-auto')}
                    value={member.role === 'admin' || member.role === 'member' ? member.role : ''}
                    disabled={memberRole.isPending}
                    onChange={(event) =>
                      memberRole.mutate({
                        org,
                        username: member.login,
                        role: event.target.value as 'admin' | 'member',
                      })
                    }
                  >
                    <option value="" disabled>
                      {t('repository.orgsPage.setRole')}
                    </option>
                    <option value="member">{t('repository.orgsPage.roleMember')}</option>
                    <option value="admin">{t('repository.orgsPage.roleAdmin')}</option>
                  </select>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1.5 text-destructive"
                    onClick={() => confirmRemoveMember(member.login)}
                  >
                    {t('repository.orgsPage.remove')}
                  </Button>
                </span>
              ))
            )
          ) : tab === 'teams' ? (
            <>
              <span className="flex px-2 pb-1">
                <Button
                  size="sm"
                  className="ml-auto h-7"
                  onClick={() => setTeamDialog({ team: null })}
                >
                  <Plus className="size-3.5" /> {t('repository.orgsPage.newTeam')}
                </Button>
              </span>
              {data.teams.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  {t('repository.orgsPage.noTeams')}
                </p>
              ) : (
                data.teams.map((team) => (
                  <div key={team.id} className="min-w-0">
                    <span className="flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                      <button
                        type="button"
                        aria-expanded={expandedTeam === team.slug}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        onClick={() =>
                          setExpandedTeam(expandedTeam === team.slug ? null : team.slug)
                        }
                      >
                        {expandedTeam === team.slug ? (
                          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        )}
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium">{team.name}</span>
                            {team.privacy ? <Badge variant="outline">{team.privacy}</Badge> : null}
                            {team.parentSlug ? (
                              <span className="text-xs text-muted-foreground">
                                {t('repository.orgsPage.underParent', { parent: team.parentSlug })}
                              </span>
                            ) : null}
                          </span>
                          {team.description ? (
                            <span className="block truncate text-xs text-muted-foreground">
                              {team.description}
                            </span>
                          ) : null}
                        </span>
                      </button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 shrink-0 px-1.5"
                        onClick={() => setTeamDialog({ team })}
                      >
                        {t('repository.orgsPage.edit')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 shrink-0 px-1.5 text-destructive"
                        aria-label={t('repository.orgsPage.deleteTeamAria', { name: team.name })}
                        onClick={() =>
                          setConfirm({
                            title: t('repository.orgsPage.deleteTeamTitle', { name: team.name }),
                            description: t('repository.orgsPage.deleteTeamDesc'),
                            confirmLabel: t('repository.orgsPage.deleteTeam'),
                            run: () => deleteTeam.mutate({ org, teamSlug: team.slug }),
                          })
                        }
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </span>
                    {expandedTeam === team.slug ? <TeamPanel org={org} team={team} /> : null}
                  </div>
                ))
              )}
            </>
          ) : tab === 'outside' ? (
            data.outsideCollaborators.length === 0 ? (
              <p className="px-2 py-2 text-sm text-muted-foreground">
                {t('repository.orgsPage.noOutside')}
              </p>
            ) : (
              data.outsideCollaborators
                .filter((user) => user !== null)
                .map((user) => (
                  <span
                    key={user.login}
                    className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm"
                  >
                    <UserChip user={user} />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto h-7 px-1.5 text-destructive"
                      onClick={() => confirmRemoveMember(user.login)}
                    >
                      {t('repository.orgsPage.remove')}
                    </Button>
                  </span>
                ))
            )
          ) : tab === 'settings' ? (
            <OrgSettings org={org} />
          ) : data.invitations.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {t('repository.orgsPage.noInvitations')}
            </p>
          ) : (
            data.invitations.map((invitation) => (
              <span
                key={invitation.id}
                className="flex min-w-0 flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm"
              >
                <span className="min-w-0 truncate font-medium">
                  {invitation.login ?? invitation.email ?? t('repository.orgsPage.invitedUser')}
                </span>
                {invitation.login && invitation.email ? (
                  <span className="truncate text-xs text-muted-foreground">{invitation.email}</span>
                ) : null}
                <Badge variant="outline">{invitation.role}</Badge>
                <span className="ml-auto text-xs text-muted-foreground">
                  {t('repository.orgsPage.invitedAgo', {
                    time: relativeTime(invitation.createdAt),
                  })}
                </span>
              </span>
            ))
          )}
        </div>
      </ScrollArea>

      {teamDialog ? (
        <TeamDialog
          org={org}
          team={teamDialog.team}
          teams={data.teams}
          onClose={() => setTeamDialog(null)}
        />
      ) : null}
      <ConfirmDialog
        title={confirm?.title ?? null}
        description={confirm?.description ?? ''}
        confirmLabel={confirm?.confirmLabel ?? t('repository.orgsPage.confirm')}
        pending={removeMember.isPending || deleteTeam.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.run()}
      />
    </div>
  );
}
