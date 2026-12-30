import { describe, expect, test } from 'bun:test';
import { autoFitHeightIn } from '../../../packages/client/src/lib/auto-fit-height-in';
import { autoFitScale } from '../../../packages/client/src/lib/auto-fit-scale';
import { canConvertToSmartArt } from '../../../packages/client/src/lib/can-convert-to-smart-art';
import { convertParagraphsToSmartArt } from '../../../packages/client/src/lib/convert-paragraphs-to-smart-art';
import { convertSmartArtToParagraphs } from '../../../packages/client/src/lib/convert-smart-art-to-paragraphs';
import { expandTabStops } from '../../../packages/client/src/lib/expand-tab-stops';
import { formatListNumber } from '../../../packages/client/src/lib/format-list-number';
import { paragraphCss } from '../../../packages/client/src/lib/paragraph-css';
import { paragraphLines } from '../../../packages/client/src/lib/paragraph-lines';
import { rulerTicks } from '../../../packages/client/src/lib/ruler-ticks';
import { shiftListLevels } from '../../../packages/client/src/lib/shift-list-levels';
import { makeSlideShape } from '../../../packages/client/src/lib/slide-model';
import { smartArtConversionPreview } from '../../../packages/client/src/lib/smart-art-conversion-preview';
import { suggestSmartArtLayout } from '../../../packages/client/src/lib/suggest-smart-art-layout';
import { toAlpha } from '../../../packages/client/src/lib/to-alpha';
import { toRoman } from '../../../packages/client/src/lib/to-roman';
import { toggleListType } from '../../../packages/client/src/lib/toggle-list-type';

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

describe('slide Convert to SmartArt (§2.4)', () => {
  const nested = () =>
    shape({
      text: 'Alpha\nAlpha detail\nAlpha deeper\nBeta\n\nGamma',
      listType: 'bullet',
      listLevels: [0, 1, 2, 0, 0, 0],
      x: 1,
      y: 2,
      w: 8,
      h: 4,
    });

  test('grouped: top level becomes nodes, sub-levels ride inside', () => {
    const preview = smartArtConversionPreview(nested());
    expect(preview?.layoutId).toBe('hierarchy-list');
    expect(preview?.items).toEqual(['Alpha\n  Alpha detail\n    Alpha deeper', 'Beta', 'Gamma']);
    expect(preview?.levels).toEqual([0, 0, 0]);
    expect(preview?.sourceLines).toBe(5);
    expect(suggestSmartArtLayout(shape({ text: 'One\nTwo' }))).toBe('vertical-list');
  });

  test('convert patch is in place and keeps source text', () => {
    const source = nested();
    const patch = convertParagraphsToSmartArt(source, { layoutId: 'basic-process' });
    expect(patch?.kind).toBe('smartart');
    expect(patch?.smartArtLayout).toBe('basic-process');
    expect(patch?.x).toBeUndefined();
    expect(patch?.text).toBeUndefined();
    const converted = { ...source, ...patch };
    expect(converted.x).toBe(1);
    expect(converted.text).toBe(source.text);
    expect(converted.altText).toContain('Alpha');
  });

  test('flat and topOnly groupings; unknown layout falls back to suggestion', () => {
    expect(smartArtConversionPreview(nested(), { grouping: 'flat' })?.levels).toEqual([
      0, 1, 2, 0, 0,
    ]);
    const top = smartArtConversionPreview(nested(), { grouping: 'topOnly' });
    expect(top?.items).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(top?.skippedLines).toBe(2);
    expect(smartArtConversionPreview(nested(), { layoutId: 'nope' })?.layoutId).toBe(
      'hierarchy-list',
    );
  });

  test('node cap merges overflow into last node, never drops text', () => {
    const many = shape({ text: Array.from({ length: 15 }, (_, i) => `Item ${i + 1}`).join('\n') });
    const preview = smartArtConversionPreview(many, { grouping: 'flat', maxItems: 12 });
    expect(preview?.items.length).toBe(12);
    expect(preview?.overflowMerged).toBe(3);
    expect(preview?.items[11]).toContain('Item 15');
    expect(smartArtConversionPreview(many, { maxItems: 99 })?.items.length).toBe(12);
  });

  test('typed markers stripped, tab outline levels inferred, levels normalised', () => {
    const typed = shape({ text: '• One\n• Two', listType: 'bullet' });
    expect(smartArtConversionPreview(typed)?.items).toEqual(['One', 'Two']);
    const numbered = shape({ text: '1. One\n2. Two', listType: 'number' });
    expect(smartArtConversionPreview(numbered)?.items).toEqual(['One', 'Two']);
    const outline = shape({ text: '\tRoot\n\t\tChild' });
    expect(smartArtConversionPreview(outline)?.items).toEqual(['Root\n  Child']);
  });

  test('round-trip back to paragraphs restores text and levels', () => {
    const source = nested();
    const converted = { ...source, ...convertParagraphsToSmartArt(source) };
    const back = convertSmartArtToParagraphs(converted);
    expect(back?.kind).toBe('text');
    expect(back?.text).toBe('Alpha\nAlpha detail\nAlpha deeper\nBeta\nGamma');
    expect(back?.listLevels).toEqual([0, 1, 2, 0, 0]);
    const flat = {
      ...source,
      ...convertParagraphsToSmartArt(source, { grouping: 'flat' }),
    };
    expect(convertSmartArtToParagraphs(flat)?.listLevels).toEqual([0, 1, 2, 0, 0]);
  });

  test('non-text and empty shapes refuse conversion', () => {
    expect(canConvertToSmartArt(shape({ text: '  \n ' }))).toBe(false);
    expect(canConvertToSmartArt(makeSlideShape({ kind: 'table', text: 'A' }))).toBe(false);
    expect(convertParagraphsToSmartArt(shape({ text: '' }))).toBeNull();
    expect(convertSmartArtToParagraphs(shape({ text: 'A' }))).toBeNull();
    expect(shape({ text: 'Hi' }).smartArtItemLevels).toEqual([]);
  });
});
