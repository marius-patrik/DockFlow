import { describe, expect, test } from 'bun:test';
import { autoFormatAsYouType } from '../../../packages/client/src/lib/document/auto-format-as-you-type';
import { clickAndType } from '../../../packages/client/src/lib/document/click-and-type';
import { ImeComposition, UndoStack } from '../../../packages/client/src/lib/document/core-editing';
import { detectSmartTags } from '../../../packages/client/src/lib/document/detect-smart-tags';
import { moveCaretBidi } from '../../../packages/client/src/lib/document/move-caret-bidi';
import { renderFormattingMarks } from '../../../packages/client/src/lib/document/render-formatting-marks';
import { selectionReadout } from '../../../packages/client/src/lib/document/selection-readout';
import { squiggleKind } from '../../../packages/client/src/lib/document/squiggle-kind';
import { stripInvisibleCharacters } from '../../../packages/client/src/lib/document/strip-invisible-characters';
import { wordCountWordRules } from '../../../packages/client/src/lib/document/word-count-word-rules';

describe('core editing engine §23', () => {
  test('special characters strip + formatting marks render', () => {
    expect(stripInvisibleCharacters('a\u00ADb\u200Bc')).toBe('abc');
    expect(renderFormattingMarks('a b\tc\nd')).toBe('a·b→c¶d');
  });
  test('autoformat fractions ordinals symbols borders hyperlinks', () => {
    expect(autoFormatAsYouType('1/2 cup').text).toContain('½');
    expect(autoFormatAsYouType('1st place').kind).toBe('ordinal');
    expect(autoFormatAsYouType('(c) 2026').text).toContain('©');
    expect(autoFormatAsYouType('---').kind).toBe('border');
    expect(autoFormatAsYouType('+---+').kind).toBe('table');
    expect(autoFormatAsYouType('https://example.com').kind).toBe('hyperlink');
    expect(autoFormatAsYouType('## Title')).toEqual({ text: 'Title', kind: 'heading', level: 2 });
  });
  test('smart tags detect date email money address', () => {
    const kinds = detectSmartTags('Meet 12/03/2026, mail a@b.co, pay $1,200 at 5 Main Street').map(
      (t) => t.kind,
    );
    expect(kinds).toContain('date');
    expect(kinds).toContain('email');
    expect(kinds).toContain('money');
    expect(kinds).toContain('address');
  });
  test('click-and-type alignment by position', () => {
    expect(clickAndType(0.1).alignment).toBe('left');
    expect(clickAndType(0.5).alignment).toBe('center');
    expect(clickAndType(0.9).alignment).toBe('right');
  });
  test('selection readout uniform mixed none', () => {
    expect(selectionReadout([12, 12])).toEqual({ state: 'uniform', value: 12 });
    expect(selectionReadout([12, 14])).toEqual({ state: 'mixed' });
    expect(selectionReadout([undefined])).toEqual({ state: 'none' });
  });
  test('undo stack depth + redo invalidation', () => {
    const stack = new UndoStack<string>(2);
    stack.push('a');
    stack.push('b');
    stack.push('c');
    expect(stack.size).toBe(2);
    expect(stack.undo('d')).toBe('c');
    expect(stack.canRedo).toBe(true);
    stack.push('e');
    expect(stack.canRedo).toBe(false);
  });
  test('word count Word rules hyphenated numbers footnotes', () => {
    expect(wordCountWordRules('well-known fact — 42 times')).toBe(4);
    expect(wordCountWordRules('body', { footnotes: ['note text'] })).toBe(3);
  });
  test('bidi caret + IME composition + squiggles', () => {
    expect(moveCaretBidi('abc', 1, 'right')).toBe(2);
    expect(moveCaretBidi('\u05D0\u05D1', 1, 'right')).toBe(0);
    const ime = new ImeComposition();
    ime.start();
    ime.update('に');
    expect(ime.isComposing).toBe(true);
    expect(ime.end('日')).toBe('日');
    expect(squiggleKind('spelling')).toBe('spelling');
    expect(squiggleKind('clarity style')).toBe('style');
    expect(squiggleKind('grammar')).toBe('grammar');
  });
});
