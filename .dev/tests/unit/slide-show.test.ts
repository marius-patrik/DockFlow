import { describe, expect, test } from 'bun:test';
import { blankDeck, blankSlide } from '../../../packages/client/src/lib/slide-model';
import {
  captionText,
  clearTimings,
  copyCustomShow,
  createCustomShow,
  jumpToSlideNumber,
  keepShowInk,
  normalizeShowSettings,
  presenterModel,
  rehearseKeep,
  removeCustomShow,
  showKeyAction,
  showSequence,
  showSummary,
} from '../../../packages/client/src/lib/slide-show';

function deck3() {
  const deck = blankDeck();
  deck.slides = [blankSlide('A'), blankSlide('B'), blankSlide('C')];
  deck.slides[1]!.hidden = true;
  return deck;
}

describe('slide show engine', () => {
  test('sequence excludes hidden, range and custom honoured', () => {
    const deck = deck3();
    expect(showSequence(deck)).toEqual([0, 2]);
    deck.showSettings = normalizeShowSettings({ slidesMode: 'range', rangeFrom: 3, rangeTo: 3 });
    expect(showSequence(deck)).toEqual([2]);
    const custom = createCustomShow(deck, 'Short', [deck.slides[2]!.id, deck.slides[0]!.id]);
    custom.showSettings = normalizeShowSettings({ slidesMode: 'custom', customShowName: 'Short' });
    expect(showSequence(custom)).toEqual([2, 0]);
  });

  test('custom show copy/remove, kiosk forces loop', () => {
    let deck = createCustomShow(deck3(), 'S', []);
    deck = copyCustomShow(deck, 'S');
    expect(deck.customShows.map((c) => c.name)).toEqual(['S', 'S copy']);
    deck = removeCustomShow(deck, 'S');
    expect(deck.customShows).toHaveLength(1);
    expect(normalizeShowSettings({ type: 'kiosk' }).loop).toBe(true);
  });

  test('key map and number jump reaches hidden', () => {
    expect(showKeyAction('PageDown')).toBe('next');
    expect(showKeyAction('.')).toBe('black');
    expect(showKeyAction(',', false)).toBe('white');
    expect(showKeyAction('p', true)).toBe('pen');
    expect(showKeyAction('h', true)).toBe('hidePointer');
    expect(jumpToSlideNumber(deck3(), '2')).toBe(1);
    expect(jumpToSlideNumber(deck3(), '9')).toBeNull();
  });

  test('rehearse keep writes timings, clear removes', () => {
    const kept = rehearseKeep(deck3(), { timings: { 0: 5000, 2: 3000 }, totalMs: 8000 });
    expect(kept.slides[0]!.transition.advanceAfterMs).toBe(5000);
    expect(clearTimings(kept).slides[0]!.transition.advanceAfterMs).toBe(0);
  });

  test('presenter model, captions, ink keep, summary', () => {
    const deck = deck3();
    deck.slides[0]!.notes = 'Hello audience\nmore';
    deck.showSettings = normalizeShowSettings({ captions: true, presenterView: true });
    const model = presenterModel(deck, 0);
    expect(model.nextIndex).toBe(2);
    expect(model.total).toBe(2);
    expect(captionText(deck, 0)).toBe('Hello audience');
    const inked = keepShowInk(deck, [
      {
        slideIndex: 0,
        tool: 'pen',
        color: '#ff0000',
        points: [
          { x: 0.1, y: 0.1 },
          { x: 0.2, y: 0.2 },
        ],
      },
    ]);
    expect(inked.slides[0]!.shapes.at(-1)?.kind).toBe('ink');
    expect(showSummary(deck)).toContain('presenter view');
  });
});
