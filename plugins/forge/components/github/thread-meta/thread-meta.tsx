<<<<<<<< HEAD:plugins/forge/components/github/thread-meta/thread-meta.tsx
========
/** Part 1 of 2 — split from ../thread-meta.tsx; entry re-exports all parts. */

import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/thread-meta/part-01.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Lock, LockOpen, Pin, PinOff, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
<<<<<<<< HEAD:plugins/forge/components/github/thread-meta/thread-meta.tsx
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { selectClassName } from '../shared';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { UserChip } from '../user-chip';
import { ReactionsBar } from './reactions-bar';
import type { ThreadMetaProps } from './thread-meta-types';
import { ThreadTimeline } from './thread-timeline';
========
import { getForgeHost } from '../../forge-host/get-forge-host';
import {
  type GitHubUserRef,
  githubErrorToast,
  selectClassName,
  UserChip,
  useInvalidateGitHub,
} from '../shared';
import { ThreadTimeline } from './part-02';

export const REACTIONS: Array<[string, string]> = [
  ['+1', '👍'],
  ['-1', '👎'],
  ['laugh', '😄'],
  ['hooray', '🎉'],
  ['confused', '😕'],
  ['heart', '❤️'],
  ['rocket', '🚀'],
  ['eyes', '👀'],
];

