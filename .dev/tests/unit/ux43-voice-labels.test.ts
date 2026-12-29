import { describe, expect, test } from 'bun:test';
import { a11yAudit } from '../../../packages/client/src/lib/measurement/a11y-audit';
import { normalizeLabelText } from '../../../packages/client/src/lib/measurement/normalize-label-text';

const base = { widthPx: 32, heightPx: 32, contrastRatio: 7 };

describe('voice-control labels (UX §8, TODO row 43)', () => {
  test('visible text starting the accessible name passes, diacritics folded', () => {
    expect(
      a11yAudit([
        { ...base, id: 'save', visibleText: 'Uložit', accessibleName: 'Ulozit dokument' },
        { ...base, id: 'level', visibleText: 'Level 2', accessibleName: 'Level 2 heading' },
      ]),
    ).toEqual([]);
    expect(normalizeLabelText('  Save…  (Ctrl+S) ')).toBe('save ctrl s');
  });

  test('name burying or omitting the visible text is named with the fix', () => {
    const findings = a11yAudit([
      { ...base, id: 'buried', visibleText: 'Save', accessibleName: 'Document: Save' },
      { ...base, id: 'omitted', visibleText: 'Save', accessibleName: 'Persist document' },
    ]);
    expect(findings.map((f) => [f.id, f.rule])).toEqual([
      ['buried', 'voice-label'],
      ['omitted', 'voice-label'],
    ]);
    expect(findings[0]?.detail).toContain('does not start with it');
    expect(findings[1]?.detail).toContain('cannot target it by what the user sees');
  });

  test('icon-only controls without visible text keep the name rule only', () => {
    expect(a11yAudit([{ ...base, id: 'icon', accessibleName: 'Close tab' }])).toEqual([]);
  });
});

describe('switch-access scanning order (UX §8, TODO row 43)', () => {
  test('increasing scan order in DOM order passes', () => {
    expect(
      a11yAudit([
        { ...base, id: 'a', accessibleName: 'A', scanOrder: 1 },
        { ...base, id: 'b', accessibleName: 'B', scanOrder: 2 },
        { ...base, id: 'c', accessibleName: 'C' },
        { ...base, id: 'd', accessibleName: 'D', scanOrder: 5 },
      ]),
    ).toEqual([]);
  });

  test('duplicate and backwards scan orders are each reported once', () => {
    const findings = a11yAudit([
      { ...base, id: 'a', accessibleName: 'A', scanOrder: 2 },
      { ...base, id: 'b', accessibleName: 'B', scanOrder: 2 },
      { ...base, id: 'c', accessibleName: 'C', scanOrder: 1 },
    ]);
    expect(findings.map((f) => [f.id, f.rule])).toEqual([
      ['b', 'scan-order'],
      ['c', 'scan-order'],
    ]);
    expect(findings[0]?.detail).toContain('more than one control');
    expect(findings[1]?.detail).toContain('goes backwards');
  });
});
