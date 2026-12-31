import { describe, expect, test } from 'bun:test';
import { cleanSlideDeck } from '../../../packages/client/src/lib/clean-slide-deck';
import { inspectSlideDeck } from '../../../packages/client/src/lib/inspect-slide-deck';
import { shouldOfferRecovery } from '../../../packages/client/src/lib/should-offer-recovery';
import { slideDeckInfo } from '../../../packages/client/src/lib/slide-deck-info';
import { sortRecentPresentations } from '../../../packages/client/src/lib/sort-recent-presentations';
import {
  blankDeck,
  makeSlideShape,
  slideDeckSchema,
} from '../../../plugins/slide/functions/slide-model';

function deckWithFindings() {
  const deck = blankDeck();
  deck.properties = { ...deck.properties, author: 'Ada', keywords: 'a;b' };
  deck.slides[0]!.notes = 'secret notes';
  deck.slides.push({
    ...deck.slides[0]!,
    id: 'hidden1',
    hidden: true,
    notes: '',
    shapes: [
      makeSlideShape({ kind: 'rect', x: 39, y: 39, hidden: true }),
      makeSlideShape({ kind: 'image', imageDataUrl: 'data:image/png;base64,x' }),
      makeSlideShape({ kind: 'text', text: 'link', hyperlink: 'https://example.com' }),
    ],
  });
  return deck;
}

describe('slide file/backstage', () => {
  test('old decks parse with property/final/pin defaults', () => {
    const parsed = slideDeckSchema.parse({ title: 'Old', slides: blankDeck().slides });
    expect(parsed.properties.author).toBe('');
    expect(parsed.final).toBe(false);
    expect(parsed.pinned).toBe(false);
  });

  test('info counts slides, size and properties', () => {
    const info = slideDeckInfo(deckWithFindings());
    expect(info.slideCount).toBe(2);
    expect(info.hiddenSlides).toBe(1);
    expect(info.sizeBytes).toBe(21216);
    expect(info.properties.author).toBe('Ada');
  });

  test('inspector finds and cleans categories', () => {
    const deck = deckWithFindings();
    const findings = Object.fromEntries(inspectSlideDeck(deck).map((f) => [f.kind, f.count]));
    expect(findings.notes).toBe(1);
    expect(findings['hidden-slide']).toBe(1);
    expect(findings['hidden-shape']).toBe(1);
    expect(findings['off-slide']).toBe(1);
    expect(findings.hyperlink).toBe(1);
    expect(findings['missing-alt-text']).toBe(1);
    expect(findings.property).toBe(2);
    expect(cleanSlideDeck(deck, 'notes').slides[0]!.notes).toBe('');
    expect(cleanSlideDeck(deck, 'hidden-slide').slides).toHaveLength(1);
    expect(cleanSlideDeck(deck, 'property').properties.author).toBe('');
    const cleaned = cleanSlideDeck(deck, 'off-slide');
    expect(cleaned.slides[1]!.shapes).toHaveLength(2);
    // cleaning every slide never empties the deck
    const allHidden = { ...deck, slides: deck.slides.map((s) => ({ ...s, hidden: true })) };
    expect(cleanSlideDeck(allHidden, 'hidden-slide').slides.length).toBeGreaterThan(0);
  });

  test('recovery offered only when newer and different', () => {
    const open = blankDeck();
    const newer = { ...open, title: 'Recovered' };
    expect(
      shouldOfferRecovery(
        { deckId: 1, savedAt: Date.parse('2026-12-27T12:00:00Z'), deck: newer },
        open,
        '2026-12-27T11:00:00Z',
      ),
    ).toBe(true);
    expect(
      shouldOfferRecovery(
        { deckId: 1, savedAt: Date.parse('2026-12-27T10:00:00Z'), deck: newer },
        open,
        '2026-12-27T11:00:00Z',
      ),
    ).toBe(false);
    expect(shouldOfferRecovery({ deckId: null, savedAt: 1, deck: open }, open, null)).toBe(false);
    expect(shouldOfferRecovery(null, open, null)).toBe(false);
  });

  test('recents sort pinned first then newest', () => {
    const rows = [
      { pinned: false, updatedAt: '2026-12-27T12:00:00Z' },
      { pinned: true, updatedAt: '2026-12-20T12:00:00Z' },
      { pinned: false, updatedAt: '2026-12-26T12:00:00Z' },
    ];
    expect(sortRecentPresentations(rows).map((r) => r.updatedAt)).toEqual([
      '2026-12-20T12:00:00Z',
      '2026-12-27T12:00:00Z',
      '2026-12-26T12:00:00Z',
    ]);
  });
});
