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

describe('image compound clauses flip (PLAN 96, row 65 refill)', () => {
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

  test('substantive em-dash tails are clauses, PLAN/slice tails are notes', () => {
    // Real photoshop.md shapes: the tail must be verified, not dropped.
    const purge = splitCompoundClauses(
      'Purge: undo, clipboard, histories, video cache, all — with memory readout',
    );
    expect(purge.note).toBeNull();
    expect(purge.clauses).toContain('Purge: with memory readout');
    expect(purge.clauses).toHaveLength(6);
    const blur = splitCompoundClauses(
      'Blur Gallery: Field Blur, Iris Blur — pins, bokeh controls (light range, bokeh colour), noise',
    );
    expect(blur.clauses).toEqual([
      'Blur Gallery: Field Blur',
      'Blur Gallery: Iris Blur',
      'Blur Gallery: pins',
      'Blur Gallery: bokeh controls (light range, bokeh colour)',
      'Blur Gallery: noise',
    ]);
    const evidence = splitCompoundClauses(
      'Open: PNG, JPEG — PLAN 27 evidence: full depth; compound box stays unchecked',
    );
    expect(evidence.clauses).toEqual(['Open: PNG', 'Open: JPEG']);
    expect(evidence.note).toContain('PLAN 27 evidence');
    // A flip without the substantive tail refuses, naming it.
    const markdown = '- [ ] Purge: undo, all — with memory readout\n';
    const refused = flipCompoundClause(markdown, 'Purge: undo, all — with memory readout', [
      'Purge: undo',
      'Purge: all',
    ]);
    expect(refused.ok).toBe(false);
    expect(refused.markdown).toBe(markdown);
    if (!refused.ok) expect(refused.missingClauses).toEqual(['Purge: with memory readout']);
  });

  test('semicolon segments carry their own head or inherit the previous', () => {
    expect(
      splitCompoundClauses(
        'History Brush: source state, opacity; Art History Brush: style, area, tolerance',
      ).clauses,
    ).toEqual([
      'History Brush: source state',
      'History Brush: opacity',
      'Art History Brush: style',
      'Art History Brush: area',
      'Art History Brush: tolerance',
    ]);
    expect(splitCompoundClauses('Snap: to guides, grid; snap distance').clauses).toEqual([
      'Snap: to guides',
      'Snap: grid',
      'Snap: snap distance',
    ]);
    expect(splitCompoundClauses('Vibrance: vibrance + saturation').clauses).toEqual([
      'Vibrance: vibrance',
      'Vibrance: saturation',
    ]);
  });

  test('commas inside brackets and quotes never split a clause', () => {
    expect(
      splitCompoundClauses('Co-edit: lock TTL clamped [5s,15min], role wins').clauses,
    ).toEqual(['Co-edit: lock TTL clamped [5s,15min]', 'Co-edit: role wins']);
    expect(splitCompoundClauses('Save: name "a, b", quality').clauses).toEqual([
      'Save: name "a, b"',
      'Save: quality',
    ]);
  });

  test('punctuation-only evidence never verifies a clause', () => {
    const status = compoundClauseStatus('Zoom tool: click zoom in', ['!!!', '---']);
    expect(status.flippable).toBe(false);
    expect(status.missingClauses).toEqual(['Zoom tool: click zoom in']);
    expect(clauseKey('Štětec: tvrdost')).toBe('štětec tvrdost');
  });
});
