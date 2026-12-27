import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  GitBranch,
  GitPullRequest,
  ListTree,
  MessagesSquare,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { parseIssueReference } from '@/lib/github-issue-relations';
import { issueBranchName } from '@/lib/github-remote';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import {
  githubErrorToast,
  StateBadge,
  selectClassName,
  UserChip,
  useInvalidateGitHub,
} from './shared';

/**
 * Issue relationships + development (parity slice 16): parent and
 * sub-issues with progress, issue type, linked pull requests and
 * development branches, transfer to another repository, and convert
 * to discussion (recreate + cross-link + close — GitHub has no
 * convert API, stated in the UI).
 */

interface IssueRelationsProps {
  owner: string;
  repo: string;
  number: number;
  title: string;
  navigate: (route: GitHubRoute) => void;
}

export function IssueRelations({ owner, repo, number, title, navigate }: IssueRelationsProps) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const relations = useQuery(
    trpc.integrations.githubIssueRelations.queryOptions({ owner, repo, number }),
  );
  const discussions = useQuery(trpc.integrations.githubDiscussions.queryOptions({ owner, repo }));
  const [addRef, setAddRef] = useState('');
  const [newSubTitle, setNewSubTitle] = useState('');
  const [branchName, setBranchName] = useState('');
  const [transferTarget, setTransferTarget] = useState('');
  const [categoryId, setCategoryId] = useState('');

  const done = (message: string) => ({
    onSuccess: () => {
      toast.add({ title: message });
      invalidate();
    },
  });
  const addSubIssue = useMutation(
    trpc.integrations.githubAddSubIssue.mutationOptions({
      ...done(t('repository.relations.subIssueAdded')),
      onError: githubErrorToast(t('repository.relations.couldNotAddSubIssue')),
    }),
  );
  const removeSubIssue = useMutation(
    trpc.integrations.githubRemoveSubIssue.mutationOptions({
      ...done(t('repository.relations.subIssueRemoved')),
      onError: githubErrorToast(t('repository.relations.couldNotRemoveSubIssue')),
    }),
  );
  const createSubIssue = useMutation(
    trpc.integrations.githubCreateSubIssue.mutationOptions({
      onSuccess: () => {
        setNewSubTitle('');
        toast.add({ title: t('repository.relations.subIssueCreated') });
        invalidate();
      },
      onError: githubErrorToast(t('repository.relations.couldNotCreateSubIssue')),
    }),
  );
  const setIssueType = useMutation(
    trpc.integrations.githubSetIssueType.mutationOptions({
      ...done(t('repository.relations.issueTypeUpdated')),
      onError: githubErrorToast(t('repository.relations.couldNotSetIssueType')),
    }),
  );
  const createBranch = useMutation(
    trpc.integrations.githubCreateLinkedBranch.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: t('repository.relations.branchCreated', { branch: result.branch }),
          description: t('repository.relations.branchCreatedDescription', {
            baseRef: result.baseRef,
          }),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.relations.couldNotCreateBranch')),
    }),
  );
  const transfer = useMutation(
    trpc.integrations.githubTransferIssue.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: t('repository.relations.transferredTo', {
            target: `${result.repoFullName}#${result.number}`,
          }),
        });
        invalidate();
        navigate({ kind: 'issue', repo: result.repoFullName, number: result.number });
      },
      onError: githubErrorToast(t('repository.relations.couldNotTransfer')),
    }),
  );
  const convert = useMutation(
    trpc.integrations.githubConvertIssueToDiscussion.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: t('repository.relations.discussionCreated', {
            number: result.discussion.number,
          }),
          description: result.warnings.join('; ') || t('repository.relations.crossLinkedClosed'),
        });
        invalidate();
        navigate({
          kind: 'discussion',
          repo: `${owner}/${repo}`,
          number: result.discussion.number,
        });
      },
      onError: githubErrorToast(t('repository.relations.couldNotConvert')),
    }),
  );

  if (relations.isPending) return null;
  if (relations.isError) {
    return (
      <p className="text-xs text-muted-foreground">
        {t('repository.relations.unavailable', { message: relations.error.message })}
      </p>
    );
  }
  const data = relations.data;
  const categories = discussions.data?.categories ?? [];

  const submitAddRef = () => {
    const reference = parseIssueReference(addRef, { owner, repo });
    if (!reference) {
      toast.add({
        title: t('repository.relations.notIssueReference'),
        description: t('repository.relations.notIssueReferenceHint'),
      });
      return;
    }
    addSubIssue.mutate(
      {
        owner,
        repo,
        number,
        subOwner: reference.owner,
        subRepo: reference.repo,
        subNumber: reference.number,
        replaceParent: false,
      },
      { onSuccess: () => setAddRef('') },
    );
  };

  const submitTransfer = () => {
    const [targetOwner, targetRepo] = transferTarget.trim().split('/');
    if (!targetOwner || !targetRepo) {
      toast.add({ title: t('repository.relations.enterTransferTarget') });
      return;
    }
    transfer.mutate({ owner, repo, number, targetOwner, targetRepo });
  };

  return (
    <div className="grid gap-3 rounded-md border border-border px-3 py-2">
      <div className="grid gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <ListTree className="size-3.5" /> {t('repository.relations.title')}
          {data.progress.total > 0 ? (
            <span className="font-normal text-muted-foreground">
              {t('repository.relations.progress', {
                closed: data.progress.closed,
                total: data.progress.total,
                percent: data.progress.percent,
              })}
            </span>
          ) : null}
        </span>
        {data.progress.total > 0 ? (
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className="h-full bg-success transition-[width]"
              style={{ width: `${data.progress.percent}%` }}
            />
          </div>
        ) : null}
        {data.parent ? (
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">{t('repository.relations.parent')}</span>
            <button
              type="button"
              className="font-medium hover:underline"
              onClick={() =>
                navigate({
                  kind: 'issue',
                  repo: data.parent?.repoFullName ?? `${owner}/${repo}`,
                  number: data.parent?.number ?? 0,
                })
              }
            >
              #{data.parent.number} {data.parent.title}
            </button>
            <StateBadge state={data.parent.state} />
          </span>
        ) : null}
        {data.subIssues.map((sub) => (
          <span key={sub.id} className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              className="min-w-0 truncate font-medium hover:underline"
              onClick={() =>
                navigate({
                  kind: 'issue',
                  repo: sub.repoFullName ?? `${owner}/${repo}`,
                  number: sub.number,
                })
              }
            >
              #{sub.number} {sub.title}
            </button>
            <StateBadge state={sub.state} />
            {sub.assignees.map((assignee) =>
              assignee ? <UserChip key={assignee.login} user={assignee} /> : null,
            )}
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto h-6 px-1.5"
              disabled={removeSubIssue.isPending}
              onClick={() => {
                const [subOwner = owner, subRepo = repo] = (sub.repoFullName ?? '').split('/');
                removeSubIssue.mutate({
                  owner,
                  repo,
                  number,
                  subOwner,
                  subRepo,
                  subNumber: sub.number,
                });
              }}
            >
              <Trash2 className="size-3.5" /> {t('repository.relations.remove')}
            </Button>
          </span>
        ))}
        <span className="flex flex-wrap items-center gap-2">
          <Input
            value={addRef}
            onChange={(event) => setAddRef(event.target.value)}
            placeholder={t('repository.relations.addExistingPlaceholder')}
            className="h-7 w-56 text-xs"
            onKeyDown={(event) => event.key === 'Enter' && submitAddRef()}
          />
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={addSubIssue.isPending || !addRef.trim()}
            onClick={submitAddRef}
          >
            <Plus className="size-3.5" /> {t('repository.relations.addSubIssue')}
          </Button>
          <Input
            value={newSubTitle}
            onChange={(event) => setNewSubTitle(event.target.value)}
            placeholder={t('repository.relations.newSubIssueTitle')}
            className="h-7 w-56 text-xs"
            onKeyDown={(event) =>
              event.key === 'Enter' &&
              newSubTitle.trim() &&
              createSubIssue.mutate({ owner, repo, number, title: newSubTitle.trim(), body: '' })
            }
          />
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={createSubIssue.isPending || !newSubTitle.trim()}
            onClick={() =>
              createSubIssue.mutate({ owner, repo, number, title: newSubTitle.trim(), body: '' })
            }
          >
            <Plus className="size-3.5" /> {t('repository.relations.createSubIssue')}
          </Button>
        </span>
        {data.issueTypes.length > 0 || data.issueType ? (
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">{t('repository.relations.type')}</span>
            {data.issueType ? <Badge variant="outline">{data.issueType.name}</Badge> : null}
            <select
              className={selectClassName}
              value={data.issueType?.id ?? ''}
              disabled={setIssueType.isPending}
              onChange={(event) =>
                setIssueType.mutate({
                  owner,
                  repo,
                  number,
                  issueTypeId: event.target.value || null,
                })
              }
            >
              <option value="">{t('repository.relations.noType')}</option>
              {data.issueTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </span>
        ) : null}
      </div>

      <div className="grid gap-2 border-t border-border pt-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <GitPullRequest className="size-3.5" /> {t('repository.relations.development')}
        </span>
        {data.linkedPullRequests.length === 0 && data.linkedBranches.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('repository.relations.noLinked')}</p>
        ) : null}
        {data.linkedPullRequests.map((pr) => (
          <span
            key={`${pr.owner}/${pr.repo}#${pr.number}`}
            className="flex flex-wrap items-center gap-2 text-xs"
          >
            <button
              type="button"
              className="min-w-0 truncate font-medium hover:underline"
              onClick={() =>
                navigate({ kind: 'pull', repo: `${pr.owner}/${pr.repo}`, number: pr.number })
              }
            >
              {pr.owner}/{pr.repo}#{pr.number} {pr.title}
            </button>
            <StateBadge state={pr.merged ? 'merged' : pr.state} />
          </span>
        ))}
        {data.linkedBranches.map((branch) => (
          <span
            key={`${branch.repoFullName}:${branch.name}`}
            className="flex items-center gap-2 text-xs"
          >
            <GitBranch className="size-3.5 text-muted-foreground" />
            <span className="font-mono">{branch.name}</span>
            <span className="text-muted-foreground">{branch.repoFullName}</span>
          </span>
        ))}
        <span className="flex flex-wrap items-center gap-2">
          <Input
            value={branchName}
            onChange={(event) => setBranchName(event.target.value)}
            placeholder={issueBranchName(number, title)}
            className="h-7 w-64 font-mono text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={createBranch.isPending}
            onClick={() =>
              createBranch.mutate({
                owner,
                repo,
                number,
                name: branchName.trim() || issueBranchName(number, title),
              })
            }
          >
            <GitBranch className="size-3.5" /> {t('repository.relations.createLinkedBranch')}
          </Button>
        </span>
      </div>

      <div className="grid gap-2 border-t border-border pt-2">
        <span className="flex flex-wrap items-center gap-2">
          <Input
            value={transferTarget}
            onChange={(event) => setTransferTarget(event.target.value)}
            placeholder={t('repository.relations.transferPlaceholder')}
            className="h-7 w-56 text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={transfer.isPending || !transferTarget.trim()}
            onClick={submitTransfer}
          >
            <ArrowRightLeft className="size-3.5" /> {t('repository.relations.transferIssue')}
          </Button>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <select
            className={selectClassName}
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">{t('repository.relations.discussionCategory')}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.emoji} {category.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={convert.isPending || !categoryId}
            onClick={() => convert.mutate({ owner, repo, number, categoryId })}
          >
            <MessagesSquare className="size-3.5" /> {t('repository.relations.convertToDiscussion')}
          </Button>
          <span className="text-[11px] text-muted-foreground">
            {t('repository.relations.convertNote')}
          </span>
        </span>
      </div>
    </div>
  );
}
