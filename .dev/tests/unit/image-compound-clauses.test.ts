import { describe, expect, test } from 'bun:test';
import {
  auditCompoundChecklist,
  clauseKey,
  compoundClauseStatus,
  flipCompoundClause,
  parseChecklistItems,
  splitCompoundClauses,
} from '@dockflow/plugin-image/functions/image-compound-clauses';

const ZOOM =
  'Zoom tool: click zoom in, Alt-click out, drag scrubby zoom, resize windows to fit toggle';

describe('image compound clauses flip (PLAN 96)', () => {
  test('head-and-list titles split into per-clause verifiables', () => {
    expect(splitCompoundClauses(ZOOM).clauses).toEqual([
      'Zoom tool: click zoom in',
      'Zoom tool: Alt-click out',
      'Zoom tool: drag scrubby zoom',
      'Zoom tool: resize windows to fit toggle',
    ]);
    expect(splitCompoundClauses(ZOOM).note).toBeNull();
  });

  test('scope notes separate and parenthetical commas stay intact', () => {
    const scopedTitle =
      'Export As: PNG/JPEG formats, scale 0.5x–4x — slice 35 scope (compound stays unchecked)';
    const scoped = splitCompoundClauses(scopedTitle);
    expect(scoped.clauses).toEqual(['Export As: PNG/JPEG formats', 'Export As: scale 0.5x–4x']);
    expect(scoped.note).toBe('slice 35 scope (compound stays unchecked)');
    const paren = splitCompoundClauses('New: custom size (px, in, cm), resolution ppi');
    expect(paren.clauses).toEqual(['New: custom size (px, in, cm)', 'New: resolution ppi']);
  });

  test('headless titles split on semicolons and plus, not noun commas', () => {
    expect(splitCompoundClauses('Save in place; Save As with format picker').clauses).toEqual([
      'Save in place',
      'Save As with format picker',
    ]);
    const swatches = 'Foreground/background swatches, X swap, D default';
    expect(splitCompoundClauses(swatches).clauses).toEqual([swatches]);
  });

  test('status names missing clauses and flips only when all verified', () => {
    const partial = compoundClauseStatus(ZOOM, [
      'zoom tool click zoom in',
      'Zoom tool: Alt-click out',
    ]);
    expect(partial.total).toBe(4);
    expect(partial.verifiedClauses).toHaveLength(2);
    expect(partial.missingClauses).toEqual([
      'Zoom tool: drag scrubby zoom',
      'Zoom tool: resize windows to fit toggle',
    ]);
    expect(partial.flippable).toBe(false);
    const full = compoundClauseStatus(ZOOM, splitCompoundClauses(ZOOM).clauses);
    expect(full.flippable).toBe(true);
    expect(full.missingClauses).toEqual([]);
    expect(clauseKey('Zoom tool: Alt-click out!')).toBe('zoom tool alt click out');
  });

  test('audit counts checked, compound-open, single-open and clauses', () => {
    const markdown = [
      '## 2. Canvas, View & Navigation',
      '',
      `- [ ] ${ZOOM}`,
      '- [ ] Reveal All (expand canvas to layer bounds)',
      '- [x] Done thing: shipped, verified',
    ].join('\n');
    expect(auditCompoundChecklist(markdown)).toEqual({
      total: 3,
      checked: 1,
      open: 2,
      compoundOpen: 1,
      singleOpen: 1,
      openClauses: 5,
    });
    const items = parseChecklistItems(markdown);
    expect(items[0]?.section).toBe('2. Canvas, View & Navigation');
    expect(items[2]?.checked).toBe(true);
  });

  test('flip succeeds with full evidence and touches only that line', () => {
    const markdown = ['## 2. Canvas', `- [ ] ${ZOOM}`, '- [ ] Other item'].join('\n');
    const result = flipCompoundClause(markdown, ZOOM, splitCompoundClauses(ZOOM).clauses);
    expect(result.ok).toBe(true);
    expect(result.markdown).toBe(['## 2. Canvas', `- [x] ${ZOOM}`, '- [ ] Other item'].join('\n'));
  });

  test('flip refuses by name, leaving markdown byte-identical', () => {
    const markdown = `- [ ] ${ZOOM}\n`;
    const refused = flipCompoundClause(markdown, ZOOM, ['Zoom tool: click zoom in']);
    expect(refused.ok).toBe(false);
    expect(refused.markdown).toBe(markdown);
    if (!refused.ok) {
      expect(refused.reason).toBe('clauses-missing');
      expect(refused.missingClauses).toContain('Zoom tool: drag scrubby zoom');
    }
    const missing = flipCompoundClause(markdown, 'No such item', []);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reason).toBe('item-missing');
    const ambiguous = flipCompoundClause(`${markdown}${markdown}`, ZOOM, []);
    expect(ambiguous.ok).toBe(false);
    if (!ambiguous.ok) expect(ambiguous.reason).toBe('item-ambiguous');
    const checked = flipCompoundClause(`- [x] ${ZOOM}\n`, ZOOM, []);
    expect(checked.ok).toBe(false);
    if (!checked.ok) expect(checked.reason).toBe('already-checked');
  });
});
