import { commitSubject } from '@dockflow/lib/commit-subject';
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
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BadgeCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../../functions/github-route';
import { MarkdownBody } from '../markdown-body';
import { prFileStatusLabel } from '../pr-file-status-label';
import { relativeTime } from '../relative-time';
import { splitRepo } from '../split-repo';
import { UserChip } from '../user-chip';
import { CommitOpsSection } from './commit-ops-section';
import { requestFailed } from './request-failed';
import { useInvalidate } from './use-invalidate';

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
  const trpc = useTRPC();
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
