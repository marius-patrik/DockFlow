import { describe, expect, test } from 'bun:test';
import {
  auditCompoundChecklist,
  clauseKey,
  compoundClauseStatus,
  extractRemainingClauses,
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
    expect(items[0]?.subsection).toBe('');
    expect(items[2]?.checked).toBe(true);
  });

  test('subsection tracks ### groups and resets at the next ## section', () => {
    const markdown = [
      '- [ ] Before any heading',
      '## 28. Menus (complete command surface)',
      '',
      '### File / Edit',
      '- [ ] File: New, Open, Close',
      '### Filter / View / Window / Help',
      '- [ ] Filter: Last Filter, Liquify',
      '## 29. Preferences',
      '- [ ] Interface prefs: colour theme, canvas colour',
      '### General',
      '- [ ] Reset all warning dialogs',
    ].join('\n');
    const items = parseChecklistItems(markdown);
    expect(items.map((item) => [item.section, item.subsection])).toEqual([
      ['', ''],
      ['28. Menus (complete command surface)', 'File / Edit'],
      ['28. Menus (complete command surface)', 'Filter / View / Window / Help'],
      // The §28 subsection must not leak into §29.
      ['29. Preferences', ''],
      ['29. Preferences', 'General'],
    ]);
    expect(items[1]?.title).toBe('File: New, Open, Close');
    expect(items[1]?.line).toBe(4);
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

  test('remains list inside an evidence note becomes verifiable clauses', () => {
    // Real photoshop.md shape: the remains items trail the PLAN note.
    const title =
      'TIFF read/write: layers, alpha, pyramid — PLAN 27 evidence: classic + BigTIFF; ' +
      'remains: layered/spot/CMYK/Lab TIFF, compression+byte-order options, pyramid, XMP embedding';
    expect(extractRemainingClauses(title)).toEqual([
      'remains: layered/spot/CMYK/Lab TIFF',
      'remains: compression+byte-order options',
      'remains: pyramid',
      'remains: XMP embedding',
    ]);
    expect(extractRemainingClauses(ZOOM)).toEqual([]);
    // "and" splits, parenthetical commas and " + " stay intact.
    expect(
      extractRemainingClauses(
        'OpenEXR: half/float — PLAN 27 evidence: scanline; remains: EXR tiled/deep and ' +
          'PIZ/B44/DWA write, HDR merge + toning parity (§16, §18)',
      ),
    ).toEqual([
      'remains: EXR tiled/deep',
      'remains: PIZ/B44/DWA write',
      'remains: HDR merge + toning parity (§16, §18)',
    ]);
    // A trailing meta segment is not a clause.
    expect(
      extractRemainingClauses(
        'PNG: interlace — PLAN 27 evidence: decode; remains: gamma chunk; ' +
          'compound box stays unchecked until verified',
      ),
    ).toEqual(['remains: gamma chunk']);
  });

  test('flip refuses while remains clauses are unverified, flips with their evidence', () => {
    const title =
      'PNG read/write: interlace, ICC/gamma chunks — PLAN 27 evidence: 16-bit open; ' +
      'remains: interlace option, gamma chunk + metadata embedding';
    const markdown = `- [ ] ${title}\n`;
    const mainOnly = compoundClauseStatus(title, splitCompoundClauses(title).clauses);
    expect(mainOnly.flippable).toBe(false);
    expect(mainOnly.missingClauses).toEqual([
      'remains: interlace option',
      'remains: gamma chunk + metadata embedding',
    ]);
    const refused = flipCompoundClause(markdown, title, splitCompoundClauses(title).clauses);
    expect(refused.ok).toBe(false);
    expect(refused.markdown).toBe(markdown);
    if (!refused.ok) expect(refused.missingClauses).toEqual(mainOnly.missingClauses);
    const full = flipCompoundClause(markdown, title, [
      ...splitCompoundClauses(title).clauses,
      ...extractRemainingClauses(title),
    ]);
    expect(full.ok).toBe(true);
    expect(full.markdown).toBe(`- [x] ${title}\n`);
  });

  test('audit counts remains clauses as open compound work', () => {
    const markdown = [
      '- [ ] Reveal All — PLAN 27 evidence: shipped; remains: Photoshop-exact fidelity',
      '- [x] Done thing — PLAN 27 evidence: shipped; remains: ignored once checked',
    ].join('\n');
    expect(auditCompoundChecklist(markdown)).toEqual({
      total: 2,
      checked: 1,
      open: 1,
      compoundOpen: 1,
      singleOpen: 0,
      openClauses: 2,
    });
  });
});
