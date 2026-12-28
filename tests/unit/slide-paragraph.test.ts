import { describe, expect, test } from 'bun:test';
import { makeSlideShape } from '../../src/lib/slide-model';
import {
  autoFitHeightIn,
  autoFitScale,
  expandTabStops,
  formatListNumber,
  paragraphCss,
  paragraphLines,
  rulerTicks,
  shiftListLevels,
  toAlpha,
  toggleListType,
  toRoman,
} from '../../src/lib/slide-paragraph';

const shape = (partial: Parameters<typeof makeSlideShape>[0]) =>
  makeSlideShape({ kind: 'text', w: 6, h: 2, ...partial });

describe('slide paragraph (slice 7)', () => {
  test('number formats: decimal, alpha, roman, custom', () => {
    expect(formatListNumber(3, 'decimalPeriod')).toBe('3.');
    expect(formatListNumber(3, 'decimalParen')).toBe('3)');
    expect(formatListNumber(3, 'decimalParenBoth')).toBe('(3)');
    expect(formatListNumber(28, 'lowerAlphaPeriod')).toBe('ab.');
    expect(formatListNumber(4, 'upperRomanPeriod')).toBe('IV.');
    expect(formatListNumber(9, 'lowerRomanParen')).toBe('ix)');
    expect(formatListNumber(2, 'decimalPeriod', '§%1.')).toBe('§2.');
    expect(toRoman(2026)).toBe('MMXXVI');
    expect(toAlpha(27)).toBe('aa');
  });

  test('numbering counters per level, blank lines skipped, start at', () => {
    const s = shape({
      text: 'One\nSub a\nSub b\n\nTwo',
      listType: 'number',
      numberStart: 5,
      listLevels: [0, 1, 1, 0, 0],
    });
    expect(paragraphLines(s).map((l) => l.marker)).toEqual(['5.', '5.', '6.', '', '6.']);
  });

  test('bullets use custom char; toggle turns list off', () => {
    const s = shape({ text: 'A\nB', listType: 'bullet', bulletChar: '➢' });
    expect(paragraphLines(s).map((l) => l.marker)).toEqual(['➢', '➢']);
    expect(toggleListType(s, 'bullet')).toEqual({ listType: 'none' });
    expect(toggleListType(s, 'number')).toEqual({ listType: 'number' });
  });

  test('promote/demote clamps 0-8 and fills missing levels', () => {
    const s = shape({ text: 'A\nB\nC', listLevels: [0, 8] });
    expect(shiftListLevels(s, [0, 1, 2], 1)).toEqual([1, 8, 1]);
    expect(shiftListLevels(s, [0], -1)).toEqual([0, 8, 0]);
  });

  test('paragraph css: direction, columns, margins, rtl, wrap', () => {
    const css = paragraphCss(
      shape({
        textDirection: 'rotate90',
        columns: 3,
        columnSpacingIn: 0.25,
        rtl: true,
        wordWrap: false,
        marginLeftIn: 0.2,
      }),
    );
    expect(css.writingMode).toBe('vertical-rl');
    expect(css.columnCount).toBe(3);
    expect(css.direction).toBe('rtl');
    expect(css.whiteSpace).toBe('nowrap');
    expect(css.paddingLeft).toBe('0.2in');
    expect(paragraphCss(shape({ textDirection: 'stacked' })).textOrientation).toBe('upright');
  });

  test('autofit shrink scales down, resize grows height', () => {
    const long = shape({
      text: Array.from({ length: 20 }, () => 'A long line of text here').join('\n'),
      fontSize: 24,
      h: 1,
      autoFit: 'shrink',
    });
    expect(autoFitScale(long)).toBeLessThan(1);
    expect(autoFitScale({ ...long, autoFit: 'none' })).toBe(1);
    expect(autoFitHeightIn({ ...long, autoFit: 'resize' })).toBeGreaterThan(1);
  });

  test('ruler ticks labelled each inch', () => {
    const ticks = rulerTicks(2.5);
    expect(ticks.filter((t) => t.major).map((t) => t.label)).toEqual(['0', '1', '2']);
    expect(ticks.length).toBe(21);
  });

  test('tab stops expand with alignment and leaders', () => {
    const stops = [{ posIn: 2, align: 'right' as const, leader: 'dot' as const }];
    const out = expandTabStops('Item\t42', stops, 0.1);
    expect(out.startsWith('Item.')).toBe(true);
    expect(out.endsWith('42')).toBe(true);
    expect(out.length).toBe(20);
    expect(expandTabStops('no tabs', stops, 0.1)).toBe('no tabs');
  });

  test('old decks parse with paragraph defaults', () => {
    const s = shape({ text: 'Hi' });
    expect(s.listType).toBe('none');
    expect(s.columns).toBe(1);
    expect(s.autoFit).toBe('none');
    expect(s.marginLeftIn).toBe(0.1);
  });
});
