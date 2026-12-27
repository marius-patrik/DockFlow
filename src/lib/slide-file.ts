import type { SlideDeck } from './slide-model';
import { slideStatistics } from './slide-operations';

/** §1 File/Backstage pure logic: Info readout, Document Inspector,
 * AutoRecover decision. Shared client/server; server procedures wrap it. */

export interface SlideDeckInfo {
  title: string;
  slideCount: number;
  hiddenSlides: number;
  shapeCount: number;
  wordCount: number;
  notesSlides: number;
  tables: number;
  charts: number;
  images: number;
  /** Serialised deck size — the stored document size. */
  sizeBytes: number;
  final: boolean;
  pinned: boolean;
  properties: SlideDeck['properties'];
}

export function slideDeckInfo(deck: SlideDeck): SlideDeckInfo {
  const stats = slideStatistics(deck);
  return {
    title: deck.title,
    slideCount: stats.slides,
    hiddenSlides: stats.hiddenSlides,
    shapeCount: stats.shapes,
    wordCount: stats.words,
    notesSlides: deck.slides.filter((sl) => sl.notes.trim()).length,
    tables: stats.tables,
    charts: stats.charts,
    images: stats.images,
    sizeBytes: new TextEncoder().encode(JSON.stringify(deck)).length,
    final: deck.final,
    pinned: deck.pinned,
    properties: deck.properties,
  };
}

export interface InspectorFinding {
  kind:
    | 'notes'
    | 'hidden-slide'
    | 'hidden-shape'
    | 'off-slide'
    | 'hyperlink'
    | 'missing-alt-text'
    | 'embedded-image'
    | 'property';
  label: string;
  count: number;
  removable: boolean;
}

/** Document Inspector report, PowerPoint categories mapped to the deck model. */
export function inspectSlideDeck(deck: SlideDeck): InspectorFinding[] {
  let notes = 0;
  let hiddenSlides = 0;
  let hiddenShapes = 0;
  let offSlide = 0;
  let hyperlinks = 0;
  let missingAlt = 0;
  let images = 0;
  for (const slide of deck.slides) {
    if (slide.notes.trim()) notes += 1;
    if (slide.hidden) hiddenSlides += 1;
    for (const shape of slide.shapes) {
      if (shape.hidden) hiddenShapes += 1;
      if (
        shape.x + shape.w <= 0 ||
        shape.y + shape.h <= 0 ||
        shape.x >= deck.widthIn ||
        shape.y >= deck.heightIn
      )
        offSlide += 1;
      if (shape.hyperlink) hyperlinks += 1;
      if (shape.kind === 'image') {
        images += 1;
        if (!shape.altText.trim()) missingAlt += 1;
      }
    }
  }
  const propertyCount = Object.values(deck.properties).filter((v) => v.trim()).length;
  const findings: InspectorFinding[] = [
    { kind: 'notes', label: 'Speaker notes', count: notes, removable: true },
    { kind: 'hidden-slide', label: 'Hidden slides', count: hiddenSlides, removable: true },
    { kind: 'hidden-shape', label: 'Hidden shapes', count: hiddenShapes, removable: true },
    { kind: 'off-slide', label: 'Off-slide content', count: offSlide, removable: true },
    { kind: 'hyperlink', label: 'Hyperlinks', count: hyperlinks, removable: false },
    {
      kind: 'missing-alt-text',
      label: 'Images without alt text',
      count: missingAlt,
      removable: false,
    },
    { kind: 'embedded-image', label: 'Embedded images', count: images, removable: false },
    { kind: 'property', label: 'Document properties set', count: propertyCount, removable: true },
  ];
  return findings;
}

/** Remove-all for one inspector category; returns a new deck. */
export function cleanSlideDeck(deck: SlideDeck, kind: InspectorFinding['kind']): SlideDeck {
  switch (kind) {
    case 'notes':
      return { ...deck, slides: deck.slides.map((s) => ({ ...s, notes: '' })) };
    case 'hidden-slide': {
      const kept = deck.slides.filter((s) => !s.hidden);
      return {
        ...deck,
        slides: kept.length ? kept : deck.slides.map((s) => ({ ...s, hidden: false })),
      };
    }
    case 'hidden-shape':
      return {
        ...deck,
        slides: deck.slides.map((s) => ({ ...s, shapes: s.shapes.filter((sh) => !sh.hidden) })),
      };
    case 'off-slide':
      return {
        ...deck,
        slides: deck.slides.map((s) => ({
          ...s,
          shapes: s.shapes.filter(
            (sh) =>
              sh.x + sh.w > 0 && sh.y + sh.h > 0 && sh.x < deck.widthIn && sh.y < deck.heightIn,
          ),
        })),
      };
    case 'property':
      return {
        ...deck,
        properties: {
          author: '',
          subject: '',
          keywords: '',
          comments: '',
          category: '',
          status: '',
          company: '',
        },
      };
    default:
      return deck;
  }
}

export interface RecoverySnapshot {
  deckId: number | null;
  savedAt: number;
  deck: SlideDeck;
}

/** Offer recovery only when the snapshot is newer than the last server save
 * (or the deck was never saved) and actually differs from the open deck. */
export function shouldOfferRecovery(
  snapshot: RecoverySnapshot | null,
  openDeck: SlideDeck,
  serverUpdatedAt: string | null,
): boolean {
  if (!snapshot) return false;
  if (serverUpdatedAt && snapshot.savedAt <= Date.parse(serverUpdatedAt)) return false;
  return JSON.stringify(snapshot.deck) !== JSON.stringify(openDeck);
}

/** Recent list order: pinned first, then most recently modified. */
export function sortRecentPresentations<T extends { pinned: boolean; updatedAt: string }>(
  rows: T[],
): T[] {
  return [...rows].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}
