import { describe, expect, test } from 'bun:test';
import { adjacentCommentIndex } from '../../../packages/client/src/lib/document/adjacent-comment-index';
import { applyCommentOp } from '../../../packages/client/src/lib/document/apply-comment-op';
import { canEdit } from '../../../packages/client/src/lib/document/can-edit';
import { combineRevisions } from '../../../packages/client/src/lib/document/combine-revisions';
import { compareDocuments } from '../../../packages/client/src/lib/document/compare-documents';
import { excludedWordHits } from '../../../packages/client/src/lib/document/excluded-word-hits';
import { extractMentions } from '../../../packages/client/src/lib/document/extract-mentions';
import { filterProofingIssues } from '../../../packages/client/src/lib/document/filter-proofing-issues';
import { normalizeComment } from '../../../packages/client/src/lib/document/normalize-comment';
import { normalizeProofingOptions } from '../../../packages/client/src/lib/document/normalize-proofing-options';
import { normalizeProtect } from '../../../packages/client/src/lib/document/normalize-protect';
import { normalizeRevision } from '../../../packages/client/src/lib/document/normalize-revision';
import { DEFAULT_MARKUP_FILTER } from '../../../packages/client/src/lib/document/review';
import { reviewingSummary } from '../../../packages/client/src/lib/document/reviewing-summary';
import { revisionOutcome } from '../../../packages/client/src/lib/document/revision-outcome';
import { thesaurusLookup } from '../../../packages/client/src/lib/document/thesaurus-lookup';
import { visibleRevisions } from '../../../packages/client/src/lib/document/visible-revisions';
import { wordCountStats } from '../../../packages/client/src/lib/document/word-count-stats';

describe('document review', () => {
  test('word count stats with footnotes toggle', () => {
    const stats = wordCountStats(['Hello world. Again!', 'Second para'], {
      footnoteParagraphs: ['note text'],
      includeFootnotes: true,
    });
    expect(stats.words).toBe(7);
    expect(stats.paragraphs).toBe(3);
    expect(stats.sentences).toBe(2);
    expect(stats.charactersNoSpaces).toBeLessThan(stats.characters);
    expect(wordCountStats(['a b']).pages).toBe(1);
    expect(wordCountStats([]).words).toBe(0);
  });

  test('thesaurus synonyms, antonyms, reverse lookup', () => {
    expect(thesaurusLookup('big').synonyms).toContain('large');
    expect(thesaurusLookup('big').antonyms).toContain('small');
    expect(thesaurusLookup('large').synonyms).toContain('big');
    expect(thesaurusLookup('zzzz').found).toBe(false);
  });

  test('comment ops: add reply resolve like delete', () => {
    let comments = applyCommentOp([], {
      kind: 'add',
      comment: { id: 'c1', author: 'A', body: 'hi @username', createdAt: 1 },
    });
    comments = applyCommentOp(comments, {
      kind: 'reply',
      id: 'c1',
      reply: { author: 'B', body: 'ok', createdAt: 2 },
    });
    comments = applyCommentOp(comments, { kind: 'resolve', id: 'c1', resolved: true });
    comments = applyCommentOp(comments, { kind: 'like', id: 'c1', author: 'B' });
    expect(comments[0]!.replies).toHaveLength(1);
    expect(comments[0]!.resolved).toBe(true);
    expect(comments[0]!.likedBy).toEqual(['B']);
    expect(extractMentions(comments[0]!.body)).toEqual(['username']);
    expect(applyCommentOp(comments, { kind: 'delete-resolved' })).toHaveLength(0);
    expect(normalizeComment({}).author).toBe('Anonymous');
    expect(adjacentCommentIndex(comments, -1, 1)).toBe(0);
    expect(adjacentCommentIndex(comments, 0, 1)).toBe(0);
    expect(adjacentCommentIndex([], 0, 1)).toBe(-1);
  });

  test('revision outcomes and markup filters', () => {
    const ins = normalizeRevision({ kind: 'insert', author: 'A', text: 'x' });
    const del = normalizeRevision({ kind: 'delete', author: 'B', text: 'y' });
    const fmt = normalizeRevision({ kind: 'format', author: 'A', text: 'z' });
    expect(revisionOutcome(ins, 'accept')).toBe('keep-text');
    expect(revisionOutcome(ins, 'reject')).toBe('remove-text');
    expect(revisionOutcome(del, 'accept')).toBe('remove-text');
    expect(revisionOutcome(del, 'reject')).toBe('keep-text');
    expect(revisionOutcome(fmt, 'reject')).toBe('keep-text');
    expect(visibleRevisions([ins, del, fmt], DEFAULT_MARKUP_FILTER)).toHaveLength(3);
    expect(
      visibleRevisions([ins, del, fmt], { ...DEFAULT_MARKUP_FILTER, mode: 'none' }),
    ).toHaveLength(0);
    expect(
      visibleRevisions([ins, del, fmt], { ...DEFAULT_MARKUP_FILTER, authors: ['A'] }),
    ).toHaveLength(2);
    const summary = reviewingSummary([ins, del], [normalizeComment({ id: 'c' })]);
    expect(summary.insertions).toBe(1);
    expect(summary.unresolvedComments).toBe(1);
  });

  test('compare produces insert/delete revisions; combine dedupes', () => {
    const revs = compareDocuments('the quick brown fox', 'the slow brown fox jumps', {
      author: 'A',
    });
    expect(revs.some((r) => r.kind === 'delete' && r.text.includes('quick'))).toBe(true);
    expect(revs.some((r) => r.kind === 'insert' && r.text.includes('slow'))).toBe(true);
    expect(compareDocuments('same', 'same')).toHaveLength(0);
    expect(compareDocuments('Hello', 'hello', { ignoreCase: true })).toHaveLength(0);
    const combined = combineRevisions([revs, revs]);
    expect(combined).toHaveLength(revs.length);
  });

  test('proofing dictionaries filter issues; exclude hits', () => {
    const options = normalizeProofingOptions({
      customWords: ['Dockflow'],
      excludeWords: ['utilize'],
      ignoreAll: ['teh'],
      ignoreUppercase: true,
    });
    const issues = [
      { id: '1', category: 'spelling', excerpt: 'dockflow' },
      { id: '2', category: 'spelling', excerpt: 'teh' },
      { id: '3', category: 'spelling', excerpt: 'NASA' },
      { id: '4', category: 'spelling', excerpt: 'wrogn' },
    ];
    expect(filterProofingIssues(issues, options).map((i) => i.id)).toEqual(['4']);
    expect(excludedWordHits('please utilize this', options)).toEqual(['utilize']);
  });

  test('protect modes gate actions, editable ranges and styles pass', () => {
    const settings = normalizeProtect({
      mode: 'comments',
      allowedStyles: ['Heading1'],
      editableRanges: [{ from: 10, to: 20, who: 'Alex' }],
    });
    expect(canEdit(settings, 'edit').allowed).toBe(false);
    expect(canEdit(settings, 'comment').allowed).toBe(true);
    expect(canEdit(settings, 'edit', { pos: 15, author: 'Alex' }).allowed).toBe(true);
    expect(canEdit(settings, 'edit', { pos: 15, author: 'Other' }).allowed).toBe(false);
    expect(canEdit(settings, 'format', { styleId: 'Heading1' }).allowed).toBe(true);
    expect(canEdit(normalizeProtect({}), 'edit').allowed).toBe(true);
    expect(normalizeProtect({ mode: 'junk' }).mode).toBe('none');
  });
});
