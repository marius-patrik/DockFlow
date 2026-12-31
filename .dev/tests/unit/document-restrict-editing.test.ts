import { describe, expect, test } from 'bun:test';
import { canEditRestricted } from '@dockflow/plugin-document/functions/can-edit-restricted';
import { editableRangesFor } from '@dockflow/plugin-document/functions/editable-ranges-for';
import { normalizeRestrictEditing } from '@dockflow/plugin-document/functions/normalize-restrict-editing';
import { restrictEditingSummary } from '@dockflow/plugin-document/functions/restrict-editing-summary';
import { validateRestrictEditing } from '@dockflow/plugin-document/functions/validate-restrict-editing';

const settings = (raw: Record<string, unknown>) => normalizeRestrictEditing(raw);

describe('restrict-editing normalize', () => {
  test('legacy who string and principals list both become exceptions', () => {
    const s = settings({
      mode: 'read-only',
      editableRanges: [
        { from: 10, to: 20, who: 'ada, group:editors' },
        { from: 0, to: 5, principals: ['bob', 'bob', ' group:reviewers '] },
        { from: -3, to: 2.9 },
      ],
      blockedAuthors: ['mallory', 'mallory', ''],
      allowedStyles: ['Heading1', 'Heading1'],
    });
    expect(s.editableRanges).toEqual([
      { from: 0, to: 2, principals: [] },
      { from: 0, to: 5, principals: ['bob', 'group:reviewers'] },
      { from: 10, to: 20, principals: ['ada', 'group:editors'] },
    ]);
    expect(s.blockedAuthors).toEqual(['mallory']);
    expect(s.allowedStyles).toEqual(['Heading1']);
  });
  test('junk resolves to unprotected defaults', () => {
    const s = settings({ mode: 'bogus', editableRanges: 'nope', blockedAuthors: [42] });
    expect(s.mode).toBe('none');
    expect(s.editableRanges).toEqual([]);
    expect(s.blockedAuthors).toEqual([]);
  });
});

describe('restrict-editing decisions', () => {
  const s = settings({
    mode: 'read-only',
    editableRanges: [
      { from: 10, to: 20, principals: ['ada', 'group:editors'] },
      { from: 30, to: 40, principals: [] },
    ],
    blockedAuthors: ['mallory'],
    allowedStyles: ['Quote'],
  });
  test('named user and group members edit inside their range only', () => {
    expect(canEditRestricted(s, 'edit', { pos: 15, author: 'ada' })).toEqual({
      allowed: true,
      reason: 'editable-range',
    });
    const groupEdit = canEditRestricted(s, 'edit', { pos: 15, author: 'cy', groups: ['editors'] });
    expect(groupEdit.allowed).toBe(true);
    expect(canEditRestricted(s, 'edit', { pos: 15, author: 'cy' }).allowed).toBe(false);
    expect(canEditRestricted(s, 'edit', { pos: 25, author: 'ada' }).allowed).toBe(false);
  });
  test('open range is everyone; fill-form is not granted by a range', () => {
    expect(canEditRestricted(s, 'edit', { pos: 35, author: 'cy' }).allowed).toBe(true);
    expect(canEditRestricted(s, 'fill-form', { pos: 15, author: 'ada' }).allowed).toBe(false);
  });
  test('blocked author loses even inside an open range and unprotected', () => {
    expect(canEditRestricted(s, 'edit', { pos: 35, author: 'mallory' })).toEqual({
      allowed: false,
      reason: 'blocked-author',
    });
    const open = settings({ mode: 'none', blockedAuthors: ['mallory'] });
    expect(canEditRestricted(open, 'edit', { author: 'mallory' }).allowed).toBe(false);
    expect(canEditRestricted(open, 'edit', { author: 'ada' }).allowed).toBe(true);
    expect(editableRangesFor(s, 'mallory')).toEqual([]);
  });
  test('mode and allowed-style rules still delegate to review.ts', () => {
    expect(canEditRestricted(s, 'format', { author: 'cy', styleId: 'Quote' })).toEqual({
      allowed: true,
      reason: 'allowed-style',
    });
    const comments = settings({ mode: 'comments' });
    expect(canEditRestricted(comments, 'comment', { author: 'cy' }).allowed).toBe(true);
    expect(canEditRestricted(comments, 'edit', { author: 'cy' }).allowed).toBe(false);
  });
  test('editableRangesFor filters by user and group', () => {
    expect(editableRangesFor(s, 'ada')).toHaveLength(2);
    expect(editableRangesFor(s, 'cy')).toHaveLength(1);
    expect(editableRangesFor(s, 'cy', ['editors'])).toHaveLength(2);
  });
});

describe('restrict-editing validation', () => {
  test('named issues for inverted, duplicate, overlapping and conflicting ranges', () => {
    const s = settings({
      mode: 'none',
      allowedStyles: ['Quote'],
      editableRanges: [
        { from: 20, to: 10, principals: ['ada'] },
        { from: 0, to: 10, principals: ['ada'] },
        { from: 0, to: 10, principals: ['ada'] },
        { from: 5, to: 15, principals: ['ada', 'mallory'] },
        { from: 50, to: 60 },
      ],
      blockedAuthors: ['mallory'],
    });
    const codes = validateRestrictEditing(s).map((issue) => issue.code);
    expect(codes).toContain('inverted-range');
    expect(codes).toContain('duplicate-range');
    expect(codes).toContain('overlapping-ranges');
    expect(codes).toContain('blocked-author-has-range');
    expect(codes).toContain('range-open-to-everyone');
    expect(codes).toContain('allowed-styles-without-protection');
  });
  test('clean settings validate empty and summarise', () => {
    const s = settings({
      mode: 'revisions',
      editableRanges: [{ from: 0, to: 10, principals: ['group:editors', 'ada'] }],
      blockedAuthors: ['mallory'],
    });
    expect(validateRestrictEditing(s)).toEqual([]);
    expect(restrictEditingSummary(s)).toEqual({
      mode: 'revisions',
      editableRangeCount: 1,
      blockedAuthorCount: 1,
      allowedStyleCount: 0,
      groupExceptions: ['editors'],
    });
  });
});
