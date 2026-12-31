import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { toast } from '@dockflow/lib/components/ui/toast';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { issueBranchName } from '@dockflow/plugin-forge/functions/issue-branch-name';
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
import { parseIssueReference } from '../../functions/github-issue-relations';

import type { GitHubRoute } from '../../functions/github-route';
import { getForgeHost } from '../forge-host/get-forge-host';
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
  const trpc = getForgeHost().useForgeApi();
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
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});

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

  const addErrors = submitted.add
    ? validateRequiredText(
        [
          {
            fieldId: 'issue-relations-add-ref',
            label: t('repository.relations.existingIssue'),
            value: addRef,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const createErrors = submitted.create
    ? validateRequiredText(
        [
          {
            fieldId: 'issue-relations-new-sub-title',
            label: t('repository.relations.newSubIssueTitle'),
            value: newSubTitle,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const transferErrors = submitted.transfer
    ? validateRequiredText(
        [
          {
            fieldId: 'issue-relations-transfer-target',
            label: t('repository.relations.transferTarget'),
            value: transferTarget,
          },
        ],
        t('formFieldRequired'),
      )
    : [];

  const submitAddRef = () => {
    setSubmitted((prev) => ({ ...prev, add: true }));
    const errors = validateRequiredText(
      [
        {
          fieldId: 'issue-relations-add-ref',
          label: t('repository.relations.existingIssue'),
          value: addRef,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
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

  const submitCreateSubIssue = () => {
    setSubmitted((prev) => ({ ...prev, create: true }));
    const errors = validateRequiredText(
      [
        {
          fieldId: 'issue-relations-new-sub-title',
          label: t('repository.relations.newSubIssueTitle'),
          value: newSubTitle,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    createSubIssue.mutate({ owner, repo, number, title: newSubTitle.trim(), body: '' });
  };

  const submitTransfer = () => {
    setSubmitted((prev) => ({ ...prev, transfer: true }));
    const errors = validateRequiredText(
      [
        {
          fieldId: 'issue-relations-transfer-target',
          label: t('repository.relations.transferTarget'),
          value: transferTarget,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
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
            <Button
              variant="plain"
              size="none"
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
            </Button>
            <StateBadge state={data.parent.state} />
          </span>
        ) : null}
        {data.subIssues.map((sub) => (
          <span key={sub.id} className="flex flex-wrap items-center gap-2 text-xs">
            <Button
              variant="plain"
              size="none"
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
            </Button>
            <StateBadge state={sub.state} />
            {sub.assignees.map((assignee) =>
              assignee ? <UserChip key={assignee.login} user={assignee} /> : null,
            )}
            <Button
              size="sm"
              variant="ghost"
              className="ms-auto h-6 px-1.5"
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
        <div className="grid gap-2">
          <FormErrorSummary errors={[...addErrors, ...createErrors]} />
          <span className="flex flex-wrap items-end gap-2">
            <span className="grid gap-1">
              <Label htmlFor="issue-relations-add-ref" className="text-xs">
                {t('repository.relations.existingIssue')}
                <RequiredMark />
              </Label>
              <Input
                id="issue-relations-add-ref"
                aria-required
                aria-invalid={addErrors[0] ? true : undefined}
                aria-describedby={addErrors[0] ? 'issue-relations-add-ref-error' : undefined}
                value={addRef}
                onChange={(event) => setAddRef(event.target.value)}
                placeholder={t('repository.relations.addExistingPlaceholder')}
                className="h-7 w-56 text-xs"
                onKeyDown={(event) => event.key === 'Enter' && submitAddRef()}
              />
              {addErrors[0] ? (
                <p id="issue-relations-add-ref-error" className="text-xs text-destructive">
                  {addErrors[0].message}
                </p>
              ) : null}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={addSubIssue.isPending}
              onClick={submitAddRef}
            >
              <Plus className="size-3.5" /> {t('repository.relations.addSubIssue')}
            </Button>
            <span className="grid gap-1">
              <Label htmlFor="issue-relations-new-sub-title" className="text-xs">
                {t('repository.relations.newSubIssueTitle')}
                <RequiredMark />
              </Label>
              <Input
                id="issue-relations-new-sub-title"
                aria-required
                aria-invalid={createErrors[0] ? true : undefined}
                aria-describedby={
                  createErrors[0] ? 'issue-relations-new-sub-title-error' : undefined
                }
                value={newSubTitle}
                onChange={(event) => setNewSubTitle(event.target.value)}
                placeholder={t('repository.relations.newSubIssueTitle')}
                className="h-7 w-56 text-xs"
                onKeyDown={(event) => event.key === 'Enter' && submitCreateSubIssue()}
              />
              {createErrors[0] ? (
                <p id="issue-relations-new-sub-title-error" className="text-xs text-destructive">
                  {createErrors[0].message}
                </p>
              ) : null}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={createSubIssue.isPending}
              onClick={submitCreateSubIssue}
            >
              <Plus className="size-3.5" /> {t('repository.relations.createSubIssue')}
            </Button>
          </span>
        </div>
        {data.issueTypes.length > 0 || data.issueType ? (
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">{t('repository.relations.type')}</span>
            {data.issueType ? <Badge variant="outline">{data.issueType.name}</Badge> : null}
            <ChoiceSelect
              aria-label={t('repository.relations.type')}
              className={selectClassName}
              value={data.issueType?.id ?? ''}
              disabled={setIssueType.isPending}
              onValueChange={(event) =>
                setIssueType.mutate({
                  owner,
                  repo,
                  number,
                  issueTypeId: event || null,
                })
              }
            >
              <option value="">{t('repository.relations.noType')}</option>
              {data.issueTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </ChoiceSelect>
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
            <Button
              variant="plain"
              size="none"
              type="button"
              className="min-w-0 truncate font-medium hover:underline"
              onClick={() =>
                navigate({ kind: 'pull', repo: `${pr.owner}/${pr.repo}`, number: pr.number })
              }
            >
              {pr.owner}/{pr.repo}#{pr.number} {pr.title}
            </Button>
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
        <div className="grid gap-2">
          <FormErrorSummary errors={transferErrors} />
          <span className="flex flex-wrap items-end gap-2">
            <span className="grid gap-1">
              <Label htmlFor="issue-relations-transfer-target" className="text-xs">
                {t('repository.relations.transferTarget')}
                <RequiredMark />
              </Label>
              <Input
                id="issue-relations-transfer-target"
                aria-required
                aria-invalid={transferErrors[0] ? true : undefined}
                aria-describedby={
                  transferErrors[0] ? 'issue-relations-transfer-target-error' : undefined
                }
                value={transferTarget}
                onChange={(event) => setTransferTarget(event.target.value)}
                placeholder={t('repository.relations.transferPlaceholder')}
                className="h-7 w-56 text-xs"
                onKeyDown={(event) => event.key === 'Enter' && submitTransfer()}
              />
              {transferErrors[0] ? (
                <p id="issue-relations-transfer-target-error" className="text-xs text-destructive">
                  {transferErrors[0].message}
                </p>
              ) : null}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={transfer.isPending}
              onClick={submitTransfer}
            >
              <ArrowRightLeft className="size-3.5" /> {t('repository.relations.transferIssue')}
            </Button>
          </span>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          <ChoiceSelect
            aria-label={t('repository.relations.transferIssue')}
            className={selectClassName}
            value={categoryId}
            onValueChange={(event) => setCategoryId(event)}
          >
            <option value="">{t('repository.relations.discussionCategory')}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.emoji} {category.name}
              </option>
            ))}
          </ChoiceSelect>
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={convert.isPending || !categoryId}
            onClick={() => convert.mutate({ owner, repo, number, categoryId })}
          >
            <MessagesSquare className="size-3.5" /> {t('repository.relations.convertToDiscussion')}
          </Button>
          <span className="text-caption text-muted-foreground">
            {t('repository.relations.convertNote')}
          </span>
        </span>
      </div>
    </div>
  );
}
