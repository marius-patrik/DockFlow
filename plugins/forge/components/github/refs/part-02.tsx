import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { cherryPickGuidance } from '@dockflow/plugin-forge/functions/cherry-pick-guidance';
import { commitSubject } from '@dockflow/plugin-forge/functions/commit-subject';
import { revertGuidance } from '@dockflow/plugin-forge/functions/revert-guidance';
/** Part 2 of 2 — split from ../refs.tsx; entry re-exports all parts. */

import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';

import { useMutation, useQuery } from '@tanstack/react-query';
import { BadgeCheck, Plus, Tag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CommitOpTarget } from '../../../functions/github-commit-ops';
import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
import { prFileStatusLabel } from '../pr-files';
import { MarkdownBody, relativeTime, selectClassName, splitRepo, UserChip } from '../shared';
import { requestFailed, useInvalidate } from './part-01';
export function CommitDialog({
  fullName,
  sha,
  defaultBranch,
  navigate,
  onClose,
}: {
  fullName: string;
  sha: string;
  defaultBranch: string;
  navigate: (route: GitHubRoute) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const commit = useQuery(trpc.integrations.githubCommit.queryOptions({ ...base, sha }));
  const comments = useQuery(trpc.integrations.githubCommitComments.queryOptions({ ...base, sha }));
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const comment = useMutation(
    trpc.integrations.githubCreateCommitComment.mutationOptions({
      onSuccess: () => {
        setBody('');
        setSubmitted(false);
        invalidate();
      },
      onError,
    }),
  );
  const react = useMutation(
    trpc.integrations.githubReactCommitComment.mutationOptions({
      onSuccess: invalidate,
      onError,
    }),
  );
  const data = commit.data;
  const formErrors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-commit-comment',
            label: t('repository.refs.commentAria'),
            value: body,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const bodyError = formErrors[0];
  const submitComment = () => {
    setSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'github-commit-comment', label: t('repository.refs.commentAria'), value: body }],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    comment.mutate({ ...base, sha, body });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">{sha.slice(0, 12)}</DialogTitle>
        </DialogHeader>
        {commit.isPending ? (
          <Skeleton className="h-32" />
        ) : commit.isError ? (
          <PanelError title={t('repository.refs.couldNotLoadCommit')} error={commit.error} />
        ) : data ? (
          <div className="grid gap-3 text-sm">
            <MarkdownBody text={data.message} />
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <UserChip user={data.author} />
              <span>{relativeTime(data.date)}</span>
              {data.verified ? (
                <Badge variant="outline">
                  <BadgeCheck className="size-3" /> {t('repository.refs.verified')}
                  {data.verificationReason ? ` (${data.verificationReason})` : ''}
                </Badge>
              ) : (
                <Badge variant="secondary">{t('repository.refs.unverified')}</Badge>
              )}
              <span>
                {t('repository.refs.parents', {
                  value:
                    data.parents.map((parent) => parent.slice(0, 7)).join(', ') ||
                    t('repository.refs.none'),
                })}
              </span>
              {data.stats ? (
                <span>
                  +{data.stats.additions} −{data.stats.deletions}
                </span>
              ) : null}
            </p>
            <CommitOpsSection
              fullName={fullName}
              sha={data.sha}
              subject={commitSubject(data.message)}
              parentCount={data.parents.length}
              defaultBranch={defaultBranch}
              navigate={navigate}
              onClose={onClose}
            />
            {data.checks.length ? (
              <div className="grid gap-1">
                <h3 className="font-medium">{t('repository.refs.checks')}</h3>
                {data.checks.map((check) => (
                  <p key={check.id} className="text-xs text-muted-foreground">
                    {check.name}: {check.conclusion ?? check.status}
                  </p>
                ))}
              </div>
            ) : null}
            <div className="grid gap-2">
              <h3 className="font-medium">
                {t('repository.refs.changedFiles', { count: data.files.length })}
              </h3>
              {data.files.map((file) => (
                <details key={file.filename} className="rounded-md border p-2">
                  <summary className="cursor-pointer truncate text-xs">
                    {prFileStatusLabel(t, file.status)} {file.filename} (+{file.additions} −
                    {file.deletions})
                  </summary>
                  {file.patch ? (
                    <pre className="mt-2 overflow-x-auto text-caption">{file.patch}</pre>
                  ) : null}
                </details>
              ))}
            </div>
            <div className="grid gap-2">
              <h3 className="font-medium">{t('repository.refs.comments')}</h3>
              {(comments.data ?? []).map((entry) => (
                <div key={entry.id} className="rounded-md border p-2">
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <UserChip user={entry.user} /> {relativeTime(entry.createdAt)}
                    {entry.path ? (
                      <span>
                        {entry.path}
                        {entry.line ? `:${entry.line}` : ''}
                      </span>
                    ) : null}
                  </p>
                  <MarkdownBody text={entry.body} />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => react.mutate({ ...base, commentId: entry.id, reaction: '+1' })}
                  >
                    👍 {entry.reactions?.plusOne ?? 0}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      react.mutate({ ...base, commentId: entry.id, reaction: 'heart' })
                    }
                  >
                    ❤️ {entry.reactions?.heart ?? 0}
                  </Button>
                </div>
              ))}
              <FormErrorSummary errors={formErrors} />
              <span className="grid gap-1">
                <label htmlFor="github-commit-comment" className="text-xs text-muted-foreground">
                  {t('repository.refs.commentAria')}
                  <RequiredMark />
                </label>
                <Textarea
                  id="github-commit-comment"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                      event.preventDefault();
                      submitComment();
                    }
                  }}
                  placeholder={t('repository.refs.commentPlaceholder')}
                  aria-required="true"
                  aria-invalid={!!bodyError}
                  aria-describedby={bodyError ? 'github-commit-comment-error' : undefined}
                />
                {bodyError ? (
                  <span id="github-commit-comment-error" className="text-xs text-destructive">
                    {bodyError.message}
                  </span>
                ) : null}
              </span>
              <Button
                size="sm"
                className="w-fit"
                disabled={comment.isPending}
                onClick={submitComment}
              >
                {t('repository.refs.comment')}
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Revert / cherry-pick (slice 24): the server clones, runs real
 * git, pushes a branch and opens a PR; conflicts report plainly
 * with the manual guidance below as the fallback path.
 */