export interface ThreadMetaProps {
  owner: string;
  repo: string;
  number: number;
  kind: 'issue' | 'pull';
  labels: Array<{ name: string; color: string }>;
  assignees: Array<GitHubUserRef | null>;
  milestoneTitle: string | null;
  locked: boolean;
  draft?: boolean;
  merged?: boolean;
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/thread-meta/part-01.tsx

export function ThreadMeta(props: ThreadMetaProps) {
  const { t } = useTranslation();
  const { owner, repo, number } = props;
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const labels = useQuery(trpc.integrations.githubLabels.queryOptions({ owner, repo }));
  const assignable = useQuery(
    trpc.integrations.githubAssignableUsers.queryOptions({ owner, repo }),
  );
  const milestones = useQuery(trpc.integrations.githubMilestones.queryOptions({ owner, repo }));
  const actors = useQuery(trpc.integrations.githubSuggestedActors.queryOptions({ owner, repo }));
  const prProjects = useQuery(
    trpc.integrations.githubPrProjects.queryOptions(
      { owner, repo, number },
      { enabled: props.kind === 'pull' },
    ),
  );
  const [newLabel, setNewLabel] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('888888');
  const [newMilestone, setNewMilestone] = useState('');
  const [labelSubmitted, setLabelSubmitted] = useState(false);
  const [milestoneSubmitted, setMilestoneSubmitted] = useState(false);
  const labelErrors = labelSubmitted
    ? collectFormErrors([
        {
          fieldId: 'github-new-label-name',
          label: t('repository.thread.newLabelName'),
          message: newLabel.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const milestoneErrors = milestoneSubmitted
    ? collectFormErrors([
        {
          fieldId: 'github-new-milestone-title',
          label: t('repository.thread.newMilestoneTitle'),
          message: newMilestone.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];

  const done = { onSuccess: invalidate };
  const setLabels = useMutation(
    trpc.integrations.githubSetThreadLabels.mutationOptions({
      ...done,
      onError: githubErrorToast(t('repository.thread.couldNotUpdateLabels')),
    }),
  );
  const createLabel = useMutation(
    trpc.integrations.githubCreateLabel.mutationOptions({
      onSuccess: () => {
        setNewLabel('');
        setLabelSubmitted(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotCreateLabel')),
    }),
  );
  const deleteLabel = useMutation(
    trpc.integrations.githubDeleteLabel.mutationOptions({
      ...done,
      onError: githubErrorToast(t('repository.thread.couldNotDeleteLabel')),
    }),
  );
  const setAssignees = useMutation(
    trpc.integrations.githubSetAssignees.mutationOptions({
      ...done,
      onError: githubErrorToast(t('repository.thread.couldNotUpdateAssignees')),
    }),
  );
  const assignActors = useMutation(
    trpc.integrations.githubAssignActors.mutationOptions({
      onSuccess: (_data, variables) => {
        if (variables.addActorIds?.length)
          toast.add({
            title:
              props.kind === 'issue'
                ? t('repository.thread.copilotAssignedIssue')
                : t('repository.thread.copilotAssigned'),
          });
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotAssignCopilot')),
    }),
  );
  const setProject = useMutation(
    trpc.integrations.githubPrSetProject.mutationOptions({
      ...done,
      onError: githubErrorToast(t('repository.thread.couldNotUpdateProjects')),
    }),
  );
  const setMilestone = useMutation(
    trpc.integrations.githubSetThreadMilestone.mutationOptions({
      ...done,
      onError: githubErrorToast(t('repository.thread.couldNotUpdateMilestone')),
    }),
  );
  const createMilestone = useMutation(
    trpc.integrations.githubCreateMilestone.mutationOptions({
      onSuccess: (milestone) => {
        setNewMilestone('');
        setMilestoneSubmitted(false);
        setMilestone.mutate({ owner, repo, number, milestoneNumber: milestone.number });
      },
      onError: githubErrorToast(t('repository.thread.couldNotCreateMilestone')),
    }),
  );
  const setLocked = useMutation(
    trpc.integrations.githubSetThreadLocked.mutationOptions({
      ...done,
      onError: githubErrorToast(t('repository.thread.couldNotChangeLock')),
    }),
  );
  const setPinned = useMutation(
    trpc.integrations.githubSetIssuePinned.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title: variables.pinned
            ? t('repository.thread.issuePinned')
            : t('repository.thread.issueUnpinned'),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotChangePin')),
    }),
  );
  const setDraft = useMutation(
    trpc.integrations.githubSetPullDraft.mutationOptions({
      ...done,
      onError: githubErrorToast(t('repository.thread.couldNotChangeDraft')),
    }),
  );
  const setHeadBranch = useMutation(
    trpc.integrations.githubSetPullHeadBranch.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title: data.deleted
            ? t('repository.thread.branchDeleted', { branch: data.branch })
            : t('repository.thread.branchRestored', { branch: data.branch }),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotChangeHeadBranch')),
    }),
  );

  const activeLabels = new Set(props.labels.map((label) => label.name));
  const toggleLabel = (name: string) => {
    const next = activeLabels.has(name)
      ? [...activeLabels].filter((label) => label !== name)
      : [...activeLabels, name];
    setLabels.mutate({ owner, repo, number, labels: next });
  };
  const currentMilestone = milestones.data?.items.find(
    (milestone) => milestone.title === props.milestoneTitle,
  );
  const assignedLogins = new Set(
    props.assignees.flatMap((assignee) => (assignee ? [assignee.login] : [])),
  );

  const submitNewLabel = () => {
    setLabelSubmitted(true);
    if (!newLabel.trim()) {
      focusFormField('github-new-label-name');
      return;
    }
    createLabel.mutate({ owner, repo, name: newLabel.trim(), color: newLabelColor });
  };
  const submitNewMilestone = () => {
    setMilestoneSubmitted(true);
    if (!newMilestone.trim()) {
      focusFormField('github-new-milestone-title');
      return;
    }
    createMilestone.mutate({ owner, repo, title: newMilestone.trim() });
  };

  return (
    <section className="grid gap-3 rounded-md border border-border px-3 py-2">
      <div className="grid gap-1.5">
        <h4 className="text-xs font-medium text-muted-foreground">
          {t('repository.thread.labels')}
        </h4>
        <span className="flex flex-wrap gap-1">
          {(labels.data?.items ?? []).map((label) => (
            <span key={label.name} className="group inline-flex items-center">
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-pressed={activeLabels.has(label.name)}
                disabled={setLabels.isPending}
                onClick={() => toggleLabel(label.name)}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-caption',
                  activeLabels.has(label.name)
                    ? 'font-semibold text-foreground'
                    : 'text-muted-foreground opacity-70 hover:opacity-100',
                )}
                style={{
                  borderColor: `#${label.color}`,
                  backgroundColor: activeLabels.has(label.name) ? `#${label.color}33` : undefined,
                }}
              >
                {label.name}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('repository.thread.deleteLabel', { name: label.name })}
                className="hidden px-0.5 text-muted-foreground group-hover:inline"
                onClick={() => deleteLabel.mutate({ owner, repo, name: label.name })}
              >
                <X className="size-3" />
              </Button>
            </span>
          ))}
          {labels.isPending ? (
            <span className="text-xs text-muted-foreground">
              {t('repository.thread.loadingLabels')}
            </span>
          ) : null}
        </span>
        <FormErrorSummary errors={labelErrors} />
        <span className="flex flex-wrap items-end gap-1.5">
          <span className="grid gap-1">
            <label htmlFor="github-new-label-name" className="text-xs font-medium">
              {t('repository.thread.newLabelName')}
              <RequiredMark />
            </label>
            <Input
              id="github-new-label-name"
              value={newLabel}
              aria-required
              aria-invalid={labelErrors.length > 0 || undefined}
              aria-describedby={labelErrors.length > 0 ? 'github-new-label-name-error' : undefined}
              onChange={(event) => setNewLabel(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitNewLabel();
              }}
              placeholder={t('repository.thread.newLabel')}
              className="h-7 w-36 text-xs"
            />
            {labelErrors[0] ? (
              <span id="github-new-label-name-error" className="text-xs text-destructive">
                {labelErrors[0].message}
              </span>
            ) : null}
          </span>
          <Input
            value={newLabelColor}
            onChange={(event) => setNewLabelColor(event.target.value)}
            aria-label={t('repository.thread.newLabelColour')}
            className="h-7 w-20 font-mono text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={createLabel.isPending}
            onClick={submitNewLabel}
          >
            <Plus className="size-3.5" /> {t('repository.thread.label')}
          </Button>
        </span>
      </div>

      <div className="grid gap-1.5">
        <h4 className="text-xs font-medium text-muted-foreground">
          {t('repository.thread.assignees')}
        </h4>
        <span className="flex flex-wrap items-center gap-1.5 text-xs">
          {props.assignees.map((assignee) =>
            assignee ? (
              <span key={assignee.login} className="inline-flex items-center gap-1">
                <UserChip user={assignee} />
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  aria-label={t('repository.thread.unassign', { login: assignee.login })}
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    setAssignees.mutate({ owner, repo, number, remove: [assignee.login] })
                  }
                >
                  <X className="size-3" />
                </Button>
              </span>
            ) : null,
          )}
          {props.assignees.length === 0 ? (
            <span className="text-muted-foreground">{t('repository.thread.noOneAssigned')}</span>
          ) : null}
          <select
            aria-label={t('repository.thread.assignUser')}
            className={selectClassName}
            value=""
            onChange={(event) => {
              if (event.target.value)
                setAssignees.mutate({ owner, repo, number, add: [event.target.value] });
            }}
          >
            <option value="">{t('repository.thread.assign')}</option>
            {(assignable.data?.items ?? [])
              .filter((user) => user && !assignedLogins.has(user.login))
              .map((user) =>
                user ? (
                  <option key={user.login} value={user.login}>
                    {user.login}
                  </option>
                ) : null,
              )}
          </select>
          {actors.data?.copilotAvailable &&
          !props.assignees.some(
            (assignee) => assignee && assignee.login.toLowerCase().includes('copilot'),
          ) ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={assignActors.isPending}
              onClick={() => {
                const copilot = actors.data?.items.find((actor) => actor.copilot);
                if (copilot)
                  assignActors.mutate({
                    owner,
                    repo,
                    number,
                    kind: props.kind,
                    addActorIds: [copilot.id],
                  });
              }}
            >
              {t('repository.thread.assignCopilot')}
            </Button>
          ) : null}
        </span>
      </div>

      {props.kind === 'pull' ? (
        <div className="grid gap-1.5">
          <h4 className="text-xs font-medium text-muted-foreground">
            {t('repository.thread.projects')}
          </h4>
          <span className="flex flex-wrap items-center gap-1.5 text-xs">
            {(prProjects.data?.linked ?? []).map((project) => (
              <span key={project.id} className="inline-flex items-center gap-1">
                <Badge variant="outline">
                  {project.title} #{project.number}
                </Badge>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  aria-label={t('repository.thread.removeFromProject', { title: project.title })}
                  className="text-muted-foreground hover:text-foreground"
                  disabled={setProject.isPending}
                  onClick={() =>
                    setProject.mutate({
                      owner,
                      repo,
                      number,
                      projectId: project.id,
                      itemId: project.itemId,
                      linked: false,
                    })
                  }
                >
                  <X className="size-3" />
                </Button>
              </span>
            ))}
            {(prProjects.data?.linked.length ?? 0) === 0 ? (
              <span className="text-muted-foreground">{t('repository.thread.noProjects')}</span>
            ) : null}
            <select
              aria-label={t('repository.thread.addToProject')}
              className={selectClassName}
              value=""
              disabled={setProject.isPending}
              onChange={(event) => {
                if (event.target.value)
                  setProject.mutate({
                    owner,
                    repo,
                    number,
                    projectId: event.target.value,
                    linked: true,
                  });
              }}
            >
              <option value="">{t('repository.thread.addToProjectOption')}</option>
              {(prProjects.data?.available ?? [])
                .filter((project) => !project.linked)
                .map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.title} #{project.number}
                  </option>
                ))}
            </select>
          </span>
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <h4 className="text-xs font-medium text-muted-foreground">
          {t('repository.thread.milestone')}
        </h4>
        <FormErrorSummary errors={milestoneErrors} />
        <span className="flex flex-wrap items-end gap-1.5 text-xs">
          <select
            aria-label={t('repository.thread.milestone')}
            className={selectClassName}
            value={currentMilestone ? String(currentMilestone.number) : ''}
            onChange={(event) =>
              setMilestone.mutate({
                owner,
                repo,
                number,
                milestoneNumber: event.target.value ? Number(event.target.value) : null,
              })
            }
          >
            <option value="">{t('repository.thread.noMilestone')}</option>
            {(milestones.data?.items ?? []).map((milestone) => (
              <option key={milestone.number} value={milestone.number}>
                {milestone.title} ({milestone.closedIssues}/
                {milestone.openIssues + milestone.closedIssues})
              </option>
            ))}
          </select>
          {currentMilestone ? (
            <span className="text-muted-foreground">
              {t('repository.thread.milestoneCounts', {
                open: currentMilestone.openIssues,
                closed: currentMilestone.closedIssues,
              })}
              {currentMilestone.dueOn
                ? t('repository.thread.due', {
                    date: new Date(currentMilestone.dueOn).toLocaleDateString(
                      getAccountLocale().locale,
                      { timeZone: getAccountLocale().timeZone },
                    ),
                  })
                : ''}
            </span>
          ) : null}
          <span className="grid gap-1">
            <label htmlFor="github-new-milestone-title" className="text-xs font-medium">
              {t('repository.thread.newMilestoneTitle')}
              <RequiredMark />
            </label>
            <Input
              id="github-new-milestone-title"
              value={newMilestone}
              aria-required
              aria-invalid={milestoneErrors.length > 0 || undefined}
              aria-describedby={
                milestoneErrors.length > 0 ? 'github-new-milestone-title-error' : undefined
              }
              onChange={(event) => setNewMilestone(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitNewMilestone();
              }}
              placeholder={t('repository.thread.newMilestone')}
              className="h-7 w-36 text-xs"
            />
            {milestoneErrors[0] ? (
              <span id="github-new-milestone-title-error" className="text-xs text-destructive">
                {milestoneErrors[0].message}
              </span>
            ) : null}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={createMilestone.isPending}
            onClick={submitNewMilestone}
          >
            <Plus className="size-3.5" /> {t('repository.thread.milestone')}
          </Button>
        </span>
      </div>

