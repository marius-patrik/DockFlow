import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Label } from '@dockflow/lib/components/ui/label';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { parseSavedReplies } from '@dockflow/lib/parse-saved-replies';
import { removeSavedReply } from '@dockflow/lib/remove-saved-reply';
import { upsertSavedReply } from '@dockflow/lib/upsert-saved-reply';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SavedReply } from '../../functions/github-issue-relations';
import { SAVED_REPLIES_KEY, selectClassName } from './shared';

export function CommentComposer({
  pending,
  onSubmit,
  placeholder,
}: {
  pending: boolean;
  onSubmit: (body: string) => void;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const bodyId = useId();
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [savedReplies, setSavedReplies] = useState<SavedReply[]>(() =>
    parseSavedReplies(readScopedMirror(SAVED_REPLIES_KEY)),
  );
  const [selectedReply, setSelectedReply] = useState('');
  const persistReplies = (next: SavedReply[]) => {
    setSavedReplies(next);
    writeScopedMirror(SAVED_REPLIES_KEY, JSON.stringify(next));
  };
  const errors = submitted
    ? validateRequiredText(
        [{ fieldId: bodyId, label: t('repository.comment'), value: body }],
        t('formFieldRequired'),
      )
    : [];
  const requireBody = (): boolean => {
    setSubmitted(true);
    const first = firstFormErrorFieldId(
      validateRequiredText(
        [{ fieldId: bodyId, label: t('repository.comment'), value: body }],
        t('formFieldRequired'),
      ),
    );
    if (first) {
      focusFormField(first);
      return false;
    }
    return true;
  };
  const submitComment = () => {
    if (!requireBody()) return;
    onSubmit(body.trim());
    setBody('');
    setSubmitted(false);
  };
  return (
    <div className="grid gap-2">
      <FormErrorSummary errors={errors} />
      <div className="grid gap-1">
        <Label htmlFor={bodyId} className="text-xs">
          {t('repository.comment')}
          <RequiredMark />
        </Label>
        <Textarea
          id={bodyId}
          aria-required
          aria-invalid={errors[0] ? true : undefined}
          aria-describedby={errors[0] ? `${bodyId}-error` : undefined}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') submitComment();
          }}
          placeholder={placeholder ?? t('repository.commentPlaceholder')}
          rows={4}
          className="min-w-0"
        />
        {errors[0] ? (
          <p id={`${bodyId}-error`} className="text-xs text-destructive">
            {errors[0].message}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClassName}
          value={selectedReply}
          onChange={(event) => setSelectedReply(event.target.value)}
          aria-label={t('repository.savedReplies')}
        >
          <option value="">{t('repository.savedRepliesPlaceholder')}</option>
          {savedReplies.map((reply) => (
            <option key={reply.id} value={reply.id}>
              {reply.name}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="ghost"
          className="h-7"
          disabled={!selectedReply}
          onClick={() => {
            const reply = savedReplies.find((item) => item.id === selectedReply);
            if (reply)
              setBody((current) => (current.trim() ? `${current}\n\n${reply.body}` : reply.body));
          }}
        >
          {t('repository.insert')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7"
          onClick={() => {
            if (!requireBody()) return;
            const name = (body.trim().split('\n')[0] ?? '').slice(0, 60);
            persistReplies(
              upsertSavedReply(savedReplies, {
                id: crypto.randomUUID(),
                name,
                body: body.trim(),
              }),
            );
            toast.add({ title: t('repository.savedReplyStored') });
          }}
        >
          {t('repository.saveDraftAsReply')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7"
          disabled={!selectedReply}
          onClick={() => {
            persistReplies(removeSavedReply(savedReplies, selectedReply));
            setSelectedReply('');
          }}
        >
          {t('repository.deleteReply')}
        </Button>
        <span className="text-caption text-muted-foreground">
          {t('repository.savedRepliesNote')}
        </span>
      </div>
      <div className="flex justify-end">
        <Button size="sm" disabled={pending} onClick={submitComment}>
          {pending ? t('repository.posting') : t('repository.comment')}
        </Button>
      </div>
    </div>
  );
}
