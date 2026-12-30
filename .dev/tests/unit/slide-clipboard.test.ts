import { describe, expect, test } from 'bun:test';
import { applyFormat } from '../../../packages/client/src/lib/apply-format';
import { captureFormat } from '../../../packages/client/src/lib/capture-format';
import { clipboardPreview } from '../../../packages/client/src/lib/clipboard-preview';
import { moveSlides } from '../../../packages/client/src/lib/move-slides';
import { parseClipboardPayload } from '../../../packages/client/src/lib/parse-clipboard-payload';
import { pastePayload } from '../../../packages/client/src/lib/paste-payload';
import { pushClipboardHistory } from '../../../packages/client/src/lib/push-clipboard-history';
import { serializeClipboardPayload } from '../../../packages/client/src/lib/serialize-clipboard-payload';
import { shapeToSvgPicture } from '../../../packages/client/src/lib/shape-to-svg-picture';
import { shapesPayload } from '../../../packages/client/src/lib/shapes-payload';
import {
  blankDeck,
  blankSlide,
  makeSlideShape,
} from '../../../packages/client/src/lib/slide-model';
import { slidesPayload } from '../../../packages/client/src/lib/slides-payload';

describe('slide clipboard', () => {
  test('payload round-trips and junk is refused', () => {
    const deck = blankDeck();
    const payload = shapesPayload(deck.slides[0]!.shapes, deck.theme);
    expect(parseClipboardPayload(serializeClipboardPayload(payload))).toEqual(payload);
    expect(parseClipboardPayload('hello')).toBeNull();
    expect(parseClipboardPayload('dockflow-slide-clipboard:{bad')).toBeNull();
    expect(parseClipboardPayload('dockflow-slide-clipboard:{"kind":"shapes"}')).toBeNull();
  });

  test('paste shapes offsets, regenerates ids and clears role', () => {
    const deck = blankDeck();
    const shape = makeSlideShape({ kind: 'rect', role: 'title', x: 1, y: 2, fill: '#ff0000' });
    const result = pastePayload(deck, 0, shapesPayload([shape], deck.theme));
    const pasted = result.deck.slides[0]!.shapes.at(-1);
    expect(pasted?.id).not.toBe(shape.id);
    expect(pasted?.x).toBeCloseTo(1.3);
    expect(pasted?.role).toBe('none');
    expect(result.selectedShapeId).toBe(pasted?.id ?? null);
  });

  test('destination-theme paste remaps theme colours and fonts', () => {
    const source = {
      ...blankDeck(),
      theme: { ...blankDeck().theme, headingFont: 'Arial', bodyFont: 'Calibri' },
    };
    const destination = {
      ...blankDeck(),
      theme: {
        ...blankDeck().theme,
        name: 'Dest',
        background: '#000000',
        text: '#eeeeee',
        accent: '#00ff00',
        headingFont: 'Georgia',
        bodyFont: 'Verdana',
      },
    };
    const shape = makeSlideShape({
      kind: 'text',
      text: 'Hi',
      color: source.theme.text,
      fill: source.theme.accent,
      fontFamily: source.theme.bodyFont,
    });
    const keep = pastePayload(destination, 0, shapesPayload([shape], source.theme));
    expect(keep.deck.slides[0]!.shapes.at(-1)?.color).toBe(source.theme.text);
    const themed = pastePayload(
      destination,
      0,
      shapesPayload([shape], source.theme),
      'destination-theme',
    );
    const pasted = themed.deck.slides[0]!.shapes.at(-1);
    expect(pasted?.color).toBe('#eeeeee');
    expect(pasted?.fill).toBe('#00ff00');
    expect(pasted?.fontFamily).toBe('Verdana');
  });

  test('paste slides between presentations inserts after current', () => {
    const deck = { ...blankDeck(), slides: [blankSlide('A'), blankSlide('B')] };
    const other = blankDeck();
    const result = pastePayload(deck, 0, slidesPayload(other.slides, other.theme));
    expect(result.deck.slides).toHaveLength(3);
    expect(result.slideIndex).toBe(1);
    expect(result.deck.slides[1]!.id).not.toBe(other.slides[0]!.id);
  });

  test('picture and unformatted-text paste modes', () => {
    const deck = blankDeck();
    const shape = makeSlideShape({ kind: 'rect', text: 'Box', fill: '#123456' });
    const picture = pastePayload(deck, 0, shapesPayload([shape], deck.theme), 'picture');
    expect(picture.deck.slides[0]!.shapes.at(-1)?.kind).toBe('image');
    expect(picture.deck.slides[0]!.shapes.at(-1)?.imageDataUrl).toStartWith('data:image/svg+xml');
    const plain = pastePayload(deck, 0, shapesPayload([shape], deck.theme), 'unformatted-text');
    expect(plain.deck.slides[0]!.shapes.at(-1)?.text).toBe('Box');
    expect(plain.deck.slides[0]!.shapes.at(-1)?.fill).toBe('transparent');
    const text = pastePayload(deck, 0, { kind: 'text', text: 'from browser' });
    expect(text.deck.slides[0]!.shapes.at(-1)?.text).toBe('from browser');
  });

  test('format painter captures and applies formatting only', () => {
    const source = makeSlideShape({
      kind: 'text',
      text: 'A',
      bold: true,
      fontSize: 40,
      color: '#ff0000',
      fill: '#00ff00',
    });
    const target = makeSlideShape({ kind: 'rect', text: 'B', x: 5 });
    const painted = applyFormat(target, captureFormat(source));
    expect(painted.bold).toBe(true);
    expect(painted.fontSize).toBe(40);
    expect(painted.text).toBe('B');
    expect(painted.x).toBe(5);
    expect(painted.kind).toBe('rect');
  });

  test('copy as picture escapes text', () => {
    const picture = shapeToSvgPicture(
      makeSlideShape({ kind: 'text', text: '<b>&"x"</b>', name: 'T' }),
    );
    expect(picture.kind).toBe('image');
    expect(decodeURIComponent(picture.imageDataUrl ?? '')).toContain('&lt;b&gt;&amp;');
  });

  test('history dedupes, caps and previews', () => {
    let history = pushClipboardHistory([], { kind: 'text', text: 'one' });
    history = pushClipboardHistory(history, { kind: 'text', text: 'one' });
    expect(history).toHaveLength(1);
    for (let i = 0; i < 30; i++) {
      history = pushClipboardHistory(history, { kind: 'text', text: `item ${i}` });
    }
    expect(history).toHaveLength(24);
    expect(clipboardPreview({ kind: 'text', text: 'hello' })).toBe('hello');
    expect(clipboardPreview(slidesPayload(blankDeck().slides, blankDeck().theme))).toContain(
      '1 slide',
    );
  });

  test('moveSlides moves a selected block preserving order', () => {
    const deck = {
      ...blankDeck(),
      slides: [blankSlide('A'), blankSlide('B'), blankSlide('C'), blankSlide('D')],
    };
    const titles = (d: typeof deck) =>
      d.slides.map((s) => s.shapes.find((sh) => sh.role === 'title')?.text);
    expect(titles(moveSlides(deck, [0, 1], 4))).toEqual(['C', 'D', 'A', 'B']);
    expect(titles(moveSlides(deck, [3], 0))).toEqual(['D', 'A', 'B', 'C']);
    expect(titles(moveSlides(deck, [1, 2], 2))).toEqual(['A', 'B', 'C', 'D']);
  });
});