      <ReactionsBar owner={owner} repo={repo} number={number} />

      <span className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          disabled={setLocked.isPending}
          onClick={() => setLocked.mutate({ owner, repo, number, locked: !props.locked })}
        >
          {props.locked ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />}
          {props.locked
            ? t('repository.thread.unlockConversation')
            : t('repository.thread.lockConversation')}
        </Button>
        {props.kind === 'issue' ? (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={setPinned.isPending}
              onClick={() => setPinned.mutate({ owner, repo, number, pinned: true })}
            >
              <Pin className="size-3.5" /> {t('repository.thread.pinIssue')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={setPinned.isPending}
              onClick={() => setPinned.mutate({ owner, repo, number, pinned: false })}
            >
              <PinOff className="size-3.5" /> {t('repository.thread.unpin')}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={setDraft.isPending || props.merged}
              onClick={() => setDraft.mutate({ owner, repo, number, draft: !props.draft })}
            >
              {props.draft
                ? t('repository.thread.readyForReview')
                : t('repository.thread.convertToDraft')}
            </Button>
            {props.merged ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={setHeadBranch.isPending}
                  onClick={() => setHeadBranch.mutate({ owner, repo, number, deleteBranch: true })}
                >
                  <Trash2 className="size-3.5" /> {t('repository.thread.deleteHeadBranch')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={setHeadBranch.isPending}
                  onClick={() => setHeadBranch.mutate({ owner, repo, number, deleteBranch: false })}
                >
                  {t('repository.thread.restoreHeadBranch')}
                </Button>
              </>
            ) : null}
          </>
        )}
      </span>

      <ThreadTimeline owner={owner} repo={repo} number={number} />
    </section>
  );
}
<<<<<<<< HEAD:plugins/forge/components/github/thread-meta/thread-meta.tsx
========

