/** Extracted from ../DocumentReviewBar.tsx (ratchet split): document review comments, tracking and proofing hook. Behavior preserved verbatim. */
import type { Editor } from '@tiptap/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { adjacentCommentIndex } from '@/lib/document/adjacent-comment-index';
import { adjacentRevisionIndex } from '@/lib/document/adjacent-revision-index';
import { applyProofingAction } from '@/lib/document/apply-proofing-action';
import { normalizeComment } from '@/lib/document/normalize-comment';
import { normalizeProofingOptions } from '@/lib/document/normalize-proofing-options';
import { normalizeProofingSession } from '@/lib/document/normalize-proofing-session';
import { normalizeProtect } from '@/lib/document/normalize-protect';
import { normalizeProtectionSession } from '@/lib/document/normalize-protection-session';
import { normalizeTrackDisplay } from '@/lib/document/normalize-track-display';
import type { ProofingIssue } from '@/lib/document/proofing';
import {
  DEFAULT_MARKUP_FILTER,
  type DocumentComment,
  type DocumentRevision,
  type MarkupFilter,
  type ProofingOptions,
  type ProtectSettings,
} from '@/lib/document/review';
import type {
  ProofingAction,
  ProofingSessionOptions,
  ProtectionSession,
  TrackChangesDisplay,
} from '@/lib/document/review-session';
import { reviewingSummary } from '@/lib/document/reviewing-summary';
import { revisionOutcome } from '@/lib/document/revision-outcome';
import { runProofingCheck } from '@/lib/document/run-proofing-check';
import { thesaurusLookup } from '@/lib/document/thesaurus-lookup';
import { wordCountStats } from '@/lib/document/word-count-stats';

export const TRACK_CHANGES_KEY = 'dockflow-document-track-changes';
export const REVIEW_AUTHOR_KEY = 'dockflow-document-review-author';
export interface MarkedRange {
  from: number;
  to: number;
  text: string;
  attrs: Record<string, unknown>;
}
export function collectMarks(editor: Editor, markName: string): MarkedRange[] {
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
export function paragraphsOf(editor: Editor): string[] {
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
export const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function useDocumentReviewBar({
  editor,
  initialTab = 'comments',
  onClose,
}: {
  editor: Editor;
  initialTab?: 'comments' | 'tracking' | 'thesaurus' | 'word-count' | 'proofing';
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState(initialTab);
  const [version, setVersion] = useState(0);
  const [author, setAuthor] = useState(() => readScopedMirror(REVIEW_AUTHOR_KEY) ?? '');
  const [tracking, setTracking] = useState(() => readScopedMirror(TRACK_CHANGES_KEY) === '1');
  const [draft, setDraft] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [currentComment, setCurrentComment] = useState(-1);
  const [filter, setFilter] = useState<MarkupFilter>(DEFAULT_MARKUP_FILTER);
  const [compareText, setCompareText] = useState('');
  const [compareResult, setCompareResult] = useState<DocumentRevision[]>([]);
  const [protect, setProtect] = useState<ProtectSettings>(() =>
    normalizeProtect(JSON.parse(readScopedMirror('dockflow-document-protect') ?? '{}')),
  );
  const [proofing, setProofing] = useState<ProofingOptions>(() =>
    normalizeProofingOptions(JSON.parse(readScopedMirror('dockflow-document-proofing') ?? '{}')),
  );
  const [dictWord, setDictWord] = useState('');
  const [session, setSession] = useState<ProofingSessionOptions>(() =>
    normalizeProofingSession(JSON.parse(readScopedMirror('dockflow-document-proofing') ?? '{}')),
  );
  const [issues, setIssues] = useState<ProofingIssue[]>([]);
  const [excludeWord, setExcludeWord] = useState('');
  const [translation, setTranslation] = useState('');
  const [currentRevision, setCurrentRevision] = useState(-1);
  const [display, setDisplay] = useState<TrackChangesDisplay>(() =>
    normalizeTrackDisplay(JSON.parse(readScopedMirror('dockflow-document-track-display') ?? '{}')),
  );
  const [protection, setProtection] = useState<ProtectionSession>(() =>
    normalizeProtectionSession(JSON.parse(readScopedMirror('dockflow-document-protect') ?? '{}')),
  );
  const [protectPassword, setProtectPassword] = useState('');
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
    writeScopedMirror(TRACK_CHANGES_KEY, on ? '1' : '0');
    writeScopedMirror(REVIEW_AUTHOR_KEY, author);
  };

  const saveProtect = (next: ProtectSettings) => {
    setProtect(next);
    writeScopedMirror('dockflow-document-protect', JSON.stringify(next));
  };
  const saveProofing = (next: ProofingOptions) => {
    setProofing(next);
    writeScopedMirror('dockflow-document-proofing', JSON.stringify(next));
  };

  const tabs = [
    ['comments', t('document.reviewComments', 'Comments')],
    ['tracking', t('document.reviewTracking', 'Tracking')],
    ['thesaurus', t('document.reviewThesaurus', 'Thesaurus')],
    ['word-count', t('document.wordCountTitle', 'Word count')],
    ['proofing', t('document.reviewProofing', 'Proofing')],
  ] as const;

  const saveSession = (next: ProofingSessionOptions) => {
    setSession(next);
    writeScopedMirror('dockflow-document-proofing', JSON.stringify(next));
  };
  const runCheck = (scope: 'document' | 'selection' | 'recheck') => {
    const paragraphs = paragraphsOf(editor);
    const sel = editor.state.selection;
    let fromParagraph = 0;
    let toParagraph = paragraphs.length - 1;
    if (scope === 'selection') {
      let index = -1;
      editor.state.doc.descendants((node, pos) => {
        if (node.isTextblock) {
          index += 1;
          if (pos <= sel.from) fromParagraph = index;
          if (pos <= sel.to) toParagraph = index;
          return false;
        }
        return true;
      });
    }
    setIssues(
      runProofingCheck(
        paragraphs,
        session,
        scope === 'selection' ? { kind: 'selection', fromParagraph, toParagraph } : { kind: scope },
      ).issues,
    );
  };
  const actOnIssue = (issue: ProofingIssue, action: ProofingAction) => {
    const paragraphs = paragraphsOf(editor);
    const result = applyProofingAction(paragraphs, issue, action, session);
    saveSession(result.options);
    // Apply replacements back-to-front by paragraph text search in doc.
    for (const rep of [...result.replacements].reverse()) {
      const text = paragraphs[rep.paragraph] ?? '';
      const needle = text.slice(rep.start, rep.end);
      let done = false;
      editor.state.doc.descendants((node, pos) => {
        if (done || !node.isText || !node.text?.includes(needle)) return true;
        const at = pos + node.text.indexOf(needle);
        editor
          .chain()
          .focus()
          .setTextSelection({ from: at, to: at + needle.length })
          .insertContent(rep.fix)
          .run();
        done = true;
        return false;
      });
    }
    setIssues((prev) => prev.filter((i) => i.id !== issue.id));
  };
  const goRevision = (direction: 1 | -1) => {
    const index = adjacentRevisionIndex(revisions, currentRevision, direction);
    setCurrentRevision(index);
    const range = revisionRanges[index];
    if (range)
      editor
        .chain()
        .focus()
        .setTextSelection({ from: range.from, to: range.to })
        .scrollIntoView()
        .run();
  };
  const saveProtection = (next: ProtectionSession) => {
    setProtection(next);
    saveProtect(next);
    writeScopedMirror('dockflow-document-protect', JSON.stringify(next));
  };
  return {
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
    editor,
    onClose,
  };
}
