import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { suggestionBlock } from '@dockflow/lib/github-review-threads';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { selectClassName } from '../shared';
import type { DiffSide, QueuedReviewComment } from './thread-detail-types';

/** Per-file form in the Files section: queue an inline comment for review. */
let queuedKey = 0;

export function InlineCommentForm({
  path,
  onQueue,
}: {
  path: string;
  onQueue: (comment: QueuedReviewComment) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [line, setLine] = useState('');
  const [side, setSide] = useState<DiffSide>('RIGHT');
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const lineNumber = Number(line);
  const lineFieldId = `github-inline-line-${path}`;
  const bodyFieldId = `github-inline-body-${path}`;
  const validate = () =>
    collectFormErrors([
      {
        fieldId: lineFieldId,
        label: t('repository.thread.lineNumberIn', { path }),
        message:
          Number.isInteger(lineNumber) && lineNumber > 0
            ? null
            : line.trim()
              ? t('repository.thread.lineNumberPositive')
              : t('formFieldRequired'),
      },
      {
        fieldId: bodyFieldId,
        label: t('repository.thread.inlineCommentOn', { path }),
        message: body.trim() ? null : t('formFieldRequired'),
      },
    ]);
  const formErrors = submitted ? validate() : [];
  const lineError = formErrors.find((e) => e.fieldId === lineFieldId);
  const bodyError = formErrors.find((e) => e.fieldId === bodyFieldId);
  const submitQueue = () => {
    setSubmitted(true);
    const first = validate()[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    queuedKey += 1;
    onQueue({ key: `queued-${queuedKey}`, path, line: lineNumber, side, body: body.trim() });
    setBody('');
    setLine('');
    setSubmitted(false);
    setOpen(false);
    toast.add({ title: t('repository.thread.inlineQueued') });
  };
  if (!open) {
    return (
      <div className="border-t border-border px-3 py-1.5">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => {
            setSubmitted(false);
            setOpen(true);
          }}
        >
          <Plus className="size-3.5" /> {t('repository.thread.addInlineComment')}
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-1.5 border-t border-border px-3 py-2">
      <FormErrorSummary errors={formErrors} />
      <span className="flex flex-wrap items-end gap-1.5 text-xs">
        <span className="grid gap-1 text-muted-foreground">
          <label htmlFor={lineFieldId}>
            {t('repository.thread.line')}
            <RequiredMark />
          </label>
          <Input
            id={lineFieldId}
            value={line}
            onChange={(event) => setLine(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                submitQueue();
              }
            }}
            inputMode="numeric"
            placeholder="42"
            className="h-7 w-20 text-xs"
            aria-required="true"
            aria-invalid={!!lineError}
            aria-describedby={lineError ? `${lineFieldId}-error` : undefined}
          />
          {lineError ? (
            <span id={`${lineFieldId}-error`} className="text-destructive">
              {lineError.message}
            </span>
          ) : null}
        </span>
        <ChoiceSelect
          aria-label={t('repository.thread.diffSide')}
          className={selectClassName}
          value={side}
          onValueChange={(event) => setSide(event as DiffSide)}
        >
          <option value="RIGHT">{t('repository.thread.newRight')}</option>
          <option value="LEFT">{t('repository.thread.oldLeft')}</option>
        </ChoiceSelect>
        <span className="text-muted-foreground">{t('repository.thread.queuedTogether')}</span>
      </span>
      <span className="grid gap-1">
        <label htmlFor={bodyFieldId} className="text-xs text-muted-foreground">
          {t('repository.thread.inlineCommentOn', { path })}
          <RequiredMark />
        </label>
        <Textarea
          id={bodyFieldId}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault();
              submitQueue();
            }
          }}
          placeholder={t('repository.thread.inlineCommentPlaceholder')}
          rows={3}
          className="min-w-0"
          aria-required="true"
          aria-invalid={!!bodyError}
          aria-describedby={bodyError ? `${bodyFieldId}-error` : undefined}
        />
        {bodyError ? (
          <span id={`${bodyFieldId}-error`} className="text-xs text-destructive">
            {bodyError.message}
          </span>
        ) : null}
      </span>
      <span className="flex justify-end gap-1.5">
        <Button
          size="sm"
          variant="ghost"
          className="me-auto h-7 px-1.5"
          onClick={() =>
            setBody((current) =>
              current.includes('```suggestion')
                ? current
                : `${current}${current && !current.endsWith('\n') ? '\n' : ''}${suggestionBlock()}`,
            )
          }
        >
          <Plus className="size-3.5" /> {t('repository.thread.insertSuggestion')}
        </Button>
        <Button size="sm" variant="outline" className="h-7" onClick={() => setOpen(false)}>
          {t('repository.cancel')}
        </Button>
        <Button size="sm" className="h-7" onClick={submitQueue}>
          {t('repository.thread.addToPendingReview')}
        </Button>
      </span>
    </div>
  );
}
