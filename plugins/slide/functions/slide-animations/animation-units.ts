import type { SlideAnimationEntry, SlideShape } from '../slide-model';
import { shapeDisplayName } from './shape-display-name';

/** Text/chart/SmartArt unit splitting for sequence options. */
export function animationUnits(shape: SlideShape, entry: SlideAnimationEntry): string[] {
  if (entry.sequence === 'by-word') return shape.text.split(/\s+/).filter(Boolean);
  if (entry.sequence === 'by-letter') return [...shape.text.replace(/\s/g, '')];
  if (entry.sequence === 'by-paragraph' || entry.sequence === 'by-level')
    return shape.text.split('\n').filter((l) => l.trim().length > 0);
  if (entry.sequence === 'by-series')
    return shape.chart?.series.map((s) => s.name) ?? [shapeDisplayName(shape)];
  if (entry.sequence === 'by-category') return shape.chart?.categories ?? [shapeDisplayName(shape)];
  if (entry.sequence === 'by-element')
    return (shape.chart?.series ?? []).flatMap((s) =>
      (shape.chart?.categories ?? []).map((c) => `${s.name}: ${c}`),
    );
  if (entry.sequence === 'one-by-one')
    return shape.smartArtItems.length > 0 ? shape.smartArtItems : [shapeDisplayName(shape)];
  return [shapeDisplayName(shape)];
}
