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
export { alignShapeToSlide } from '../../../packages/client/src/lib/align-shape-to-slide';
export { arrangeShape } from '../../../packages/client/src/lib/arrange-shape';
export { deleteSlides } from '../../../packages/client/src/lib/delete-slides';
export { duplicateShape } from '../../../packages/client/src/lib/duplicate-shape';
export { duplicateSlide } from '../../../packages/client/src/lib/duplicate-slide';
export { makeChartShape } from '../../../packages/client/src/lib/make-chart-shape';
export { makeTableShape } from '../../../packages/client/src/lib/make-table-shape';
