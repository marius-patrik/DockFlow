import { describe, expect, test } from 'bun:test';
import { addComment } from '../../../packages/client/src/lib/add-comment';
import { applyWordArt } from '../../../packages/client/src/lib/apply-word-art';
import { charCodeOf } from '../../../packages/client/src/lib/char-code-of';
import { commentCounts } from '../../../packages/client/src/lib/comment-counts';
import { commentExcerpt } from '../../../packages/client/src/lib/comment-excerpt';
import { deleteComment } from '../../../packages/client/src/lib/delete-comment';
import { linearToProfessional } from '../../../packages/client/src/lib/linear-to-professional';
import { makeEquationShape } from '../../../packages/client/src/lib/make-equation-shape';
import { makeFieldShape } from '../../../packages/client/src/lib/make-field-shape';
import { makeOleShape } from '../../../packages/client/src/lib/make-ole-shape';
import { makeTextBox } from '../../../packages/client/src/lib/make-text-box';
import { oleVerdict } from '../../../packages/client/src/lib/ole-verdict';
import { pushRecentSymbol } from '../../../packages/client/src/lib/push-recent-symbol';
import { renderField } from '../../../packages/client/src/lib/render-field';
import { replyToComment } from '../../../packages/client/src/lib/reply-to-comment';
import { resolveHeaderFooter } from '../../../packages/client/src/lib/resolve-header-footer';
import { searchEmoji } from '../../../packages/client/src/lib/search-emoji';
import { setCommentResolved } from '../../../packages/client/src/lib/set-comment-resolved';
import { blankDeck, slideDeckSchema } from '../../../packages/client/src/lib/slide-model';
import { symbolFromCode } from '../../../packages/client/src/lib/symbol-from-code';

describe('slide comments', () => {
  test('thread lifecycle on slide/object/text range', () => {
    const deck = blankDeck();
    const slide = deck.slides[0]!;
    const shape = slide.shapes[0]!;
    let next = addComment(slide, { anchor: 'slide', author: 'A', body: 'hi', now: 't' });
    next = addComment(next, { anchor: 'shape', shapeId: shape.id, author: 'B', body: 'obj' });
    next = addComment(next, {
      anchor: 'textRange',
      shapeId: shape.id,
      rangeStart: 0,
      rangeEnd: 4,
      author: 'C',
      body: 'range',
    });
    expect(next.comments).toHaveLength(3);
    expect(commentExcerpt(next, next.comments[2]!)).toBe(shape.text.slice(0, 4));
    const id = next.comments[0]!.id;
    next = replyToComment(next, id, 'B', 'reply');
    expect(next.comments[0]!.replies).toHaveLength(1);
    next = setCommentResolved(next, id, true);
    expect(commentCounts({ ...deck, slides: [next] })).toEqual({ open: 2, resolved: 1, total: 3 });
    next = setCommentResolved(next, id, false);
    next = deleteComment(next, id);
    expect(next.comments).toHaveLength(2);
    expect(addComment(next, { anchor: 'slide', author: 'A', body: '  ' })).toBe(next);
    // unknown shape falls back to slide anchor
    expect(
      addComment(next, { anchor: 'shape', shapeId: 'nope', author: 'A', body: 'x' }).comments.at(-1)
        ?.anchor,
    ).toBe('slide');
  });
});

describe('slide text objects', () => {
  test('text box, wordart, fields, ole', () => {
    const deck = blankDeck();
    expect(makeTextBox(true, deck).textDirection).toBe('stacked');
    const art = applyWordArt(makeTextBox(false, deck), 'neon');
    expect(art.wordArtStyle).toBe('neon');
    expect(art.textGlow).toBe(true);
    const num = makeFieldShape('slideNumber', deck);
    expect(renderField(num, 4, 9)).toBe('5');
    const date = makeFieldShape('dateTime', deck, { format: 'dmy', language: 'cs' });
    expect(renderField(date, 0, 1, new Date(2026, 11, 27))).toContain('2026');
    const fixed = { ...date, fieldAutoUpdate: false, text: '1. 1. 2027' };
    expect(renderField(fixed, 0, 1)).toBe('1. 1. 2027');
    const ole = makeOleShape('Microsoft Excel Worksheet', '', true, deck);
    expect(oleVerdict(ole).ok).toBe(true);
    expect(oleVerdict(makeTextBox(false, deck)).ok).toBe(false);
  });

  test('header/footer resolution honours title suppression', () => {
    const deck = blankDeck();
    deck.headerFooter = {
      ...deck.headerFooter,
      slideFooter: true,
      slideFooterText: 'Confidential',
      slideNumber: true,
      slideDateTime: true,
      slideDateAutoUpdate: false,
      slideDateFixedText: '27/12/2026',
    };
    expect(resolveHeaderFooter(deck, 0)).toEqual({
      dateText: '',
      footerText: '',
      slideNumberText: '',
    });
    expect(resolveHeaderFooter(deck, 2)).toEqual({
      dateText: '27/12/2026',
      footerText: 'Confidential',
      slideNumberText: '3',
    });
  });

  test('equation linear to professional', () => {
    expect(linearToProfessional('a^2 + b^2 = c^2')).toBe('a² + b² = c²');
    expect(linearToProfessional('x_i + a_0')).toBe('xᵢ + a₀');
    expect(linearToProfessional('e^(i\\pi)')).toContain('π');
    expect(linearToProfessional('(a)/(b)')).toContain('⁄');
    const eq = makeEquationShape('E = mc^2', deck0());
    expect(eq.text).toBe('E = mc²');
    expect(eq.equationLinear).toBe('E = mc^2');
  });

  test('symbols and emoji', () => {
    expect(symbolFromCode('03A9')).toBe('Ω');
    expect(symbolFromCode('U+1F600')).toBe('😀');
    expect(symbolFromCode('zz')).toBe('');
    expect(charCodeOf('Ω')).toBe('03A9');
    expect(pushRecentSymbol(['Ω', 'α'], 'α')).toEqual(['α', 'Ω']);
    expect(searchEmoji('rocket')[0]?.char).toBe('🚀');
    expect(searchEmoji('röcket')).toHaveLength(1);
  });

  test('old decks parse with defaults', () => {
    const deck = slideDeckSchema.parse({ slides: [{ id: 's1', shapes: [] }] });
    expect(deck.slides[0]?.comments).toEqual([]);
    expect(deck.headerFooter.dontShowOnTitle).toBe(true);
  });
});

function deck0() {
  return blankDeck();
}
