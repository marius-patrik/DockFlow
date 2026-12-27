import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  adjacentCommentIndex,
  compareDocuments,
  DEFAULT_MARKUP_FILTER,
  type DocumentComment,
  type DocumentRevision,
  extractMentions,
  MARKUP_MODES,
  type MarkupFilter,
  normalizeComment,
  normalizeProofingOptions,
  normalizeProtect,
  PROTECT_MODES,
  type ProofingOptions,
  type ProtectSettings,
  reviewingSummary,
  revisionOutcome,
  thesaurusLookup,
  visibleRevisions,
  wordCountStats,
} from '@/lib/document/review';

export const TRACK_CHANGES_KEY = 'dockflow-document-track-changes';
export const REVIEW_AUTHOR_KEY = 'dockflow-document-review-author';

interface MarkedRange {
  from: number;
  to: number;
  text: string;
  attrs: Record<string, unknown>;
}

function collectMarks(editor: Editor, markName: string): MarkedRange[] {
  const ranges: MarkedRange[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return true;
    const mark = node.marks.find((m) => m.type.name === markName);
    if (mark) {
      const existing = ranges.find((r) => r.attrs.id === mark.attrs.id && r.to === pos);
      if (existing) {
        existing.to = pos + node.nodeSize;
        existing.text += node.text ?? '';
      } else {
        ranges.push({
          from: pos,
          to: pos + node.nodeSize,
          text: node.text ?? '',
          attrs: { ...mark.attrs },
        });
      }
    }
    return true;
  });
  return ranges;
}

function paragraphsOf(editor: Editor): string[] {
  const out: string[] = [];
  editor.state.doc.descendants((node) => {
    if (node.isTextblock) {
      out.push(node.textContent);
      return false;
    }
    return true;
  });
  return out;
}

const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/**
 * Review bar (Word §9): word count, thesaurus, threaded comments, tracked
 * changes with reviewing pane, compare, protect and proofing dictionaries.
 */
