import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import type { SheetWorkbook } from '@/lib/sheet-model';

const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50';
const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const labelCls = 'block text-xs font-medium';
const errorCls = 'text-xs text-destructive';

export type ReviewAction =
  | 'addComment'
  | 'replyComment'
  | 'deleteComment'
  | 'setCommentResolved'
  | 'addNote'
  | 'editNote'
  | 'deleteNote'
  | 'convertNotes'
  | 'commentNavigation'
  | 'workbookStatistics'
  | 'reviewAccessibility'
  | 'setReviewSettings';

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  run: (action: ReviewAction, workbook: SheetWorkbook, input: object) => Promise<unknown>;
}

/** Review sidebar: statistics, accessibility, threaded comments, notes (slice 22). */
export function SheetReviewSection({ snapshot, apply, run }: Props) {
  const { t } = useTranslation();
  const [ref, setRef] = useState('A1');
  const [author, setAuthor] = useState('');
  const [text, setText] = useState('');
  const [reply, setReply] = useState<Record<string, string>>({});
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [findings, setFindings] = useState<
    { severity: string; message: string; location?: string }[] | null
  >(null);
  const [readingOrder, setReadingOrder] = useState<string[] | null>(null);
  const [currentId, setCurrentId] = useState<string | undefined>();
  const [addSubmitted, setAddSubmitted] = useState(false);
  const [replySubmitted, setReplySubmitted] = useState<Record<string, boolean>>({});
  // Target sheet for a new comment/note: defaults to the active sheet
  // (not always the first sheet) and stays user-adjustable via the picker.
  const [targetSheetId, setTargetSheetId] = useState<string | undefined>();
  const workbook = snapshot();
  const activeSheetId =
    workbook?.view.activeSheetId && workbook.sheets[workbook.view.activeSheetId]
      ? workbook.view.activeSheetId
      : workbook?.sheetOrder[0];
  const sheetId =
    targetSheetId && workbook?.sheets[targetSheetId] ? targetSheetId : (activeSheetId ?? 'sheet-1');
  const sheetName = (id: string) => workbook?.sheets[id]?.name ?? id;
  const refValid = /^[A-Za-z]{1,3}\d{1,7}$/.test(ref.trim());
  const hasComments = (workbook?.comments.length ?? 0) > 0;
  const hasNotes = (workbook?.notes.length ?? 0) > 0;

  const act = async (action: ReviewAction, input: object, applyResult = true) => {
    const wb = snapshot();
    if (!wb) return null;
    try {
      const result = (await run(action, wb, input)) as { workbook?: SheetWorkbook } | null;
      if (applyResult && result?.workbook) apply(result.workbook);
      return result;
    } catch (error) {
      toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Review failed' });
      return null;
    }
  };

  // Errors derive from the live values, so typing clears them.
  const addErrorsFor = () =>
    collectFormErrors([
      {
        fieldId: 'sheet-review-ref',
        label: t('sheet.review.cellRef'),
        message: refValid
          ? null
          : ref.trim()
            ? t('sheet.functions.invalidCell')
            : t('formFieldRequired'),
      },
      ...validateRequiredText(
        [
          { fieldId: 'sheet-review-author', label: t('sheet.review.author'), value: author },
          { fieldId: 'sheet-review-text', label: t('sheet.review.text'), value: text },
        ],
        t('formFieldRequired'),
      ),
    ]);
  const addErrors = addSubmitted ? addErrorsFor() : [];
  const replyErrorsFor = (commentId: string) =>
    validateRequiredText(
      [
        { fieldId: 'sheet-review-author', label: t('sheet.review.author'), value: author },
        {
          fieldId: `sheet-review-reply-${commentId}`,
          label: t('sheet.review.reply'),
          value: reply[commentId] ?? '',
        },
      ],
      t('formFieldRequired'),
    );
  const fieldError = (errors: ReturnType<typeof addErrorsFor>, fieldId: string) =>
    errors.find((error) => error.fieldId === fieldId)?.message;
  const refError = fieldError(addErrors, 'sheet-review-ref');
  const textError = fieldError(addErrors, 'sheet-review-text');
  // A failed reply also names the shared author field, so its inline
  // error shows at that field even without an add attempt.
  const authorError =
    fieldError(addErrors, 'sheet-review-author') ??
    (Object.values(replySubmitted).some(Boolean) && !author.trim()
      ? t('formFieldRequired')
      : undefined);

  const submitAdd = async (action: 'addComment' | 'addNote') => {
    setAddSubmitted(true);
    const first = firstFormErrorFieldId(addErrorsFor());
    if (first) {
      focusFormField(first);
      return;
    }
    if (await act(action, { sheetId, ref: ref.trim(), author, text })) {
      setText('');
      setAddSubmitted(false);
    }
  };
  const submitReply = async (commentId: string) => {
    setReplySubmitted({ ...replySubmitted, [commentId]: true });
    const first = firstFormErrorFieldId(replyErrorsFor(commentId));
    if (first) {
      focusFormField(first);
      return;
    }
    const done = await act('replyComment', {
      id: commentId,
      author,
      text: reply[commentId] ?? '',
    });
    if (done) {
      setReply({ ...reply, [commentId]: '' });
      setReplySubmitted({ ...replySubmitted, [commentId]: false });
    }
  };

  return (
    <section>
      <h3 className={headCls}>{t('sheet.review.title')}</h3>
      <div className="flex flex-wrap gap-1 px-1 pt-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={async () => {
            const r = (await act('workbookStatistics', {}, false)) as Record<string, number> | null;
            if (r) setStats(r);
          }}
        >
          {t('sheet.review.statistics')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={async () => {
            const r = (await act('reviewAccessibility', {}, false)) as {
              findings: typeof findings;
              readingOrder?: string[];
            } | null;
            if (r) {
              setFindings(r.findings);
              setReadingOrder(r.readingOrder ?? null);
            }
          }}
        >
          {t('sheet.review.accessibility')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          disabled={!hasComments}
          onClick={async () => {
            const r = (await act(
              'commentNavigation',
              { currentId, direction: 'previous' },
              false,
            )) as { comment: { id: string } | null } | null;
            if (r?.comment) setCurrentId(r.comment.id);
          }}
        >
          {t('sheet.review.previous')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          disabled={!hasComments}
          onClick={async () => {
            const r = (await act('commentNavigation', { currentId, direction: 'next' }, false)) as {
              comment: { id: string } | null;
            } | null;
            if (r?.comment) setCurrentId(r.comment.id);
          }}
        >
          {t('sheet.review.next')}
        </Button>
      </div>
      {stats && (
        <dl aria-live="polite" className="grid grid-cols-2 gap-x-2 px-1 pt-1 text-xs">
          {Object.entries(stats).map(([key, value]) => (
            <div key={key} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {findings && (
        <div aria-live="polite">
          <ul className="space-y-1 px-1 pt-1 text-xs">
            {findings.length === 0 && <li>{t('sheet.review.noFindings')}</li>}
            {findings.map((f) => (
              <li key={`${f.severity}-${f.location ?? ''}-${f.message}`}>
                <span className="font-medium">{f.severity}</span> {f.message}
              </li>
            ))}
          </ul>
          {readingOrder && readingOrder.length > 0 && (
            <ol
              aria-label={t('sheet.review.accessibility')}
              className="flex flex-wrap gap-x-1 px-1 pt-1 text-xs text-muted-foreground"
            >
              {readingOrder.map((name, i) => (
                <li key={name}>
                  {i > 0 ? '→ ' : ''}
                  {name}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      <div className="space-y-1 px-1 pt-2">
        <FormErrorSummary errors={addErrors} />
        <div className="grid gap-1">
          <label htmlFor="sheet-review-sheet" className={labelCls}>
            {t('sheet.review.title')}
          </label>
          <select
            id="sheet-review-sheet"
            className={inputCls}
            value={sheetId}
            onChange={(e) => setTargetSheetId(e.target.value)}
          >
            {(workbook?.sheetOrder ?? []).map((id) => (
              <option key={id} value={id}>
                {sheetName(id)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <label htmlFor="sheet-review-ref" className={labelCls}>
            {t('sheet.review.cellRef')}
            <RequiredMark />
          </label>
          <input
            id="sheet-review-ref"
            className={inputCls}
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            aria-required
            aria-invalid={refError ? true : undefined}
            aria-describedby={refError ? 'sheet-review-ref-error' : undefined}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitAdd('addComment');
            }}
          />
          {refError ? (
            <p id="sheet-review-ref-error" className={errorCls}>
              {refError}
            </p>
          ) : null}
        </div>
        <div className="grid gap-1">
          <label htmlFor="sheet-review-author" className={labelCls}>
            {t('sheet.review.author')}
            <RequiredMark />
          </label>
          <input
            id="sheet-review-author"
            className={inputCls}
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder={t('sheet.review.author')}
            aria-required
            aria-invalid={authorError ? true : undefined}
            aria-describedby={authorError ? 'sheet-review-author-error' : undefined}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitAdd('addComment');
            }}
          />
          {authorError ? (
            <p id="sheet-review-author-error" className={errorCls}>
              {authorError}
            </p>
          ) : null}
        </div>
        <div className="grid gap-1">
          <label htmlFor="sheet-review-text" className={labelCls}>
            {t('sheet.review.text')}
            <RequiredMark />
          </label>
          <textarea
            id="sheet-review-text"
            className={inputCls}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('sheet.review.text')}
            aria-required
            aria-invalid={textError ? true : undefined}
            aria-describedby={textError ? 'sheet-review-text-error' : undefined}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                fireAndForget('submit sheet review comment', submitAdd('addComment'));
              }
            }}
          />
          {textError ? (
            <p id="sheet-review-text-error" className={errorCls}>
              {textError}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() => void submitAdd('addComment')}
          >
            {t('sheet.review.newComment')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() => void submitAdd('addNote')}
          >
            {t('sheet.review.newNote')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            disabled={!hasNotes}
            onClick={() => void act('convertNotes', {})}
          >
            {t('sheet.review.convertNotes')}
          </Button>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={workbook?.review.showComments ?? true}
            onChange={(e) => void act('setReviewSettings', { showComments: e.target.checked })}
          />
          {t('sheet.review.showComments')}
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={workbook?.review.showNotes ?? true}
            onChange={(e) => void act('setReviewSettings', { showNotes: e.target.checked })}
          />
          {t('sheet.review.showNotes')}
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={workbook?.review.showIndicators ?? true}
            onChange={(e) => void act('setReviewSettings', { showIndicators: e.target.checked })}
          />
          {t('sheet.review.showIndicators')}
        </label>
      </div>
      {(workbook?.review.showComments ?? true) &&
        workbook?.comments.map((comment) => {
          const replyErrors = replySubmitted[comment.id] ? replyErrorsFor(comment.id) : [];
          const replyError = fieldError(replyErrors, `sheet-review-reply-${comment.id}`);
          return (
            <article
              key={comment.id}
              aria-current={currentId === comment.id || undefined}
              className={`mx-1 mt-2 rounded-md border p-2 text-xs ${currentId === comment.id ? 'border-accent' : ''} ${comment.resolved ? 'opacity-60' : ''}`}
            >
              <header className="font-medium">
                {sheetName(comment.sheetId)}!{comment.ref}
                {comment.resolved ? ` · ${t('sheet.review.resolved')}` : ''}
              </header>
              {comment.messages.map((m) => (
                <p key={m.id} className="pt-1">
                  <span className="font-medium">{m.author}</span> {m.text}
                  {m.mentions.length > 0 && (
                    <span className="text-muted-foreground"> @{m.mentions.join(' @')}</span>
                  )}
                </p>
              ))}
              <div className="mt-1">
                <FormErrorSummary errors={replyErrors} />
              </div>
              <div className="grid gap-1 pt-1">
                <label htmlFor={`sheet-review-reply-${comment.id}`} className={labelCls}>
                  {t('sheet.review.reply')}
                  <RequiredMark />
                </label>
                <input
                  id={`sheet-review-reply-${comment.id}`}
                  className={inputCls}
                  value={reply[comment.id] ?? ''}
                  onChange={(e) => setReply({ ...reply, [comment.id]: e.target.value })}
                  placeholder={t('sheet.review.reply')}
                  aria-required
                  aria-invalid={replyError ? true : undefined}
                  aria-describedby={
                    replyError ? `sheet-review-reply-${comment.id}-error` : undefined
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void submitReply(comment.id);
                  }}
                />
                {replyError ? (
                  <p id={`sheet-review-reply-${comment.id}-error`} className={errorCls}>
                    {replyError}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={btnCls}
                  onClick={() => void submitReply(comment.id)}
                >
                  {t('sheet.review.reply')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={btnCls}
                  onClick={() =>
                    void act('setCommentResolved', { id: comment.id, resolved: !comment.resolved })
                  }
                >
                  {comment.resolved ? t('sheet.review.reopen') : t('sheet.review.resolve')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={btnCls}
                  onClick={() => void act('deleteComment', { id: comment.id })}
                >
                  {t('sheet.review.deleteComment')}
                </Button>
              </div>
            </article>
          );
        })}
      {(workbook?.review.showNotes ?? true) &&
        workbook?.notes.map((note) => (
          <article key={note.id} className="mx-1 mt-2 rounded-md border border-dashed p-2 text-xs">
            <header className="font-medium">
              {sheetName(note.sheetId)}!{note.ref} · {note.author}
            </header>
            <p className="pt-1">{note.text}</p>
            <div className="flex flex-wrap gap-1 pt-1">
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnCls}
                onClick={() => void act('editNote', { id: note.id, visible: !note.visible })}
              >
                {note.visible ? t('sheet.review.hideNote') : t('sheet.review.showNote')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnCls}
                onClick={() => void act('convertNotes', { id: note.id })}
              >
                {t('sheet.review.convertNote')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnCls}
                onClick={() => void act('deleteNote', { id: note.id })}
              >
                {t('sheet.review.deleteNote')}
              </Button>
            </div>
          </article>
        ))}
    </section>
  );
}
