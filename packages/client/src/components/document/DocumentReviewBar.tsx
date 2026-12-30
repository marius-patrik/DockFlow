import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { compareDocuments } from '@/lib/document/compare-documents';
import { detectProofingLanguage } from '@/lib/document/detect-proofing-language';
import { extractMentions } from '@/lib/document/extract-mentions';
import { normalizeReadAloud } from '@/lib/document/normalize-read-aloud';
import {
  MARKUP_MODES,
  type MarkupFilter,
  PROTECT_MODES,
  type ProtectSettings,
} from '@/lib/document/review';
import { PROOFING_LANGUAGES, type ProofingLanguage } from '@/lib/document/review-session';
import { authorColour } from '@/lib/document/review-session-author-colour';
import { settleComparedRevision } from '@/lib/document/settle-compared-revision';
import { splitReadAloudSentences } from '@/lib/document/split-read-aloud-sentences';
import { startProtection } from '@/lib/document/start-protection';
import { stopProtection } from '@/lib/document/stop-protection';
import { translateGlossary } from '@/lib/document/translate-glossary';
import { visibleRevisions } from '@/lib/document/visible-revisions';
import { paragraphsOf, useDocumentReviewBar } from './DocumentReviewBar/use-document-review-bar';

export { REVIEW_AUTHOR_KEY, TRACK_CHANGES_KEY } from './DocumentReviewBar/use-document-review-bar';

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
  initialTab?: 'comments' | 'tracking' | 'thesaurus' | 'word-count' | 'proofing';
  onClose: () => void;
}) {
  const core = useDocumentReviewBar({ editor, initialTab, onClose });
  const {
    t,
    tab,
    setTab,
    author,
    setAuthor,
    tracking,
    draft,
    setDraft,
    replyDrafts,
    setReplyDrafts,
    filter,
    setFilter,
    compareText,
    setCompareText,
    compareResult,
    setCompareResult,
    protect,
    proofing,
    dictWord,
    setDictWord,
    session,
    issues,
    excludeWord,
    setExcludeWord,
    translation,
    setTranslation,
    display,
    setDisplay,
    protection,
    protectPassword,
    setProtectPassword,
    includeFootnotes,
    setIncludeFootnotes,
    commentRanges,
    revisionRanges,
    comments,
    revisions,
    summary,
    stats,
    selectionText,
    thesaurus,
    updateComment,
    addComment,
    goComment,
    settleRevision,
    settleAll,
    toggleTracking,
    saveProtect,
    saveProofing,
    tabs,
    saveSession,
    runCheck,
    actOnIssue,
    goRevision,
    saveProtection,
  } = core;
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
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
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
              <Button
                variant="plain"
                size="none"
                key={word}
                type="button"
                className="me-1 underline"
                onClick={() => editor.chain().focus().insertContent(word).run()}
              >
                {word}
              </Button>
            ))}
            {thesaurus.synonyms.length === 0 ? '—' : null}
          </span>
          <span>
            {t('document.reviewAntonyms', 'Antonyms')}: {thesaurus.antonyms.join(', ') || '—'}
          </span>
        </div>
      ) : null}

      {tab === 'proofing' ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" className="h-7 text-xs" onClick={() => runCheck('document')}>
              {t('document.reviewCheckDocument', 'Check document')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => runCheck('selection')}
            >
              {t('document.reviewCheckSelection', 'Check selection')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => runCheck('recheck')}
            >
              {t('document.reviewRecheck', 'Recheck')}
            </Button>
            <select
              value={session.selectionLanguage}
              aria-label={t('document.reviewLanguage', 'Proofing language')}
              className="h-7 rounded border border-border bg-transparent px-1"
              onChange={(e) =>
                saveSession({ ...session, selectionLanguage: e.target.value as ProofingLanguage })
              }
            >
              <option value="und">
                {detectProofingLanguage(paragraphsOf(editor).join(' ')).language} (auto)
              </option>
              {PROOFING_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            {(
              [
                ['checkAsYouType', 'Check as you type'],
                ['markGrammar', 'Mark grammar'],
                ['frequentlyConfusedWords', 'Confused words'],
                ['ignoreUppercase', 'Ignore uppercase'],
                ['ignoreNumbers', 'Ignore numbers'],
                ['ignoreUrls', 'Ignore URLs'],
                ['flagRepeatedWords', 'Flag repeated'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={session[key]}
                  onChange={(e) => saveSession({ ...session, [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={excludeWord}
              onChange={(e) => setExcludeWord(e.target.value)}
              placeholder={t('document.reviewExcludeWord', 'Exclude word…')}
              className="h-7 w-40 text-xs"
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => {
                const word = excludeWord.trim().toLowerCase();
                if (word)
                  saveSession({
                    ...session,
                    excludeWords: [...new Set([...session.excludeWords, word])],
                  });
                setExcludeWord('');
              }}
            >
              {t('document.reviewAddExclude', 'Add to exclude dictionary')}
            </Button>
            <span>{session.excludeWords.join(', ')}</span>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => {
                const text = selectionText || paragraphsOf(editor).join(' ');
                const readAloud = normalizeReadAloud(
                  JSON.parse(readScopedMirror('dockflow-document-read-aloud') ?? '{}'),
                );
                for (const sentence of splitReadAloudSentences(text)) {
                  const utterance = new SpeechSynthesisUtterance(sentence.text);
                  utterance.rate = readAloud.rate;
                  const voice = window.speechSynthesis
                    ?.getVoices()
                    .find((entry) => entry.name === readAloud.voice);
                  if (voice) utterance.voice = voice;
                  window.speechSynthesis?.speak(utterance);
                }
              }}
            >
              {t('document.reviewReadAloud', 'Read aloud')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => window.speechSynthesis?.cancel()}
            >
              {t('document.reviewStopReading', 'Stop reading')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() =>
                setTranslation(
                  translateGlossary(
                    selectionText || paragraphsOf(editor).join(' '),
                    detectProofingLanguage(selectionText).language,
                    session.selectionLanguage === 'und' ? 'cs' : session.selectionLanguage,
                  ).text,
                )
              }
            >
              {t('document.reviewTranslateSelection', 'Translate selection')}
            </Button>
            {translation ? <span>{translation}</span> : null}
          </div>
          {issues.length === 0 ? (
            <span>{t('document.reviewNoIssues', 'No proofing issues')}</span>
          ) : (
            issues.map((issue) => (
              <div
                key={issue.id}
                className="flex flex-wrap items-center gap-2 rounded border border-border p-2"
              >
                <strong>{issue.category}</strong>
                <span>{issue.message}</span>
                <span className="flex-1" />
                {(
                  ['ignore', 'ignore-all', 'add-to-dictionary', 'change', 'change-all'] as const
                ).map((action) => (
                  <Button
                    key={action}
                    size="sm"
                    variant="ghost"
                    className="h-6 text-xs"
                    onClick={() => actOnIssue(issue, action)}
                  >
                    {action === 'ignore'
                      ? t('document.reviewIgnore', 'Ignore')
                      : action === 'ignore-all'
                        ? t('document.reviewIgnoreAll', 'Ignore all')
                        : action === 'add-to-dictionary'
                          ? t('document.reviewAddToDictionary', 'Add to dictionary')
                          : action === 'change'
                            ? t('document.reviewChange', 'Change')
                            : t('document.reviewChangeAll', 'Change all')}
                  </Button>
                ))}
              </div>
            ))
          )}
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
                    {new Date(comment.createdAt).toLocaleString(getAccountLocale().locale, {
                      timeZone: getAccountLocale().timeZone,
                    })}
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
                    {t('document.reviewDelete', 'Delete comment')}
                  </Button>
                </div>
                <p>
                  “{comment.quote}” — {comment.body}
                </p>
                {mentions.length ? <p>@{mentions.join(' @')}</p> : null}
                {comment.replies.map((reply) => (
                  <p key={`${reply.createdAt}-${reply.author}-${reply.body}`} className="ps-3">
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
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => goRevision(-1)}
            >
              {t('document.reviewPrevChange', 'Previous change')}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => goRevision(1)}>
              {t('document.reviewNextChange', 'Next change')}
            </Button>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={display.balloons}
                onChange={(e) => {
                  const next = { ...display, balloons: e.target.checked };
                  setDisplay(next);
                  writeScopedMirror('dockflow-document-track-display', JSON.stringify(next));
                }}
              />
              {t('document.reviewBalloons', 'Balloons')}
            </label>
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
                <span
                  aria-hidden
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ background: authorColour(revision.author) }}
                />
                <strong>{revision.kind}</strong>
                <span>{revision.author}</span>
                <span className="text-muted-foreground">
                  {new Date(revision.createdAt).toLocaleString(getAccountLocale().locale, {
                    timeZone: getAccountLocale().timeZone,
                  })}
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
            <span className="basis-full">
              {paragraphsOf(editor).join(' ')} → {compareText}
            </span>
            {compareResult.map((r) => (
              <span key={r.id} className="flex items-center gap-1">
                {r.kind === 'insert' ? '+' : '−'}
                {r.text}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 text-xs"
                  onClick={() =>
                    setCompareResult(
                      settleComparedRevision(compareResult, r.id, 'accept').revisions,
                    )
                  }
                >
                  {t('document.reviewAccept', 'Accept')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 text-xs"
                  onClick={() =>
                    setCompareResult(
                      settleComparedRevision(compareResult, r.id, 'reject').revisions,
                    )
                  }
                >
                  {t('document.reviewReject', 'Reject')}
                </Button>
              </span>
            ))}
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
              value={protectPassword}
              type="password"
              onChange={(e) => setProtectPassword(e.target.value)}
              placeholder={t('document.reviewProtectionPassword', 'Protection password…')}
              className="h-7 w-44 text-xs"
            />
            {protection.enforcing ? (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => saveProtection(stopProtection(protection, protectPassword).session)}
              >
                {t('document.reviewStopProtection', 'Stop protection')}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() =>
                  saveProtection(
                    startProtection({ ...protection, mode: protect.mode }, protectPassword),
                  )
                }
              >
                {t('document.reviewStartProtection', 'Start enforcing')}
              </Button>
            )}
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
