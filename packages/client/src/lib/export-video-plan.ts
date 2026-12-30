import { captionsToWebVtt } from './captions-to-web-vtt';
import { normalizeRecordSettings } from './normalize-record-settings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { type ExportSlidePlan } from '@dockflow/plugin-slide/functions/slide-record';

/** Video export plan: durations, resolution, cameo rect, caption track. */
export function exportVideoPlan(deck: SlideDeck) {
  const s = normalizeRecordSettings(deck.recordSettings);
  const heights = { '1080p': 1080, '720p': 720, '480p': 480 } as const;
  const height = heights[s.quality];
  const width = Math.round((height * deck.widthIn) / deck.heightIn / 2) * 2;
  let cursor = 0;
  const slides: ExportSlidePlan[] = deck.slides.map((slide, i) => {
    const timing = s.useRecordedTimings ? slide.transition.advanceAfterMs : 0;
    const narration =
      s.useRecordedNarrations && slide.recording.narrationDataUrl
        ? slide.recording.narrationDurationMs
        : 0;
    const durationMs = Math.max(500, timing || narration || s.secondsPerSlide * 1_000);
    const plan = {
      slideIndex: i,
      durationMs,
      startMs: cursor,
      hasNarration: narration > 0,
      captionOffsetMs: cursor,
    };
    cursor += durationMs;
    return plan;
  });
  const cameoW = Math.round(width * 0.22);
  const cameoH = Math.round(cameoW * 0.5625);
  const margin = Math.round(width * 0.02);
  const corner =
    deck.slides.find((sl) => sl.recording.cameo)?.recording.cameoCorner ?? 'bottomRight';
  const cameo = {
    enabled: deck.slides.some((sl) => sl.recording.cameo),
    x: corner.endsWith('Right') ? width - cameoW - margin : margin,
    y: corner.startsWith('bottom') ? height - cameoH - margin : margin,
    w: cameoW,
    h: cameoH,
  };
  const cues = deck.slides.flatMap((slide, i) =>
    slide.recording.captions.map((cue) => ({
      ...cue,
      startMs: cue.startMs + (slides[i]?.captionOffsetMs ?? 0),
      endMs: cue.endMs + (slides[i]?.captionOffsetMs ?? 0),
    })),
  );
  return {
    quality: s.quality,
    format: s.format,
    extension: s.format,
    mimeType:
      s.format === 'webm' ? 'video/webm' : s.format === 'wmv' ? 'video/x-ms-wmv' : 'video/mp4',
    width,
    height,
    totalMs: cursor,
    slides,
    cameo,
    captionsWebVtt: captionsToWebVtt(cues),
    publishTarget: s.publishTarget,
  };
}