export function CommitOpsSection({
  fullName,
  sha,
  subject,
  parentCount,
  defaultBranch,
  navigate,
  onClose,
}: {
  fullName: string;
  sha: string;
  subject: string;
  parentCount: number;
  defaultBranch: string;
  navigate: (route: GitHubRoute) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const branches = useQuery(trpc.integrations.githubBranches.queryOptions(base));
  const [targetBranch, setTargetBranch] = useState(defaultBranch);
  const [result, setResult] = useState<{ pullNumber: number; branch: string } | null>(null);
  const onDone = (data: { pullNumber: number; branch: string }) => {
    setResult(data);
    invalidate();
    toast.add({ title: t('repository.refs.prCreated', { number: data.pullNumber }) });
  };
  const revert = useMutation(
    trpc.integrations.githubRevertCommit.mutationOptions({ onSuccess: onDone, onError }),
  );
  const cherryPick = useMutation(
    trpc.integrations.githubCherryPickCommit.mutationOptions({ onSuccess: onDone, onError }),
  );
  const busy = revert.isPending || cherryPick.isPending;
  const target: CommitOpTarget = {
    owner: base.owner,
    repo: base.repo,
    sha,
    subject,
    baseBranch: targetBranch,
    parentCount,
  };
  return (
    <div className="grid gap-2 rounded-md border p-2">
      <h3 className="font-medium">{t('repository.refs.revertCherryPick')}</h3>
      <p className="text-xs text-muted-foreground">
        {t(
          parentCount > 1
            ? 'repository.refs.revertDescriptionMerge'
            : 'repository.refs.revertDescription',
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <ChoiceSelect
          aria-label={t('repository.refs.targetBranch')}
          className={selectClassName}
          value={targetBranch}
          onValueChange={(event) => setTargetBranch(event)}
        >
          {(branches.data ?? []).map((branch) => (
            <option key={branch.name} value={branch.name}>
              {branch.name}
            </option>
          ))}
          {branches.data?.some((branch) => branch.name === targetBranch) ? null : (
            <option value={targetBranch}>{targetBranch}</option>
          )}
        </ChoiceSelect>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => revert.mutate({ ...base, sha, baseBranch: targetBranch })}
        >
          {revert.isPending ? t('repository.refs.reverting') : t('repository.refs.revertCreatesPr')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => cherryPick.mutate({ ...base, sha, targetBranch })}
        >
          {cherryPick.isPending
            ? t('repository.refs.cherryPicking')
            : t('repository.refs.cherryPickCreatesPr')}
        </Button>
      </div>
      {result ? (
        <p className="flex items-center gap-2 text-xs">
          <span>
            {t('repository.refs.branchToPr', {
              branch: result.branch,
              number: result.pullNumber,
            })}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onClose();
              navigate({ kind: 'pull', repo: fullName, number: result.pullNumber });
            }}
          >
            {t('repository.refs.openPullRequest')}
          </Button>
        </p>
      ) : null}
      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground">
          {t('repository.refs.localGuidance')}
        </summary>
        <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-caption">
          {cherryPickGuidance(target).join('\n')}
        </pre>
        <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-caption">
          {revertGuidance(target).join('\n')}
        </pre>
      </details>
    </div>
  );
}