export function DocumentReviewBar({
  editor,
  initialTab = 'comments',
  onClose,
}: {
  editor: Editor;
  initialTab?: 'comments' | 'tracking' | 'thesaurus' | 'word-count';
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState(initialTab);
  const [version, setVersion] = useState(0);
  const [author, setAuthor] = useState(() => localStorage.getItem(REVIEW_AUTHOR_KEY) ?? 'Patrik');
  const [tracking, setTracking] = useState(() => localStorage.getItem(TRACK_CHANGES_KEY) === '1');
  const [draft, setDraft] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [currentComment, setCurrentComment] = useState(-1);
  const [filter, setFilter] = useState<MarkupFilter>(DEFAULT_MARKUP_FILTER);
  const [compareText, setCompareText] = useState('');
  const [compareResult, setCompareResult] = useState<DocumentRevision[]>([]);
  const [protect, setProtect] = useState<ProtectSettings>(() =>
    normalizeProtect(JSON.parse(localStorage.getItem('dockflow-document-protect') ?? '{}')),
  );
  const [proofing, setProofing] = useState<ProofingOptions>(() =>
    normalizeProofingOptions(
      JSON.parse(localStorage.getItem('dockflow-document-proofing') ?? '{}'),
    ),
  );
  const [dictWord, setDictWord] = useState('');
  const [includeFootnotes, setIncludeFootnotes] = useState(false);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    editor.on('update', bump);
    return () => {
      editor.off('update', bump);
    };
  }, [editor]);

  const commentRanges = useMemo(
    () => (version >= 0 ? collectMarks(editor, 'comment') : []),
    [editor, version],
  );
  const revisionRanges = useMemo(
    () => (version >= 0 ? collectMarks(editor, 'revision') : []),
    [editor, version],
  );
  const comments: DocumentComment[] = commentRanges.map((range) =>
    normalizeComment({
      ...range.attrs,
      quote: range.text,
      replies: JSON.parse(String(range.attrs.thread ?? '[]')),
      likedBy: JSON.parse(String(range.attrs.likedBy ?? '[]')),
    }),
  );
  const revisions: DocumentRevision[] = revisionRanges.map((range) => ({
    id: String(range.attrs.id),
    kind: (range.attrs.kind as DocumentRevision['kind']) ?? 'insert',
    author: String(range.attrs.author ?? ''),
    createdAt: Number(range.attrs.createdAt ?? 0),
    text: range.text,
    detail: String(range.attrs.detail ?? ''),
  }));
  const summary = reviewingSummary(revisions, comments);
  const stats = wordCountStats(paragraphsOf(editor), { includeFootnotes });
  const selectionText = editor.state.doc.textBetween(
    editor.state.selection.from,
    editor.state.selection.to,
    ' ',
  );
  const thesaurus = thesaurusLookup(selectionText.trim().split(/\s+/)[0] ?? '');

  const updateComment = useCallback(
    (range: MarkedRange, patch: Record<string, unknown>) => {
      editor
        .chain()
        .focus()
        .setTextSelection({ from: range.from, to: range.to })
        .setMark('comment', { ...range.attrs, ...patch })
        .run();
    },
    [editor],
  );

  const addComment = () => {
    const { from, to } = editor.state.selection;
    if (!draft.trim()) return;
    const range =
      from === to ? { from, to: Math.min(from + 1, editor.state.doc.content.size) } : { from, to };
    editor
      .chain()
      .focus()
      .setTextSelection(range)
      .setMark('comment', {
        id: uid('comment'),
        author,
        body: draft.trim(),
        createdAt: Date.now(),
        resolved: false,
        thread: '[]',
        likedBy: '[]',
      })
      .run();
    setDraft('');
  };

  const goComment = (direction: 1 | -1) => {
    const index = adjacentCommentIndex(comments, currentComment, direction);
    setCurrentComment(index);
    const range = commentRanges[index];
    if (range)
      editor
        .chain()
        .focus()
        .setTextSelection({ from: range.from, to: range.to })
        .scrollIntoView()
        .run();
  };

  const settleRevision = (range: MarkedRange, action: 'accept' | 'reject') => {
    const revision = revisions.find((r) => r.id === range.attrs.id);
    if (!revision) return;
    const outcome = revisionOutcome(revision, action);
    const chain = editor.chain().focus().setTextSelection({ from: range.from, to: range.to });
    if (outcome === 'remove-text') chain.deleteSelection().run();
    else chain.unsetMark('revision').run();
  };

  const settleAll = (action: 'accept' | 'reject') => {
    // Reverse order keeps earlier ranges valid while editing.
    for (const range of [...revisionRanges].reverse()) settleRevision(range, action);
  };

  const toggleTracking = (on: boolean) => {
    setTracking(on);
    localStorage.setItem(TRACK_CHANGES_KEY, on ? '1' : '0');
    localStorage.setItem(REVIEW_AUTHOR_KEY, author);
  };

  const saveProtect = (next: ProtectSettings) => {
    setProtect(next);
    localStorage.setItem('dockflow-document-protect', JSON.stringify(next));
  };
  const saveProofing = (next: ProofingOptions) => {
    setProofing(next);
    localStorage.setItem('dockflow-document-proofing', JSON.stringify(next));
  };

  const tabs = [
    ['comments', t('document.reviewComments', 'Comments')],
    ['tracking', t('document.reviewTracking', 'Tracking')],
    ['thesaurus', t('document.reviewThesaurus', 'Thesaurus')],
    ['word-count', t('document.wordCountTitle', 'Word count')],
  ] as const;

  return (
    <div className="flex max-h-80 shrink-0 flex-col gap-2 overflow-auto border-b border-border bg-(--shell-background) px-2 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{t('document.review', 'Review')}</span>
        {tabs.map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? 'secondary' : 'ghost'}
            className="h-7 text-xs"
            onClick={() => setTab(id)}
          >
            {label}
          </Button>
        ))}
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={tracking}
            onChange={(e) => toggleTracking(e.target.checked)}
          />
          {t('document.reviewTrackChanges', 'Track changes')}
        </label>
        <Input
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          aria-label={t('document.reviewAuthor', 'Author')}
          className="h-7 w-28 text-xs"
        />
        <span className="flex-1" />
        <Button size="sm" variant="ghost" className="h-7 px-1" onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} size={14} />
        </Button>
      </div>

      {tab === 'word-count' ? (
        <div className="flex flex-wrap items-center gap-3">
          <span>
            {t('document.pages', 'Pages')}: {stats.pages}
          </span>
          <span>
            {t('document.words', 'Words')}: {stats.words}
          </span>
          <span>
            {t('document.charactersWithSpaces', 'Characters (with spaces)')}: {stats.characters}
          </span>
          <span>
            {t('document.charactersNoSpaces', 'Characters (no spaces)')}: {stats.charactersNoSpaces}
          </span>
          <span>
            {t('document.paragraphs', 'Paragraphs')}: {stats.paragraphs}
          </span>
          <span>
            {t('document.lines', 'Lines')}: {stats.lines}
          </span>
          <span>
            {t('document.reviewSentences', 'Sentences')}: {stats.sentences}
          </span>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={includeFootnotes}
              onChange={(e) => setIncludeFootnotes(e.target.checked)}
            />
            {t('document.reviewIncludeFootnotes', 'Include footnotes/endnotes')}
          </label>
        </div>
      ) : null}

      {tab === 'thesaurus' ? (
        <div className="flex flex-col gap-1">
          <span className="font-medium">
            {thesaurus.word || t('document.reviewSelectWord', 'Select a word')}
          </span>
          <span>
            {t('document.reviewSynonyms', 'Synonyms')}:{' '}
            {thesaurus.synonyms.map((word) => (
              <button
                key={word}
                type="button"
                className="mr-1 underline"
                onClick={() => editor.chain().focus().insertContent(word).run()}
              >
                {word}
              </button>
            ))}
            {thesaurus.synonyms.length === 0 ? '—' : null}
          </span>
          <span>
            {t('document.reviewAntonyms', 'Antonyms')}: {thesaurus.antonyms.join(', ') || '—'}
          </span>
        </div>
      ) : null}

      {tab === 'comments' ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('document.reviewNewComment', 'New comment on selection…')}
              className="h-7 w-72 text-xs"
            />
            <Button size="sm" className="h-7 text-xs" onClick={addComment}>
              {t('document.reviewAddComment', 'Add comment')}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => goComment(-1)}>
              {t('document.reviewPrevious', 'Previous')}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => goComment(1)}>
              {t('document.reviewNext', 'Next')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => {
                for (const range of [...commentRanges].reverse())
                  if (range.attrs.resolved)
                    editor
                      .chain()
                      .setTextSelection({ from: range.from, to: range.to })
                      .unsetMark('comment')
                      .run();
              }}
            >
              {t('document.reviewDeleteResolved', 'Delete resolved')}
            </Button>
          </div>
          {comments.map((comment, index) => {
            const range = commentRanges[index];
            const mentions = extractMentions(comment.body);
            return (
              <div key={comment.id} className="rounded border border-border p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{comment.author}</strong>
                  <span className="text-muted-foreground">
                    {new Date(comment.createdAt).toLocaleString()}
                  </span>
                  {comment.resolved ? (
                    <span>{t('document.reviewResolved', 'Resolved')}</span>
                  ) : null}
                  <span className="flex-1" />
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 text-xs"
                    onClick={() => range && updateComment(range, { resolved: !comment.resolved })}
                  >
                    {comment.resolved
                      ? t('document.reviewReopen', 'Reopen')
                      : t('document.reviewResolve', 'Resolve')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 text-xs"
                    onClick={() =>
                      range &&
                      updateComment(range, {
                        likedBy: JSON.stringify(
                          comment.likedBy.includes(author)
                            ? comment.likedBy.filter((a) => a !== author)
                            : [...comment.likedBy, author],
                        ),
                      })
                    }
                  >
                    ♥ {comment.likedBy.length}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 text-xs"
                    onClick={() =>
                      range &&
                      editor
                        .chain()
                        .setTextSelection({ from: range.from, to: range.to })
                        .unsetMark('comment')
                        .run()
                    }
                  >
                    {t('document.reviewDelete', 'Delete')}
                  </Button>
                </div>
                <p>
                  “{comment.quote}” — {comment.body}
                </p>
                {mentions.length ? <p>@{mentions.join(' @')}</p> : null}
                {comment.replies.map((reply) => (
                  <p key={`${reply.createdAt}-${reply.author}-${reply.body}`} className="pl-3">
                    <strong>{reply.author}</strong>: {reply.body}
                  </p>
                ))}
                <div className="flex gap-2 pt-1">
                  <Input
                    value={replyDrafts[comment.id] ?? ''}
                    onChange={(e) =>
                      setReplyDrafts({ ...replyDrafts, [comment.id]: e.target.value })
                    }
                    placeholder={t('document.reviewReply', 'Reply…')}
                    className="h-7 w-56 text-xs"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={() => {
                      const body = (replyDrafts[comment.id] ?? '').trim();
                      if (!body || !range) return;
                      updateComment(range, {
                        thread: JSON.stringify([
                          ...comment.replies,
                          { author, body, createdAt: Date.now(), likedBy: [] },
                        ]),
                      });
                      setReplyDrafts({ ...replyDrafts, [comment.id]: '' });
                    }}
                  >
                    {t('document.reviewReply', 'Reply')}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {tab === 'tracking' ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filter.mode}
              onChange={(e) =>
                setFilter({ ...filter, mode: e.target.value as MarkupFilter['mode'] })
              }
              aria-label={t('document.reviewMarkupMode', 'Markup display')}
              className="h-7 rounded border border-border bg-transparent px-1"
            >
              {MARKUP_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`document.reviewMarkup.${mode}`, mode)}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={filter.showComments}
                onChange={(e) => setFilter({ ...filter, showComments: e.target.checked })}
              />
              {t('document.reviewComments', 'Comments')}
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={filter.showFormatting}
                onChange={(e) => setFilter({ ...filter, showFormatting: e.target.checked })}
              />
              {t('document.reviewFormatting', 'Formatting')}
            </label>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => settleAll('accept')}
            >
              {t('document.reviewAcceptAll', 'Accept all')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => settleAll('reject')}
            >
              {t('document.reviewRejectAll', 'Reject all')}
            </Button>
            <span>
              {t('document.reviewSummary', {
                total: summary.total,
                comments: summary.unresolvedComments,
                defaultValue: `${summary.total} revisions · ${summary.unresolvedComments} open comments`,
              })}
            </span>
          </div>
          {visibleRevisions(revisions, filter).map((revision) => {
            const range = revisionRanges.find((r) => r.attrs.id === revision.id);
            return (
              <div
                key={revision.id}
                className="flex flex-wrap items-center gap-2 rounded border border-border p-2"
              >
                <strong>{revision.kind}</strong>
                <span>{revision.author}</span>
                <span className="text-muted-foreground">
                  {new Date(revision.createdAt).toLocaleString()}
                </span>
                <span>“{revision.text}”</span>
                <span className="flex-1" />
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 text-xs"
                  onClick={() => range && settleRevision(range, 'accept')}
                >
                  {t('document.reviewAccept', 'Accept')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 text-xs"
                  onClick={() => range && settleRevision(range, 'reject')}
                >
                  {t('document.reviewReject', 'Reject')}
                </Button>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={compareText}
              onChange={(e) => setCompareText(e.target.value)}
              placeholder={t('document.reviewComparePlaceholder', 'Paste revised text to compare…')}
              className="h-7 w-72 text-xs"
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() =>
                setCompareResult(
                  compareDocuments(paragraphsOf(editor).join('\n'), compareText, { author }),
                )
              }
            >
              {t('document.reviewCompare', 'Compare')}
            </Button>
            <span>
              {compareResult.map((r) => `${r.kind === 'insert' ? '+' : '−'}${r.text}`).join(' ')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span>{t('document.reviewProtect', 'Restrict editing')}</span>
            <select
              value={protect.mode}
              onChange={(e) =>
                saveProtect({ ...protect, mode: e.target.value as ProtectSettings['mode'] })
              }
              aria-label={t('document.reviewProtect', 'Restrict editing')}
              className="h-7 rounded border border-border bg-transparent px-1"
            >
              {PROTECT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`document.reviewProtectMode.${mode}`, mode)}
                </option>
              ))}
            </select>
            <Input
              value={dictWord}
              onChange={(e) => setDictWord(e.target.value)}
              placeholder={t('document.reviewDictionaryWord', 'Dictionary word…')}
              className="h-7 w-40 text-xs"
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => {
                const word = dictWord.trim().toLowerCase();
                if (word)
                  saveProofing({
                    ...proofing,
                    customWords: [...new Set([...proofing.customWords, word])],
                  });
                setDictWord('');
              }}
            >
              {t('document.reviewAddToDictionary', 'Add to dictionary')}
            </Button>
            <span>{proofing.customWords.join(', ')}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
