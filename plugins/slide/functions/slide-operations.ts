export type ArrangeMode = 'front' | 'forward' | 'backward' | 'back';

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export interface SlideStatistics {
  slides: number;
  hiddenSlides: number;
  shapes: number;
  words: number;
  notesWords: number;
  tables: number;
  charts: number;
  images: number;
}
