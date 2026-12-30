/** Part 2 of 2 — split from ../thread-meta.tsx; entry re-exports all parts. */

import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getForgeHost } from '../../forge-host/get-forge-host';
import { githubErrorToast, relativeTime, UserChip, useInvalidateGitHub } from '../shared';
import { ReactionsBar } from './part-01';

export function ThreadTimeline({
  owner,
  repo,
  number,
}: {
  owner: string;
  repo: string;
  number: number;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const [open, setOpen] = useState(false);
  const timeline = useQuery(
    trpc.integrations.githubThreadTimeline.queryOptions({ owner, repo, number }, { enabled: open }),
  );
  const dependencies = useQuery(
    trpc.integrations.githubIssueDependencies.queryOptions(
      { owner, repo, number },
      { enabled: open },
    ),
  );
  return (
    <div className="grid gap-1">
      <Button
        size="sm"
        variant="ghost"
        className="h-7 justify-start px-1.5"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? t('repository.thread.hideTimeline') : t('repository.thread.timeline')}
      </Button>
      {open ? (
        <div className="grid gap-1 text-xs text-muted-foreground">
          {(dependencies.data?.blockedBy ?? []).map((ref) => (
            <span key={`blocked-${ref.repoFullName}-${ref.number}`}>
              {t('repository.thread.blockedBy', {
                ref: `${ref.repoFullName}#${ref.number}`,
                title: ref.title,
                state: ref.state,
              })}
            </span>
          ))}
          {(dependencies.data?.blocking ?? []).map((ref) => (
            <span key={`blocking-${ref.repoFullName}-${ref.number}`}>
              {t('repository.thread.blocking', {
                ref: `${ref.repoFullName}#${ref.number}`,
                title: ref.title,
                state: ref.state,
              })}
            </span>
          ))}
          {(timeline.data?.items ?? [])
            .filter((event) => event.event !== 'commented')
            .map((event) => (
              <span key={event.id} className="flex flex-wrap items-center gap-1">
                <UserChip user={event.actor} />
                <span>{event.event.replaceAll('_', ' ')}</span>
                {event.label ? (
                  <Badge
                    variant="outline"
                    className="px-1.5 text-mini"
                    style={{ borderColor: `#${event.label.color}`, color: `#${event.label.color}` }}
                  >
                    {event.label.name}
                  </Badge>
                ) : null}
                {event.assignee ? <UserChip user={event.assignee} /> : null}
                {event.rename ? (
                  <span>
                    “{event.rename.from}” → “{event.rename.to}”
                  </span>
                ) : null}
                {event.stateReason ? <span>({event.stateReason.replaceAll('_', ' ')})</span> : null}
                {event.createdAt ? <span>{relativeTime(event.createdAt)}</span> : null}
              </span>
            ))}
          {timeline.isPending ? <span>{t('repository.thread.loadingTimeline')}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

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
  const trpc = getForgeHost().useForgeApi();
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

/** Edit title/body for an issue or PR, with close reasons for issues. */
export function EditThread({
  owner,
  repo,
  number,
  kind,
  title,
  body,
  state,
}: {
  owner: string;
  repo: string;
  number: number;
  kind: 'issue' | 'pull';
  title: string;
  body: string;
  state: string;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [open, setOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftBody, setDraftBody] = useState(body);
  const [submitted, setSubmitted] = useState(false);
  const onSuccess = () => {
    setOpen(false);
    invalidate();
  };
  const updateIssue = useMutation(
    trpc.integrations.githubUpdateIssue.mutationOptions({
      onSuccess,
      onError: githubErrorToast(t('repository.thread.couldNotUpdateIssue')),
    }),
  );
  const updatePull = useMutation(
    trpc.integrations.githubUpdatePullRequest.mutationOptions({
      onSuccess,
      onError: githubErrorToast(t('repository.thread.couldNotUpdatePull')),
    }),
  );
  const formErrors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-thread-edit-title',
            label: t('repository.thread.title'),
            value: draftTitle,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const titleError = formErrors[0];
  const submitThread = () => {
    setSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'github-thread-edit-title',
          label: t('repository.thread.title'),
          value: draftTitle,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    if (kind === 'issue')
      updateIssue.mutate({ owner, repo, number, title: draftTitle.trim(), body: draftBody });
    else updatePull.mutate({ owner, repo, number, title: draftTitle.trim(), body: draftBody });
  };
  if (!open) {
    return (
      <span className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          onClick={() => {
            setSubmitted(false);
            setDraftTitle(title);
            setDraftBody(body);
            setOpen(true);
          }}
        >
          <Pencil className="size-3.5" />{' '}
          {kind === 'issue' ? t('repository.thread.editIssue') : t('repository.thread.editPull')}
        </Button>
        {kind === 'issue' && state === 'open' ? (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={updateIssue.isPending}
              onClick={() =>
                updateIssue.mutate({
                  owner,
                  repo,
                  number,
                  state: 'closed',
                  stateReason: 'completed',
                })
              }
            >
              {t('repository.thread.closeCompleted')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={updateIssue.isPending}
              onClick={() =>
                updateIssue.mutate({
                  owner,
                  repo,
                  number,
                  state: 'closed',
                  stateReason: 'not_planned',
                })
              }
            >
              {t('repository.thread.closeNotPlanned')}
            </Button>
          </>
        ) : null}
        {kind === 'issue' && state === 'closed' ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={updateIssue.isPending}
            onClick={() =>
              updateIssue.mutate({ owner, repo, number, state: 'open', stateReason: 'reopened' })
            }
          >
            {t('repository.thread.reopenIssue')}
          </Button>
        ) : null}
        {kind === 'pull' && state === 'closed' ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={updatePull.isPending}
            onClick={() => updatePull.mutate({ owner, repo, number, state: 'open' })}
          >
            {t('repository.thread.reopenPull')}
          </Button>
        ) : null}
      </span>
    );
  }
  return (
    <div className="grid gap-1.5 rounded-md border border-border px-3 py-2">
      <FormErrorSummary errors={formErrors} />
      <span className="grid gap-1">
        <label htmlFor="github-thread-edit-title" className="text-xs text-muted-foreground">
          {t('repository.thread.title')}
          <RequiredMark />
        </label>
        <Input
          id="github-thread-edit-title"
          value={draftTitle}
          onChange={(event) => setDraftTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              submitThread();
            }
          }}
          className="h-8"
          aria-required="true"
          aria-invalid={!!titleError}
          aria-describedby={titleError ? 'github-thread-edit-title-error' : undefined}
        />
        {titleError ? (
          <span id="github-thread-edit-title-error" className="text-xs text-destructive">
            {titleError.message}
          </span>
        ) : null}
      </span>
      <Textarea
        value={draftBody}
        onChange={(event) => setDraftBody(event.target.value)}
        rows={6}
        aria-label={t('repository.thread.body')}
        className="min-w-0"
      />
      <span className="flex justify-end gap-1.5">
        <Button size="sm" variant="outline" className="h-7" onClick={() => setOpen(false)}>
          {t('repository.cancel')}
        </Button>
        <Button
          size="sm"
          className="h-7"
          disabled={updateIssue.isPending || updatePull.isPending}
          onClick={submitThread}
        >
          {t('repository.thread.save')}
        </Button>
      </span>
    </div>
  );
}
