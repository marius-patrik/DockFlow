import { describe, expect, test } from 'bun:test';
import { blankWorkbook, sheetChartSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { addComment } from '../../../packages/server/src/add-comment';
import { addNote } from '../../../packages/server/src/add-note';
import { commentNavigation } from '../../../packages/server/src/comment-navigation';
import { convertNotesToComments } from '../../../packages/server/src/convert-notes-to-comments';
import { editNote } from '../../../packages/server/src/edit-note';
import { parseMentions } from '../../../packages/server/src/parse-mentions';
import { replyComment } from '../../../packages/server/src/reply-comment';
import { reviewAccessibility } from '../../../packages/server/src/review-accessibility';
import { setChartAltText } from '../../../packages/server/src/set-chart-alt-text';
import { setCommentResolved } from '../../../packages/server/src/set-comment-resolved';
import { workbookStatistics } from '../../../packages/server/src/sheet-review-workbook-statistics';
import { sortedComments } from '../../../packages/server/src/sorted-comments';

describe('sheet review (slice 22)', () => {
  test('threaded comment lifecycle with mentions and resolve/reopen on reply', () => {
    const wb = blankWorkbook('Review');
    const { comment } = addComment(wb, {
      sheetId: 'sheet-1',
      ref: 'b2',
      author: 'Alex',
      text: 'Check this @teammate@example.com and @username',
    });
    expect(comment.ref).toBe('B2');
    expect(comment.messages[0]!.mentions).toEqual(['teammate@example.com', 'username']);
    setCommentResolved(wb, { id: comment.id, resolved: true });
    expect(wb.comments[0]!.resolved).toBe(true);
    replyComment(wb, { id: comment.id, author: 'Sam', text: 'Fixed' });
    expect(wb.comments[0]!.resolved).toBe(false);
    expect(wb.comments[0]!.messages).toHaveLength(2);
    expect(parseMentions('no mentions')).toEqual([]);
  });

  test('mentions ignore email addresses and trailing sentence punctuation', () => {
    expect(parseMentions('hi @username. mail foo@bar.com cc (@teammate@example.com),')).toEqual([
      'username',
      'teammate@example.com',
    ]);
    expect(parseMentions('@username+tag and @username+tag again')).toEqual(['username+tag']);
  });

  test('previous/next navigation wraps in reading order', () => {
    const wb = blankWorkbook('Review');
    const a = addComment(wb, { sheetId: 'sheet-1', ref: 'A5', author: 'P', text: 'a' }).comment;
    const b = addComment(wb, { sheetId: 'sheet-1', ref: 'A1', author: 'P', text: 'b' }).comment;
    expect(commentNavigation(wb, { direction: 'next' }).comment?.id).toBe(b.id);
    expect(commentNavigation(wb, { currentId: b.id, direction: 'next' }).comment?.id).toBe(a.id);
    expect(commentNavigation(wb, { currentId: a.id, direction: 'next' }).comment?.id).toBe(b.id);
    expect(commentNavigation(wb, { currentId: b.id, direction: 'previous' }).comment?.id).toBe(
      a.id,
    );
  });

  test('notes convert to comments, one or all', () => {
    const wb = blankWorkbook('Review');
    const note = addNote(wb, { sheetId: 'sheet-1', ref: 'C3', author: 'P', text: 'legacy' }).note;
    addNote(wb, { sheetId: 'sheet-1', ref: 'D4', author: 'P', text: 'other' });
    expect(convertNotesToComments(wb, { id: note.id }).converted).toBe(1);
    expect(wb.notes).toHaveLength(1);
    expect(wb.comments[0]!.messages[0]!.text).toBe('legacy');
    expect(convertNotesToComments(wb, {}).converted).toBe(1);
    expect(wb.notes).toHaveLength(0);
  });

  test('converting notes is atomic when a note points at a deleted sheet', () => {
    const wb = blankWorkbook('Review');
    addNote(wb, { sheetId: 'sheet-1', ref: 'C3', author: 'P', text: 'legacy' });
    wb.notes.push({
      id: 'orphan',
      sheetId: 'gone',
      ref: 'D4',
      author: 'P',
      text: 'orphan',
      visible: false,
      width: 192,
      height: 72,
    });
    expect(() => convertNotesToComments(wb, {})).toThrow('Unknown sheet gone');
    expect(wb.comments).toHaveLength(0);
    expect(wb.notes).toHaveLength(2);
  });

  test('workbook statistics count cells, formulas, objects', () => {
    const wb = blankWorkbook('Review');
    wb.sheets['sheet-1']!.cellData = {
      '0': { '0': { v: 'hello world' }, '1': { v: 42 }, '2': { v: '#DIV/0!' } },
      '1': { '0': { f: '=SUM(B1:B2)', v: 42 }, '1': { v: true } },
    };
    addComment(wb, { sheetId: 'sheet-1', ref: 'A1', author: 'P', text: 'hi' });
    const stats = workbookStatistics(wb);
    expect(stats.sheets).toBe(1);
    expect(stats.cellsWithData).toBe(5);
    expect(stats.formulas).toBe(1);
    expect(stats.numbers).toBe(2);
    expect(stats.errors).toBe(1);
    expect(stats.words).toBe(3);
    expect(stats.comments).toBe(1);
    expect(stats.unresolvedComments).toBe(1);
  });

  test('accessibility flags chart without alt text until set', () => {
    const wb = blankWorkbook('Review');
    wb.sheets['sheet-1']!.charts = [
      sheetChartSchema.parse({
        id: 'c1',
        name: 'Sales chart',
        type: 'line',
        title: 'Sales',
        series: [{ name: 'Sales', valuesRef: 'B2:B5' }],
      }),
    ];
    const before = reviewAccessibility(wb);
    expect(before.findings.some((f) => f.kind === 'chart-missing-alt-text')).toBe(true);
    expect(before.readingOrder).toEqual(['Sheet1']);
    setChartAltText(wb, { sheetId: 'sheet-1', chartId: 'c1', altText: '   ' });
    expect(wb.sheets['sheet-1']!.charts[0]!.altText).toBeUndefined();
    expect(reviewAccessibility(wb).findings.some((f) => f.kind === 'chart-missing-alt-text')).toBe(
      true,
    );
    setChartAltText(wb, { sheetId: 'sheet-1', chartId: 'c1', altText: '  Sales rising  ' });
    expect(wb.sheets['sheet-1']!.charts[0]!.altText).toBe('Sales rising');
    const after = reviewAccessibility(wb);
    expect(after.findings.some((f) => f.kind === 'chart-missing-alt-text')).toBe(false);
  });

  test('mentions ignore plain emails and trailing sentence punctuation', () => {
    expect(parseMentions('mail bob@example.com, ask @username.')).toEqual(['username']);
    expect(parseMentions('@teammate@example.com hi @username,')).toEqual([
      'teammate@example.com',
      'username',
    ]);
    expect(parseMentions('@username @username')).toEqual(['username']);
  });

  test('whitespace-only chart alt text still flags, and is stored trimmed', () => {
    const wb = blankWorkbook('Review');
    wb.sheets['sheet-1']!.charts = [
      sheetChartSchema.parse({
        id: 'c1',
        name: 'Sales chart',
        type: 'line',
        title: 'Sales',
        altText: '   ',
        series: [{ name: 'Sales', valuesRef: 'B2:B5' }],
      }),
    ];
    expect(reviewAccessibility(wb).findings.some((f) => f.kind === 'chart-missing-alt-text')).toBe(
      true,
    );
    setChartAltText(wb, { sheetId: 'sheet-1', chartId: 'c1', altText: '  Sales rising  ' });
    expect(wb.sheets['sheet-1']!.charts[0]!.altText).toBe('Sales rising');
    setChartAltText(wb, { sheetId: 'sheet-1', chartId: 'c1', altText: '   ' });
    expect(wb.sheets['sheet-1']!.charts[0]!.altText).toBeUndefined();
  });

  test('statistics ignore cleared empty-string cells but count formulas', () => {
    const wb = blankWorkbook('Review');
    wb.sheets['sheet-1']!.cellData = {
      '0': { '0': { v: '' }, '1': { v: 'kept' } },
      '1': { '0': { f: '=""', v: '' } },
    };
    const stats = workbookStatistics(wb);
    expect(stats.cellsWithData).toBe(2);
    expect(stats.formulas).toBe(1);
    expect(stats.words).toBe(1);
  });

  test('note size edits clamp to procedure bounds and ignore non-finite', () => {
    const wb = blankWorkbook('Review');
    const note = addNote(wb, { sheetId: 'sheet-1', ref: ' c3 ', author: ' P ', text: ' x ' }).note;
    expect(note.ref).toBe('C3');
    expect(note.author).toBe('P');
    editNote(wb, { id: note.id, width: 1, height: 99999 });
    expect(wb.notes[0]!.width).toBe(40);
    expect(wb.notes[0]!.height).toBe(2000);
    editNote(wb, { id: note.id, width: Number.NaN, height: Number.POSITIVE_INFINITY });
    expect(wb.notes[0]!.width).toBe(40);
    expect(wb.notes[0]!.height).toBe(2000);
  });

  test('comments on unknown sheets sort after known sheets, same cell stable', () => {
    const wb = blankWorkbook('Review');
    const known = addComment(wb, { sheetId: 'sheet-1', ref: 'A1', author: 'P', text: 'a' }).comment;
    const sameCell = addComment(wb, {
      sheetId: 'sheet-1',
      ref: 'A1',
      author: 'P',
      text: 'b',
    }).comment;
    wb.comments.push({ ...known, id: 'orphan', sheetId: 'gone', ref: 'A1' });
    expect(sortedComments(wb).map((c) => c.id)).toEqual([known.id, sameCell.id, 'orphan']);
  });
});