export function ReactionsBar({
  owner,
  repo,
  number,
  commentId,
}: {
  owner: string;
  repo: string;
  number: number;
  commentId?: number;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const viewer = useQuery(trpc.integrations.githubViewer.queryOptions());
  const reactions = useQuery(
    trpc.integrations.githubReactions.queryOptions({ owner, repo, number, commentId }),
  );
  const setReaction = useMutation(
    trpc.integrations.githubSetReaction.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.thread.couldNotUpdateReaction')),
    }),
  );
  const items = reactions.data?.items ?? [];
  return (
    <span className="flex flex-wrap items-center gap-1">
      {REACTIONS.map(([content, glyph]) => {
        const matching = items.filter((reaction) => reaction.content === content);
        const mine = matching.find((reaction) => reaction.user?.login === viewer.data?.login);
        return (
          <Button
            variant="outline"
            size="default"
            key={content}
            type="button"
            aria-pressed={Boolean(mine)}
            aria-label={t('repository.thread.react', { content })}
            disabled={setReaction.isPending}
            onClick={() =>
              setReaction.mutate({
                owner,
                repo,
                number,
                commentId,
                content: content as '+1',
                add: !mine,
                reactionId: mine?.id,
              })
            }
            className={cn(
              'rounded-full border px-1.5 py-0.5 text-caption',
              mine
                ? 'border-info/60 bg-info/10 font-semibold'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {glyph}
            {matching.length ? ` ${matching.length}` : ''}
          </Button>
        );
      })}
    </span>
  );
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/thread-meta/part-01.tsx
