import type { Slide, SlideShape } from '../slide-model';

export function mapShape(slide: Slide, shapeId: string, fn: (s: SlideShape) => SlideShape): Slide {
  return { ...slide, shapes: slide.shapes.map((s) => (s.id === shapeId ? fn(s) : s)) };
}
