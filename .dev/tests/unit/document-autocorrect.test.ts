import { describe, expect, test } from 'bun:test';
import { autoCorrectBeforeCursor } from '../../../packages/client/src/lib/document/auto-correct-before-cursor';
import { autoCorrectText } from '../../../packages/client/src/lib/document/auto-correct-text';
import { autoFormatBlock } from '../../../packages/client/src/lib/document/auto-format-block';
import { DEFAULT_AUTOCORRECT_OPTIONS } from '../../../packages/client/src/lib/document/autocorrect';
import { correctWord } from '../../../packages/client/src/lib/document/correct-word';
import { expandAutoText } from '../../../packages/client/src/lib/document/expand-auto-text';
import { extendRangeAt } from '../../../packages/client/src/lib/document/extend-range-at';
import { formattingSignature } from '../../../packages/client/src/lib/document/formatting-signature';
import { isSentenceStart } from '../../../packages/client/src/lib/document/is-sentence-start';
import { normalizeAutoCorrectOptions } from '../../../packages/client/src/lib/document/normalize-auto-correct-options';
import { paragraphRangeAt } from '../../../packages/client/src/lib/document/paragraph-range-at';
import { sentenceRangeAt } from '../../../packages/client/src/lib/document/sentence-range-at';
import { wordRangeAt } from '../../../packages/client/src/lib/document/word-range-at';

const options = DEFAULT_AUTOCORRECT_OPTIONS;

describe('autocorrect word rules', () => {
  test('capitalize sentence start, days, two initials, caps lock', () => {
    expect(correctWord('hello', options, true)).toBe('Hello');
    expect(correctWord('hello', options, false)).toBe('hello');
    expect(correctWord('monday', options, false)).toBe('Monday');
    expect(correctWord('THis', options, false)).toBe('This');
    expect(correctWord('tHE', options, false)).toBe('The');
    expect(correctWord('hELLO', options, false)).toBe('Hello');
  });

  test('replacements keep case; exceptions are never corrected', () => {
    expect(correctWord('teh', options, false)).toBe('the');
    expect(correctWord('Teh', options, false)).toBe('The');
    expect(correctWord('(c)', options, false)).toBe('©');
    const custom = normalizeAutoCorrectOptions({
      exceptions: ['teh'],
      replacements: { btw: 'by the way' },
    });
    expect(correctWord('teh', custom, false)).toBe('teh');
    expect(correctWord('btw', custom, false)).toBe('by the way');
  });

  test('toggles disable rules; junk options normalise', () => {
    const off = normalizeAutoCorrectOptions({
      capitalizeSentences: false,
      replaceTextAsYouType: false,
      exceptions: 'nope',
      replacements: { '': 'x', ok: 3 },
    });
    expect(correctWord('hello', off, true)).toBe('hello');
    expect(correctWord('teh', off, false)).toBe('teh');
    expect(off.exceptions).toContain('Dr.');
    expect(off.replacements).toEqual({});
  });

  test('sentence start respects abbreviations and initials', () => {
    expect(isSentenceStart('', options)).toBe(true);
    expect(isSentenceStart('Done. ', options)).toBe(true);
    expect(isSentenceStart('Dr. ', options)).toBe(false);
    expect(isSentenceStart('e.g. ', options)).toBe(false);
    expect(isSentenceStart('J. ', options)).toBe(false);
    expect(isSentenceStart('hello ', options)).toBe(false);
  });

  test('before-cursor edit reports the word span', () => {
    expect(autoCorrectBeforeCursor('teh', options)).toEqual({ fromEnd: 3, text: 'The' });
    expect(autoCorrectBeforeCursor('say teh.', options)).toEqual({
      fromEnd: 4,
      text: 'the.',
    });
    expect(autoCorrectBeforeCursor('hello', options)).toEqual({
      fromEnd: 5,
      text: 'Hello',
    });
    expect(autoCorrectBeforeCursor('say hello', options)).toBeNull();
    expect(autoCorrectBeforeCursor('a x^2', options)).toEqual({ fromEnd: 3, text: 'x²' });
  });
});

describe('autocorrect whole text + math', () => {
  test('symbols, fractions, dashes, quotes, capitals', () => {
    expect(
      autoCorrectText('teh cat (c) 2026... it is 1/2 full -- really "yes" on monday.', options),
    ).toBe('The cat © 2026… It is ½ full — really “yes” on Monday.');
    expect(autoCorrectText('pages 3 -- 5', options)).toBe('Pages 3–5');
    expect(autoCorrectText("don't", options)).toBe('Don’t');
  });

  test('math autocorrect names and scripts', () => {
    expect(autoCorrectText('\\alpha + \\beta <= \\infty, x^2 + y_(n+1)', options)).toBe(
      'α + β ≤ ∞, x² + yₙ₊₁',
    );
    const off = normalizeAutoCorrectOptions({ mathAutoCorrect: false });
    expect(autoCorrectText('\\alpha x^2', off)).toBe('\\alpha x^2');
  });
});

describe('autotext', () => {
  test('exact, case-insensitive, unique prefix, user entries', () => {
    expect(expandAutoText('Best regards', {})).toContain('Best regards');
    expect(expandAutoText('best regards', {})).toContain('Best regards');
    expect(expandAutoText('Lorem', {})).toContain('Lorem ipsum');
    expect(expandAutoText('Yours', {})).toBeNull();
    expect(expandAutoText('sig', { sig: '— Alex' })).toBe('— Alex');
    expect(expandAutoText('nope', {})).toBeNull();
  });
});

describe('selection ranges', () => {
  const text = 'First sentence here. Second one follows!\nNew paragraph starts. More text.';

  test('word / sentence / paragraph / document', () => {
    const word = wordRangeAt(text, 8);
    expect(text.slice(word.from, word.to)).toBe('sentence');
    const sentence = sentenceRangeAt(text, 30);
    expect(text.slice(sentence.from, sentence.to)).toBe('Second one follows!');
    const paragraph = paragraphRangeAt(text, 50);
    expect(text.slice(paragraph.from, paragraph.to)).toBe('New paragraph starts. More text.');
    expect(extendRangeAt(text, 8, 'document')).toEqual({ from: 0, to: text.length });
    expect(extendRangeAt(text, 8, 'word')).toEqual(word);
  });

  test('formatting signature is order-stable and attr-aware', () => {
    const a = formattingSignature([
      { type: 'bold' },
      { type: 'highlight', attrs: { color: '#ff0', other: null } },
    ]);
    const b = formattingSignature([
      { type: 'highlight', attrs: { color: '#ff0' } },
      { type: 'bold' },
    ]);
    expect(a).toBe(b);
    expect(formattingSignature([{ type: 'bold' }])).not.toBe(a);
    expect(formattingSignature([])).toBe('');
  });
});

describe('autoformat blocks', () => {
  test('heading, bullet, ordered, quote, rule', () => {
    expect(autoFormatBlock('# Title')).toEqual({ kind: 'heading1', text: 'Title' });
    expect(autoFormatBlock('### Deep')).toEqual({ kind: 'heading3', text: 'Deep' });
    expect(autoFormatBlock('* item')).toEqual({ kind: 'bullet', text: 'item' });
    expect(autoFormatBlock('2. item')).toEqual({ kind: 'ordered', text: 'item' });
    expect(autoFormatBlock('> quoted')).toEqual({ kind: 'quote', text: 'quoted' });
    expect(autoFormatBlock('---')).toEqual({ kind: 'horizontalRule', text: '' });
    expect(autoFormatBlock('plain text')).toBeNull();
  });
});
