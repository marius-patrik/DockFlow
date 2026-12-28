import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormErrorSummary, focusFormField, RequiredMark } from '@/components/FormErrorSummary';
import { toast } from '@/components/ui/toast';
import type { FormFieldError } from '@/lib/form-errors/form-error-types';
import type { SheetWorkbook } from '@/lib/sheet-model';
import { sheetReviewFormErrors } from '@/lib/sheet-review-form-errors';
import { sheetReviewReplyFieldId } from '@/lib/sheet-review-reply-field-id';

const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'rounded-md border px-2 py-1 text-xs hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50';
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
  // Target sheet for a new comment/note: defaults to the active sheet
  // (not always the first sheet) and stays user-adjustable via the picker.
  const [targetSheetId, setTargetSheetId] = useState<string | undefined>();
  const [addErrors, setAddErrors] = useState<FormFieldError[]>([]);
  const [replyErrors, setReplyErrors] = useState<Record<string, FormFieldError[]>>({});
  const [pending, setPending] = useState<string | null>(null);
  const workbook = snapshot();
  const activeSheetId =
    workbook?.view.activeSheetId && workbook.sheets[workbook.view.activeSheetId]
      ? workbook.view.activeSheetId
      : workbook?.sheetOrder[0];
  const sheetId =
    targetSheetId && workbook?.sheets[targetSheetId] ? targetSheetId : (activeSheetId ?? 'sheet-1');
  const sheetName = (id: string) => workbook?.sheets[id]?.name ?? id;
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

  const messages = {
    required: t('formFieldRequired'),
    invalidRef: t('sheet.review.invalidRef'),
    cellRef: t('sheet.review.cellRef'),
    author: t('sheet.review.author'),
    text: t('sheet.review.text'),
    reply: t('sheet.review.reply'),
  };
  const addErrorFor = (fieldId: string) => addErrors.find((e) => e.fieldId === fieldId);
  // Typing a valid value clears its explained error live.
  const revalidateAdd = (values: { ref: string; author: string; text: string }) => {
    if (addErrors.length > 0)
      setAddErrors(sheetReviewFormErrors('add', { ...values, reply: '' }, messages));
  };
  const submitAdd = async (action: 'addComment' | 'addNote') => {
    const errors = sheetReviewFormErrors('add', { ref, author, text, reply: '' }, messages);
    setAddErrors(errors);
    if (errors.length > 0) {
      focusFormField(errors[0]?.fieldId ?? '');
      return;
    }
    setPending(action);
    try {
      if (await act(action, { sheetId, ref: ref.trim(), author, text })) setText('');
    } finally {
      setPending(null);
    }
  };
  const submitReply = async (commentId: string) => {
    const errors = sheetReviewFormErrors(
      'reply',
      { ref, author, text, reply: reply[commentId] ?? '', commentId },
      messages,
    );
    setReplyErrors({ ...replyErrors, [commentId]: errors });
    if (errors.length > 0) {
      focusFormField(errors[0]?.fieldId ?? '');
      return;
    }
    setPending(`reply-${commentId}`);
    try {
      const done = await act('replyComment', {
        id: commentId,
        author,
        text: reply[commentId] ?? '',
      });
      if (done) setReply({ ...reply, [commentId]: '' });
    } finally {
      setPending(null);
    }
  };

  return (
    <section>
      <h3 className={headCls}>{t('sheet.review.title')}</h3>
      <div className="flex flex-wrap gap-1 px-1 pt-1">
        <button
          type="button"
          className={btnCls}
          onClick={async () => {
            const r = (await act('workbookStatistics', {}, false)) as Record<string, number> | null;
            if (r) setStats(r);
          }}
        >
          {t('sheet.review.statistics')}
        </button>
        <button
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
        </button>
        <button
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
        </button>
        <button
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
        </button>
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
        <label className={labelCls} htmlFor="sheet-review-sheet">
          {t('sheet.review.targetSheet')}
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
        <label className={labelCls} htmlFor="sheet-review-ref">
          {t('sheet.review.cellRef')}
          <RequiredMark />
        </label>
        <input
          id="sheet-review-ref"
          className={inputCls}
          value={ref}
          onChange={(e) => {
            setRef(e.target.value);
            revalidateAdd({ ref: e.target.value, author, text });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submitAdd('addComment');
          }}
          aria-required="true"
          aria-invalid={Boolean(addErrorFor('sheet-review-ref'))}
          aria-describedby={addErrorFor('sheet-review-ref') ? 'sheet-review-ref-error' : undefined}
        />
        {addErrorFor('sheet-review-ref') && (
          <p id="sheet-review-ref-error" className={errorCls}>
            {addErrorFor('sheet-review-ref')?.message}
          </p>
        )}
        <label className={labelCls} htmlFor="sheet-review-author">
          {t('sheet.review.author')}
          <RequiredMark />
        </label>
        <input
          id="sheet-review-author"
          className={inputCls}
          value={author}
          onChange={(e) => {
            setAuthor(e.target.value);
            revalidateAdd({ ref, author: e.target.value, text });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submitAdd('addComment');
          }}
          aria-required="true"
          aria-invalid={Boolean(addErrorFor('sheet-review-author'))}
          aria-describedby={
            addErrorFor('sheet-review-author') ? 'sheet-review-author-error' : undefined
          }
        />
        {addErrorFor('sheet-review-author') && (
          <p id="sheet-review-author-error" className={errorCls}>
            {addErrorFor('sheet-review-author')?.message}
          </p>
        )}
        <label className={labelCls} htmlFor="sheet-review-text">
          {t('sheet.review.text')}
          <RequiredMark />
        </label>
        <textarea
          id="sheet-review-text"
          className={inputCls}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            revalidateAdd({ ref, author, text: e.target.value });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void submitAdd('addComment');
          }}
          aria-required="true"
          aria-invalid={Boolean(addErrorFor('sheet-review-text'))}
          aria-describedby={
            addErrorFor('sheet-review-text') ? 'sheet-review-text-error' : undefined
          }
        />
        {addErrorFor('sheet-review-text') && (
          <p id="sheet-review-text-error" className={errorCls}>
            {addErrorFor('sheet-review-text')?.message}
          </p>
        )}
        <FormErrorSummary errors={addErrors} />
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            className={btnCls}
            disabled={pending !== null}
            onClick={() => void submitAdd('addComment')}
          >
            {t('sheet.review.newComment')}
          </button>
          <button
            type="button"
            className={btnCls}
            disabled={pending !== null}
            onClick={() => void submitAdd('addNote')}
          >
            {t('sheet.review.newNote')}
          </button>
          <button
            type="button"
            className={btnCls}
            disabled={!hasNotes}
            onClick={() => void act('convertNotes', {})}
          >
            {t('sheet.review.convertNotes')}
          </button>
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
        workbook?.comments.map((comment) => (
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
            <label className={`${labelCls} mt-1`} htmlFor={sheetReviewReplyFieldId(comment.id)}>
              {t('sheet.review.reply')}
              <RequiredMark />
            </label>
            <input
              id={sheetReviewReplyFieldId(comment.id)}
              className={inputCls}
              value={reply[comment.id] ?? ''}
              onChange={(e) => {
                setReply({ ...reply, [comment.id]: e.target.value });
                if ((replyErrors[comment.id] ?? []).length > 0)
                  setReplyErrors({
                    ...replyErrors,
                    [comment.id]: sheetReviewFormErrors(
                      'reply',
                      { ref, author, text, reply: e.target.value, commentId: comment.id },
                      messages,
                    ),
                  });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void submitReply(comment.id);
              }}
              aria-required="true"
              aria-invalid={Boolean(
                (replyErrors[comment.id] ?? []).find(
                  (err) => err.fieldId === sheetReviewReplyFieldId(comment.id),
                ),
              )}
              aria-describedby={
                (replyErrors[comment.id] ?? []).some(
                  (err) => err.fieldId === sheetReviewReplyFieldId(comment.id),
                )
                  ? `${sheetReviewReplyFieldId(comment.id)}-error`
                  : undefined
              }
            />
            {(replyErrors[comment.id] ?? [])
              .filter((err) => err.fieldId === sheetReviewReplyFieldId(comment.id))
              .map((err) => (
                <p key={err.fieldId} id={`${err.fieldId}-error`} className={errorCls}>
                  {err.message}
                </p>
              ))}
            <FormErrorSummary errors={replyErrors[comment.id] ?? []} />
            <div className="flex flex-wrap gap-1 pt-1">
              <button
                type="button"
                className={btnCls}
                disabled={pending !== null}
                onClick={() => void submitReply(comment.id)}
              >
                {t('sheet.review.reply')}
              </button>
              <button
                type="button"
                className={btnCls}
                onClick={() =>
                  void act('setCommentResolved', { id: comment.id, resolved: !comment.resolved })
                }
              >
                {comment.resolved ? t('sheet.review.reopen') : t('sheet.review.resolve')}
              </button>
              <button
                type="button"
                className={btnCls}
                onClick={() => void act('deleteComment', { id: comment.id })}
              >
                {t('sheet.review.delete')}
              </button>
            </div>
          </article>
        ))}
      {(workbook?.review.showNotes ?? true) &&
        workbook?.notes.map((note) => (
          <article key={note.id} className="mx-1 mt-2 rounded-md border border-dashed p-2 text-xs">
            <header className="font-medium">
              {sheetName(note.sheetId)}!{note.ref} · {note.author}
            </header>
            <p className="pt-1">{note.text}</p>
            <div className="flex flex-wrap gap-1 pt-1">
              <button
                type="button"
                className={btnCls}
                onClick={() => void act('editNote', { id: note.id, visible: !note.visible })}
              >
                {note.visible ? t('sheet.review.hideNote') : t('sheet.review.showNote')}
              </button>
              <button
                type="button"
                className={btnCls}
                onClick={() => void act('convertNotes', { id: note.id })}
              >
                {t('sheet.review.convertNote')}
              </button>
              <button
                type="button"
                className={btnCls}
                onClick={() => void act('deleteNote', { id: note.id })}
              >
                {t('sheet.review.delete')}
              </button>
            </div>
          </article>
        ))}
    </section>
  );
}
