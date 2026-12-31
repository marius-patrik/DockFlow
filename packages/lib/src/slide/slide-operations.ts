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
export { alignShapeToSlide } from '@dockflow/lib/align-shape-to-slide';
export { arrangeShape } from '@dockflow/lib/arrange-shape';
export { deleteSlides } from '@dockflow/lib/delete-slides';
export { duplicateShape } from '@dockflow/lib/duplicate-shape';
export { duplicateSlide } from '@dockflow/lib/duplicate-slide';
export { makeChartShape } from '@dockflow/lib/make-chart-shape';
export { makeTableShape } from '@dockflow/lib/make-table-shape';
