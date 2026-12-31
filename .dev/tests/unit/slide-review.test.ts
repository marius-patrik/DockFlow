import { describe, expect, test } from 'bun:test';
import {
  blankDeck,
  blankSlide,
  makeSlideShape,
  slideDeckSchema,
} from '../../../plugins/slide/functions/slide-model';
import {
  accessibilityCheck,
  addAutoCorrect,
  addToDictionary,
  applyAutoCorrect,
  canEditReview,
  changeSpelling,
  checkSpelling,
  cleanDocument,
  compareDecks,
  deleteReviewInk,
  detectLanguage,
  editorCheck,
  endReview,
  fixReadingOrder,
  ignoreWord,
  newReviewComment,
  nextComment,
  normalizeReviewSettings,
  resolveAllRevisions,
  reviewCatalogue,
  reviewStatistics,
  reviewSummary,
  setAltText,
  startCompare,
  thesaurusLookup,
  translateDeck,
  translateText,
} from '../../../plugins/slide/functions/slide-review';

function deckWith(text: string) {
  const deck = blankDeck();
  deck.slides[0]!.shapes = [
    makeSlideShape({ kind: 'text', role: 'title', text, x: 1, y: 0.5, w: 8, h: 1 }),
  ];
  deck.slides[0]!.notes = 'Speaker notes here';
  return slideDeckSchema.parse(deck);
}

describe('slide review engine', () => {
  test('old decks parse with review defaults; catalogue lists languages', () => {
    const deck = slideDeckSchema.parse({ slides: [{ id: 'a', shapes: [] }] });
    expect(deck.reviewSettings.proofingLanguage).toBe('en');
    expect(deck.reviewRevisions).toEqual([]);
    expect(reviewCatalogue().languages).toContain('cs');
    expect(normalizeReviewSettings(undefined).checkSpelling).toBe(true);
  });

  test('spelling flags unknown words, change/ignore/dictionary/autocorrect fix them', () => {
    let deck = deckWith('Welcom to the presntation');
    const issues = checkSpelling(deck);
    expect(issues.map((i) => i.word)).toContain('Welcom');
    expect(issues.find((i) => i.word === 'Welcom')?.suggestions).toContain('welcome');
    deck = changeSpelling(deck, 'Welcom', 'Welcome', false);
    expect(deck.slides[0]!.shapes[0]!.text).toStartWith('Welcome');
    deck = ignoreWord(deck, 'presntation', true);
    expect(
      checkSpelling(deck)
        .map((i) => i.word)
        .filter((w) => w === 'presntation'),
    ).toEqual([]);
    deck = addToDictionary(deck, 'Dockflow');
    deck = changeSpelling(deck, 'presentation', 'Dockflow', true);
    deck = addAutoCorrect(deck, 'teh', 'the');
    deck = changeSpelling(deck, 'Welcome', 'teh Welcome', false);
    deck = applyAutoCorrect(deck);
    expect(deck.slides[0]!.shapes[0]!.text).toContain('the Welcome');
  });

  test('thesaurus, statistics, translate and language detect', () => {
    expect(thesaurusLookup('important').synonyms).toContain('key');
    expect(thesaurusLookup('important').definition.length).toBeGreaterThan(0);
    const deck = deckWith('Welcome to the presentation');
    const stats = reviewStatistics(deck);
    expect(stats.slides).toBe(1);
    expect(stats.words).toBeGreaterThan(4);
    expect(stats.notesWords).toBe(3);
    expect(translateText('Welcome presentation', 'en', 'cs')).toContain('prezentace');
    expect(translateDeck(deck, 'en', 'de').slides[0]!.shapes[0]!.text).toContain('präsentation');
    expect(detectLanguage('the slide and the presentation is for the team')).toBe('en');
    expect(detectLanguage('der die und das ist für mit')).toBe('de');
  });

  test('accessibility checker finds alt/title/contrast and fixes apply', () => {
    const deck = blankDeck();
    deck.slides[0]!.shapes = [
      makeSlideShape({ kind: 'image', x: 1, y: 1, w: 3, h: 2 }),
      makeSlideShape({
        kind: 'text',
        text: 'Body text here',
        color: '#eeeeee',
        x: 1,
        y: 4,
        w: 8,
        h: 1,
      }),
      makeSlideShape({ kind: 'text', role: 'title', text: 'Title', x: 1, y: 0.5, w: 8, h: 1 }),
    ];
    let parsed = slideDeckSchema.parse(deck);
    const issues = accessibilityCheck(parsed);
    expect(issues.some((i) => i.kind === 'missing-alt-text')).toBe(true);
    expect(issues.some((i) => i.kind === 'reading-order')).toBe(true);
    expect(issues.some((i) => i.kind === 'low-contrast')).toBe(true);
    parsed = setAltText(parsed, 0, parsed.slides[0]!.shapes[0]!.id, 'Chart of growth');
    parsed = fixReadingOrder(parsed, 0);
    expect(parsed.slides[0]!.shapes[0]!.role).toBe('title');
    expect(accessibilityCheck(parsed).some((i) => i.kind === 'missing-alt-text')).toBe(false);
  });

  test('comments navigation, compare revisions, end review, ink, restrict', () => {
    let deck = deckWith('Welcome');
    deck = slideDeckSchema.parse({
      ...deck,
      slides: [deck.slides[0], blankSlide('Two')],
    });
    deck = newReviewComment(deck, 1, 'Sam', 'Check this');
    expect(nextComment(deck, 0, 1)?.slideIndex).toBe(1);
    const other = changeSpelling(deck, 'Welcome', 'Hello', true);
    expect(compareDecks(deck, other).length).toBeGreaterThan(0);
    deck = startCompare(deck, other, 'Sam');
    expect(deck.reviewSettings.compareTracking).toBe(true);
    deck = resolveAllRevisions(deck, false);
    expect(deck.slides[0]!.shapes[0]!.text).toContain('Welcome');
    deck = startCompare(deck, other, 'Sam');
    deck = endReview(deck);
    expect(deck.reviewSettings.compareTracking).toBe(false);
    expect(deck.slides[0]!.shapes[0]!.text).toContain('Hello');
    deck.slides[0]!.shapes.push(makeSlideShape({ kind: 'ink', x: 0, y: 0, w: 1, h: 1 }));
    deck = deleteReviewInk(deck, 0);
    expect(deck.slides[0]!.shapes.some((s) => s.kind === 'ink')).toBe(false);
    deck = {
      ...deck,
      reviewSettings: normalizeReviewSettings({
        ...deck.reviewSettings,
        restrictEditing: true,
        blockedAuthors: ['Mallory'],
      }),
    };
    expect(canEditReview(deck, 'Mallory')).toBe(false);
    expect(canEditReview(deck, 'Alex')).toBe(true);
  });

  test('editor scores, inspect clean and summary', () => {
    let deck = deckWith('the the very good  presentation , dont stuff');
    const editor = editorCheck(deck);
    expect(editor.issues.some((i) => i.kind === 'grammar')).toBe(true);
    expect(editor.scores.overall).toBeLessThan(100);
    deck = newReviewComment(deck, 0, 'A', 'Note');
    deck = cleanDocument(deck);
    expect(deck.slides[0]!.comments).toEqual([]);
    expect(deck.slides[0]!.notes).toBe('');
    const summary = reviewSummary(deckWith('Welcome to the presentation'));
    expect(summary.statistics.slides).toBe(1);
    expect(summary.detectedLanguage).toBe('en');
  });
});
