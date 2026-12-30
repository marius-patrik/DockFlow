import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Lock, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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

export function TeamPanel({ org, team }: { org: string; team: TeamSummary }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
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
