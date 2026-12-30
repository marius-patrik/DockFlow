import type { SlideDeck } from './slide-model';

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

export interface RecoverySnapshot {
  deckId: number | null;
  savedAt: number;
  deck: SlideDeck;
}
export { shouldOfferRecovery } from '../../../packages/client/src/lib/should-offer-recovery';
