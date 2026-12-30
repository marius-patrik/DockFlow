import { type SlideDeck, slideRecordingSchema } from '@dockflow/plugin-slide/functions/slide-model';
import { mapSlide } from './slide-record-map-slide';

/** Retake replaces narration; duration becomes the slide timing. */
export function setNarration(
  deck: SlideDeck,
  slideIndex: number,
  narration: { dataUrl: string; mime: string; durationMs: number; recordedAt?: string },
): SlideDeck {
  const durationMs = Math.max(0, Math.min(3_600_000, Math.round(narration.durationMs)));
  return mapSlide(deck, slideIndex, (slide) => ({
    ...slide,
    recording: slideRecordingSchema.parse({
      ...slide.recording,
      narrationDataUrl: narration.dataUrl.slice(0, 12_000_000),
      narrationMime: narration.mime.slice(0, 100),
      narrationDurationMs: durationMs,
      recordedAt: narration.recordedAt ?? new Date().toISOString(),
    }),
    transition:
      durationMs > 0 ? { ...slide.transition, advanceAfterMs: durationMs } : slide.transition,
  }));
}
