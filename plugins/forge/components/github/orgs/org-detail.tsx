/** Part 2 of 2 — split from ../orgs.tsx; entry re-exports all parts. */

import { MapPin } from '@dockflow/lib/components/AnimatedIcon';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronRight,
  Lock,
  Plus,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
<<<<<<<< HEAD:plugins/forge/components/github/orgs/org-detail.tsx
import { MapPin } from '@/components/AnimatedIcon';
import { PanelError } from '@/components/panel-error';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
========
import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/orgs/part-02.tsx
import { OrgSettings } from '../org-settings';
import { relativeTime } from '../relative-time';
import { selectClassName } from '../shared';
import { ToggleChips } from '../toggle-chips';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { UserChip } from '../user-chip';
import { ConfirmDialog } from './confirm-dialog';
import type { OrgTab, TeamSummary } from './org-types';
import { TeamDialog } from './team-dialog';
import { TeamPanel } from './team-panel';

export function OrgDetail({
  org,
  navigate,
}: {
  org: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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
                <Button
                  variant="ghost"
                  size="default"
                  key={repo.fullName}
                  type="button"
                  className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-start hover:bg-accent"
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
                </Button>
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
                    className={cn(selectClassName, 'ms-auto')}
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
                    {t('repository.orgsPage.removeMember')}
                  </Button>
                </span>
              ))
            )
          ) : tab === 'teams' ? (
            <>
              <span className="flex px-2 pb-1">
                <Button
                  size="sm"
                  className="ms-auto h-7"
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
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        aria-expanded={expandedTeam === team.slug}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-start"
                        onClick={() =>
                          setExpandedTeam(expandedTeam === team.slug ? null : team.slug)
                        }
                      >
                        {expandedTeam === team.slug ? (
                          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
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
                      </Button>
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
                      className="ms-auto h-7 px-1.5 text-destructive"
                      onClick={() => confirmRemoveMember(user.login)}
                    >
                      {t('repository.orgsPage.removeMember')}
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
                <span className="ms-auto text-xs text-muted-foreground">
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