export function TagsTab({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const tags = useQuery(trpc.integrations.githubTags.queryOptions(base));
  const branches = useQuery(trpc.integrations.githubBranches.queryOptions(base));
  const [name, setName] = useState('');
  const [sha, setSha] = useState('');
  const [message, setMessage] = useState('');
  const create = useMutation(
    trpc.integrations.githubCreateTag.mutationOptions({
      onSuccess: () => {
        setName('');
        setMessage('');
        invalidate();
        toast.add({ title: t('repository.refs.tagCreated') });
      },
      onError,
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteTag.mutationOptions({ onSuccess: invalidate, onError }),
  );
  if (tags.isPending) return <Skeleton className="m-3 h-24" />;
  if (tags.isError)
    return <PanelError title={t('repository.refs.couldNotLoadTags')} error={tags.error} />;
  return (
    <ScrollArea className="h-full min-w-0">
      <div className="grid gap-3 p-3">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const target = sha || branches.data?.[0]?.sha;
            if (name.trim() && target)
              create.mutate({
                ...base,
                tag: name.trim(),
                sha: target,
                message: message.trim() || undefined,
              });
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('repository.refs.tagName')}
            className="h-8 w-44"
            aria-label={t('repository.refs.tagNameAria')}
          />
          <ChoiceSelect
            aria-label={t('repository.refs.tagTargetBranch')}
            className={selectClassName}
            value={sha}
            onValueChange={(event) => setSha(event)}
          >
            <option value="">{t('repository.refs.branchHead')}</option>
            {(branches.data ?? []).map((branch) => (
              <option key={branch.name} value={branch.sha}>
                {branch.name}
              </option>
            ))}
          </ChoiceSelect>
          <Input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t('repository.refs.annotationOptional')}
            className="h-8 w-52"
            aria-label={t('repository.refs.tagAnnotation')}
          />
          <Button size="sm" type="submit" disabled={create.isPending}>
            <Plus className="size-3.5" /> {t('repository.refs.createTag')}
          </Button>
        </form>
        <div className="grid gap-0.5">
          {tags.data.items.map((tag) => (
            <div
              key={tag.name}
              className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
            >
              <Tag className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate font-medium">{tag.name}</span>
              <span className="font-mono text-caption text-muted-foreground">
                {tag.sha.slice(0, 7)}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="ms-auto"
                aria-label={t('repository.refs.deleteTagAria', { tag: tag.name })}
                onClick={async () => {
                  if (
                    await requestConfirm({
                      title: t('repository.refs.deleteTagConfirm', { tag: tag.name }),
                      actionLabel: t('repository.refs.deleteTagAria', { tag: tag.name }),
                      destructive: true,
                    })
                  )
                    remove.mutate({ ...base, tag: tag.name });
                }}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
          {tags.data.items.length === 0 ? (
            <p className="px-2 text-sm text-muted-foreground">{t('repository.refs.noTags')}</p>
          ) : null}
        </div>
      </div>
    </ScrollArea>
  );
}
