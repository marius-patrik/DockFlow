import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { reconcileChecklist, stateFindings } from '../../scripts/requirements-state';

describe('requirements checkbox state', () => {
  test('checked row with a remainder splits into checked + open remaining part', () => {
    const text = '- [x] Zoom fit, zoom window — zoom fit live (zoom window remains)\n';
    const next = reconcileChecklist(text);
    expect(next).toContain('- [x] Zoom fit, zoom window — zoom fit live');
    expect(next).toContain(
      '- [ ] Zoom fit, zoom window: remaining part — Remaining: zoom window remains',
    );
    expect(stateFindings('x.md', next)).toEqual([]);
  });

  test('checked row with a bare-open remainder clause splits (sheet shorthand)', () => {
    const text = '- [x] Cut cells/objects (sheet.cut moves range; objects open)\n';
    const next = reconcileChecklist(text);
    expect(next).toContain('- [x] Cut cells/objects (sheet.cut moves range)');
    expect(next).toContain(': remaining part — Remaining: objects open');
    expect(stateFindings('sheet.md', next)).toEqual([]);
    const nouns = '- [x] Registration is open; restore on panel open (quick-open) search\n';
    expect(stateFindings('x.md', nouns)).toEqual([]);
  });

  test('open-in, stays-open and does-not-exist-yet remainders split or clean', () => {
    const text = [
      '- [x] Cell styles (catalogue + gallery; theme recolouring open in Themes)',
      '- [x] SmartArt gallery (layouts; graphic-frame SmartArt open §16)',
      '- [x] Loft conditions — tangent pins derivative. Closed loft below stays open',
      '- [x] Setting key — published for the surface that does not exist yet; test reads it',
      '- [x] Car mode (large targets; Android Auto via mobile later)',
      '- [x] Open in protected view; move earlier / later in sequence',
    ].join('\n');
    const next = reconcileChecklist(text);
    expect(next).toContain('Remaining: theme recolouring open in Themes');
    expect(next).toContain('Remaining: graphic-frame SmartArt open §16');
    expect(next).toContain('- [x] Open in protected view; move earlier / later in sequence');
    expect(stateFindings('x.md', next)).toEqual([]);
  });

  test('open partial row names what remains and what is implemented', () => {
    const text = '- [ ] Curve add — partial slice 7: presets live; handle dragging remains\n';
    const next = reconcileChecklist(text);
    expect(next).toContain('Remaining: handle dragging remains');
    expect(next).toContain('Implemented part: slice 7: presets live');
    expect(stateFindings('x.md', next)).toEqual([]);
  });

  test('domain nouns are not hedges', () => {
    const text = [
      '- [x] Partial unique indexes for live rows — landed',
      '- [x] Repeat objects remain live: edit source updates instances',
      '- [x] Submit review, pending review batching — slice 2',
      '- [x] Spike proven: consumer PENDING with provider absent, ACTIVE on enable',
    ].join('\n');
    expect(stateFindings('x.md', text)).toEqual([]);
    expect(reconcileChecklist(text)).toBe(text);
  });

  test('reconcile is idempotent', () => {
    const text = '- [ ] Bevel — partial slices 4-5: operators live, modal drag remains\n';
    const once = reconcileChecklist(text);
    expect(reconcileChecklist(once)).toBe(once);
  });

  test('remainder on a continuation line counts (full row block)', () => {
    const text = [
      '- [x] **P0** Autosave everywhere <!-- req:ux-0129 -->',
      '  with visible state. (Queues report into it. Remaining: per-surface',
      '  saved state on documents themselves.)',
      '  Evidence: queues report into the statusbar element.',
      '- [x] Toast rules — manager records every toast. Remaining:',
      '  screenshot evidence.',
      '- [x] Cross-reference — engine unit-tested (live click-through',
      '  not verified)',
      '- [x] Sync conflicts — diff/choice dialog; screenshot evidence,',
      '  so the box stays open.',
    ].join('\n');
    const findings = stateFindings('ux.md', text);
    expect(findings.map((finding) => finding.line)).toEqual([1, 5, 7, 9]);
    expect(findings.every((finding) => finding.kind === 'checked-remainder')).toBe(true);
  });

  test('status head does not exempt a real remainder', () => {
    const text =
      '- [x] Sync status visible in statusbar — Remaining: layout diff/choice, so the box stays open.';
    expect(stateFindings('ux.md', text)).toHaveLength(1);
    const statusOnly = '- [x] .dwg read/write status — status-only entry in FORMAT_MATRIX';
    expect(stateFindings('x.md', statusOnly)).toEqual([]);
  });

  test('reconcile unchecks a multi-line checked block carrying a remainder', () => {
    const text = [
      '- [x] Voice labels (visible text starts the name).',
      '  (Audit mechanism landed. Remaining: the full voice pass.)',
    ].join('\n');
    const next = reconcileChecklist(text);
    expect(next).toContain('- [ ] Voice labels');
    expect(stateFindings('ux.md', next)).toEqual([]);
    expect(reconcileChecklist(next)).toBe(next);
  });

  test('real requirements corpus state matches row text', () => {
    const dir = path.resolve(import.meta.dir, '../../../.agents/requirements');
    const findings = readdirSync(dir)
      .filter((name) => name.endsWith('.md'))
      .flatMap((name) => stateFindings(name, readFileSync(path.join(dir, name), 'utf8')));
    expect(findings).toEqual([]);
  });
});
