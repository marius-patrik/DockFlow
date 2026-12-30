import type { SlideDeck, SlideRecordStroke } from '@dockflow/plugin-slide/functions/slide-model';
import { mapSlide } from './slide-record-map-slide';

export function addRecordStroke(
  deck: SlideDeck,
  slideIndex: number,
  stroke: SlideRecordStroke,
): SlideDeck {
  const points = (stroke.points ?? [])
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .slice(0, 2_000)
    .map((p) => ({
      x: Math.min(1, Math.max(0, p.x)),
      y: Math.min(1, Math.max(0, p.y)),
      tMs: Math.max(0, Math.round(p.tMs || 0)),
    }));
  if (points.length < 2) return deck;
  return mapSlide(deck, slideIndex, (slide) => ({
    ...slide,
    recording: {
      ...slide.recording,
      strokes: [
        ...slide.recording.strokes,
        { tool: stroke.tool, color: stroke.color.slice(0, 32), points },
      ].slice(0, 500),
    },
  }));
}
