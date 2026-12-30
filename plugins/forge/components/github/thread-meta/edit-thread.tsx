import { useMutation } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';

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
  const trpc = useTRPC();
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
