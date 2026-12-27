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
  return (
    <Dialog open={title !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{description}</p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={pending} onClick={onConfirm}>
            {pending ? 'Working…' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function OrgList({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const trpc = useTRPC();
  const orgs = useQuery(trpc.integrations.githubOrgs.queryOptions());
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <h2 className="px-3 pt-3 text-base font-semibold">Organizations</h2>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {orgs.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : orgs.isError ? (
            <PanelError
              title="Could not load organizations"
              error={orgs.error}
              onRetry={() => void orgs.refetch()}
            />
          ) : orgs.data.items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              You do not belong to any GitHub organizations.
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
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [name, setName] = useState(team?.name ?? '');
  const [description, setDescription] = useState(team?.description ?? '');
  const [privacy, setPrivacy] = useState<TeamPrivacy>(
    team?.privacy === 'secret' ? 'secret' : 'closed',
  );
  const [parentTeamId, setParentTeamId] = useState('');
  const done = (title: string) => () => {
    toast.add({ title });
    invalidate();
    onClose();
  };
  const create = useMutation(
    trpc.integrations.githubCreateTeam.mutationOptions({
      onSuccess: done('Team created'),
      onError: githubErrorToast('Could not create team'),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateTeam.mutationOptions({
      onSuccess: done('Team updated'),
      onError: githubErrorToast('Could not update team'),
    }),
  );
  const pending = create.isPending || update.isPending;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{team ? `Edit team ${team.name}` : 'New team'}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Team name"
            aria-label="Team name"
          />
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Description (optional)"
            aria-label="Team description"
            rows={3}
          />
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-muted-foreground">
              Privacy
              <select
                aria-label="Team privacy"
                className={selectClassName}
                value={privacy}
                onChange={(event) => setPrivacy(event.target.value as TeamPrivacy)}
              >
                <option value="closed">Closed (visible to org)</option>
                <option value="secret">Secret (members only)</option>
              </select>
            </label>
            {!team && teams.length ? (
              <label className="flex items-center gap-1.5 text-muted-foreground">
                Parent
                <select
                  aria-label="Parent team"
                  className={selectClassName}
                  value={parentTeamId}
                  onChange={(event) => setParentTeamId(event.target.value)}
                >
                  <option value="">None</option>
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
            Cancel
          </Button>
          <Button
            disabled={!name.trim() || pending}
            onClick={() =>
              team
                ? update.mutate({
                    org,
                    teamSlug: team.slug,
                    name: name.trim(),
                    description: description.trim(),
                    privacy,
                  })
                : create.mutate({
                    org,
                    name: name.trim(),
                    description: description.trim() || undefined,
                    privacy,
                    parentTeamId: parentTeamId ? Number(parentTeamId) : undefined,
                  })
            }
          >
            {pending ? 'Saving…' : team ? 'Save team' : 'Create team'}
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
        done('Team member added')();
      },
      onError: githubErrorToast('Could not add team member'),
    }),
  );
  const removeMember = useMutation(
    trpc.integrations.githubRemoveTeamMember.mutationOptions({
      onSuccess: done('Team member removed'),
      onError: githubErrorToast('Could not remove team member'),
    }),
  );
  const setRepo = useMutation(
    trpc.integrations.githubSetTeamRepo.mutationOptions({
      onSuccess: () => {
        setNewRepo('');
        done('Team repository access updated')();
      },
      onError: githubErrorToast('Could not update repository access'),
    }),
  );
  const removeRepo = useMutation(
    trpc.integrations.githubRemoveTeamRepo.mutationOptions({
      onSuccess: done('Repository removed from team'),
      onError: githubErrorToast('Could not remove repository'),
    }),
  );
  const newRepoParts = splitRepo(newRepo.trim());

  return (
    <div className="ml-6 grid gap-3 border-l border-border py-2 pl-3">
      <div className="grid gap-1">
        <h4 className="text-xs font-medium text-muted-foreground">Members</h4>
        {members.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : members.isError ? (
          <PanelError title="Could not load team members" error={members.error} />
        ) : members.data.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">No members yet.</p>
        ) : (
          members.data.items.map((member) => (
            <span key={member.login} className="flex min-w-0 items-center gap-2 text-sm">
              <UserChip user={member} />
              <select
                aria-label={`Role of ${member.login}`}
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
                  set role…
                </option>
                <option value="member">member</option>
                <option value="maintainer">maintainer</option>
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
                Remove
              </Button>
            </span>
          ))
        )}
        <span className="flex flex-wrap items-center gap-1.5 pt-1">
          <Input
            value={newMember}
            onChange={(event) => setNewMember(event.target.value)}
            placeholder="Username"
            aria-label="Username to add"
            className="h-7 w-40 text-xs"
          />
          <select
            aria-label="New member role"
            className={selectClassName}
            value={newMemberRole}
            onChange={(event) => setNewMemberRole(event.target.value as typeof newMemberRole)}
          >
            <option value="member">member</option>
            <option value="maintainer">maintainer</option>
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
            <Plus className="size-3.5" /> Add member
          </Button>
        </span>
      </div>

      <div className="grid gap-1">
        <h4 className="text-xs font-medium text-muted-foreground">Repositories</h4>
        {repos.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : repos.isError ? (
          <PanelError title="Could not load team repositories" error={repos.error} />
        ) : repos.data.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">No repositories assigned to this team.</p>
        ) : (
          repos.data.items.map((repo) => {
            const parts = splitRepo(repo.fullName);
            return (
              <span key={repo.fullName} className="flex min-w-0 items-center gap-2 text-sm">
                <span className="min-w-0 truncate font-medium">{repo.fullName}</span>
                {repo.private ? (
                  <Badge variant="outline">
                    <Lock className="size-3" /> private
                  </Badge>
                ) : null}
                <select
                  aria-label={`Permission for ${repo.fullName}`}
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
                      {permission}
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
                  Remove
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
            aria-label="Repository to add"
            className="h-7 w-52 text-xs"
          />
          <select
            aria-label="New repository permission"
            className={selectClassName}
            value={newRepoPermission}
            onChange={(event) => setNewRepoPermission(event.target.value as RepoPermission)}
          >
            {REPO_PERMISSIONS.map((permission) => (
              <option key={permission} value={permission}>
                {permission}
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
            <Plus className="size-3.5" /> Add repository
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
      onSuccess: done('Member role updated'),
      onError: githubErrorToast('Could not change member role'),
    }),
  );
  const removeMember = useMutation(
    trpc.integrations.githubRemoveOrgMember.mutationOptions({
      onSuccess: done('Member removed'),
      onError: githubErrorToast('Could not remove member'),
    }),
  );
  const deleteTeam = useMutation(
    trpc.integrations.githubDeleteTeam.mutationOptions({
      onSuccess: done('Team deleted'),
      onError: githubErrorToast('Could not delete team'),
    }),
  );

  if (detail.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (detail.isError)
    return (
      <PanelError
        title="Could not load organization"
        error={detail.error}
        onRetry={() => void detail.refetch()}
      />
    );
  const data = detail.data;

  const confirmRemoveMember = (username: string) =>
    setConfirm({
      title: `Remove ${username}?`,
      description: `${username} loses access to ${org} repositories and teams. Their forks and contributions stay.`,
      confirmLabel: 'Remove member',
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
          <ArrowLeft className="size-3.5" /> Organizations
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
          <span>{data.publicRepos} public repositories</span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" /> {data.followers} followers
          </span>
          <span>since {relativeTime(data.createdAt)}</span>
        </span>
        <ToggleChips
          ariaLabel="Organization sections"
          options={[
            ['repos', `Repositories (${data.repos.length})`],
            ['people', `People (${data.members.length})`],
            ['teams', `Teams (${data.teams.length})`],
            ['outside', `Outside (${data.outsideCollaborators.length})`],
            ['invitations', `Invitations (${data.invitations.length})`],
            ['settings', 'Settings'],
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {tab === 'repos' ? (
            data.repos.length === 0 ? (
              <p className="px-2 py-2 text-sm text-muted-foreground">No repositories.</p>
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
                          <Lock className="size-3" /> private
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
                      <span>updated {relativeTime(repo.updatedAt)}</span>
                    </span>
                  </span>
                </button>
              ))
            )
          ) : tab === 'people' ? (
            data.members.length === 0 ? (
              <p className="px-2 py-2 text-sm text-muted-foreground">No members.</p>
            ) : (
              data.members.map((member) => (
                <span
                  key={member.login}
                  className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm"
                >
                  <UserChip user={member} />
                  <select
                    aria-label={`Role of ${member.login}`}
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
                      set role…
                    </option>
                    <option value="member">member</option>
                    <option value="admin">admin</option>
                  </select>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1.5 text-destructive"
                    onClick={() => confirmRemoveMember(member.login)}
                  >
                    Remove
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
                  <Plus className="size-3.5" /> New team
                </Button>
              </span>
              {data.teams.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  No teams yet. Create one to group people and repository access.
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
                                under {team.parentSlug}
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
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 shrink-0 px-1.5 text-destructive"
                        aria-label={`Delete team ${team.name}`}
                        onClick={() =>
                          setConfirm({
                            title: `Delete team ${team.name}?`,
                            description:
                              'Members lose the repository access this team granted. Child teams are kept and detached.',
                            confirmLabel: 'Delete team',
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
              <p className="px-2 py-2 text-sm text-muted-foreground">No outside collaborators.</p>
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
                      Remove
                    </Button>
                  </span>
                ))
            )
          ) : tab === 'settings' ? (
            <OrgSettings org={org} />
          ) : data.invitations.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">No pending invitations.</p>
          ) : (
            data.invitations.map((invitation) => (
              <span
                key={invitation.id}
                className="flex min-w-0 flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm"
              >
                <span className="min-w-0 truncate font-medium">
                  {invitation.login ?? invitation.email ?? 'Invited user'}
                </span>
                {invitation.login && invitation.email ? (
                  <span className="truncate text-xs text-muted-foreground">{invitation.email}</span>
                ) : null}
                <Badge variant="outline">{invitation.role}</Badge>
                <span className="ml-auto text-xs text-muted-foreground">
                  invited {relativeTime(invitation.createdAt)}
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
        confirmLabel={confirm?.confirmLabel ?? 'Confirm'}
        pending={removeMember.isPending || deleteTeam.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.run()}
      />
    </div>
  );
}
