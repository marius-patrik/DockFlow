import { useMutation, useQuery } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { ReactionsBar } from './reactions-bar';

/** Edit/delete (own comments) + reactions under one comment. */
export function CommentTools({
  owner,
  repo,
  number,
  commentId,
  body,
  authorLogin,
}: {
  owner: string;
  repo: string;
  number: number;
  commentId: number;
  body: string;
  authorLogin: string | null;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const viewer = useQuery(trpc.integrations.githubViewer.queryOptions());
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(body);
  const [submitted, setSubmitted] = useState(false);
  const update = useMutation(
    trpc.integrations.githubUpdateComment.mutationOptions({
      onSuccess: () => {
        setEditing(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotEditComment')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteComment.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.thread.couldNotDeleteComment')),
    }),
  );
  const own = viewer.data?.login != null && viewer.data.login === authorLogin;
  const commentFieldId = `github-thread-comment-${commentId}`;
  const commentErrors = submitted
    ? validateRequiredText(
        [{ fieldId: commentFieldId, label: t('repository.thread.editComment'), value: draft }],
        t('formFieldRequired'),
      )
    : [];
  const commentError = commentErrors[0];
  const submitComment = () => {
    setSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: commentFieldId, label: t('repository.thread.editComment'), value: draft }],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    update.mutate({ owner, repo, commentId, body: draft.trim() });
  };
  if (editing) {
    return (
      <div className="grid gap-1.5">
        <FormErrorSummary errors={commentErrors} />
        <span className="grid gap-1">
          <label htmlFor={commentFieldId} className="text-xs text-muted-foreground">
            {t('repository.thread.editComment')}
            <RequiredMark />
          </label>
          <Textarea
            id={commentFieldId}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                submitComment();
              }
            }}
            rows={4}
            className="min-w-0"
            aria-required="true"
            aria-invalid={!!commentError}
            aria-describedby={commentError ? `${commentFieldId}-error` : undefined}
          />
          {commentError ? (
            <span id={`${commentFieldId}-error`} className="text-xs text-destructive">
              {commentError.message}
            </span>
          ) : null}
        </span>
        <span className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" className="h-7" onClick={() => setEditing(false)}>
            {t('repository.cancel')}
          </Button>
          <Button size="sm" className="h-7" disabled={update.isPending} onClick={submitComment}>
            {t('repository.thread.saveComment')}
          </Button>
        </span>
      </div>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <ReactionsBar owner={owner} repo={repo} number={number} commentId={commentId} />
      {own ? (
        <>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            onClick={() => {
              setSubmitted(false);
              setDraft(body);
              setEditing(true);
            }}
          >
            <Pencil className="size-3.5" /> {t('repository.edit')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={remove.isPending}
            onClick={() => remove.mutate({ owner, repo, commentId })}
          >
            <Trash2 className="size-3.5" /> {t('repository.deleteComment')}
          </Button>
        </>
      ) : null}
    </span>
  );
}
