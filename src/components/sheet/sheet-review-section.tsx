import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import type { SheetWorkbook } from '@/lib/sheet-model';

const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls = 'rounded-md border px-2 py-1 text-xs hover:bg-accent';
const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';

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
  const [currentId, setCurrentId] = useState<string | undefined>();
  const workbook = snapshot();
  const sheetId = workbook?.sheetOrder[0] ?? 'sheet-1';
  const sheetName = (id: string) => workbook?.sheets[id]?.name ?? id;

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
            } | null;
            if (r) setFindings(r.findings);
          }}
        >
          {t('sheet.review.accessibility')}
        </button>
        <button
          type="button"
          className={btnCls}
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
        <dl className="grid grid-cols-2 gap-x-2 px-1 pt-1 text-xs">
          {Object.entries(stats).map(([key, value]) => (
            <div key={key} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {findings && (
        <ul className="space-y-1 px-1 pt-1 text-xs">
          {findings.length === 0 && <li>{t('sheet.review.noFindings')}</li>}
          {findings.map((f) => (
            <li key={`${f.location ?? ''}-${f.message}`}>
              <span className="font-medium">{f.severity}</span> {f.message}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1 px-1 pt-2">
        <input
          className={inputCls}
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          aria-label={t('sheet.review.cellRef')}
        />
        <input
          className={inputCls}
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder={t('sheet.review.author')}
        />
        <textarea
          className={inputCls}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('sheet.review.text')}
        />
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            className={btnCls}
            onClick={() => void act('addComment', { sheetId, ref, author, text })}
          >
            {t('sheet.review.newComment')}
          </button>
          <button
            type="button"
            className={btnCls}
            onClick={() => void act('addNote', { sheetId, ref, author, text })}
          >
            {t('sheet.review.newNote')}
          </button>
          <button type="button" className={btnCls} onClick={() => void act('convertNotes', {})}>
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
            <input
              className={`${inputCls} mt-1`}
              value={reply[comment.id] ?? ''}
              onChange={(e) => setReply({ ...reply, [comment.id]: e.target.value })}
              placeholder={t('sheet.review.reply')}
            />
            <div className="flex flex-wrap gap-1 pt-1">
              <button
                type="button"
                className={btnCls}
                onClick={() =>
                  void act('replyComment', {
                    id: comment.id,
                    author,
                    text: reply[comment.id] ?? '',
                  })
                }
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
