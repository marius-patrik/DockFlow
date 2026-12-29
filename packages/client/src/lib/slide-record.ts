import {
  type SlideCaptionCue,
  type SlideDeck,
  type SlideRecordSettings,
  type SlideRecordStroke,
  slideRecordingSchema,
  slideRecordSettingsSchema,
} from './slide-model';
import { clearTimings } from './slide-show';

/** Record engine (slice 19, §9): narration, timings, ink, captions,
 * teleprompter, session state machine, video export plan. Pure. */

export function normalizeRecordSettings(
  raw: Partial<SlideRecordSettings> | undefined,
): SlideRecordSettings {
  const parsed = slideRecordSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : slideRecordSettingsSchema.parse({});
}

export function recordCatalogue() {
  return {
    qualities: ['1080p', '720p', '480p'],
    formats: ['mp4', 'wmv', 'webm'],
    cameoCorners: ['bottomRight', 'bottomLeft', 'topRight', 'topLeft'],
    strokeTools: ['pen', 'highlighter', 'laser'],
    resolutions: { '1080p': [1920, 1080], '720p': [1280, 720], '480p': [854, 480] },
  };
}

function mapSlide(
  deck: SlideDeck,
  index: number,
  fn: (s: SlideDeck['slides'][number]) => SlideDeck['slides'][number],
): SlideDeck {
  return { ...deck, slides: deck.slides.map((s, i) => (i === index ? fn(s) : s)) };
}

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

export function clearNarration(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      slideIndex === undefined || i === slideIndex
        ? {
            ...slide,
            recording: {
              ...slide.recording,
              narrationDataUrl: '',
              narrationMime: '',
              narrationDurationMs: 0,
              recordedAt: '',
            },
          }
        : slide,
    ),
  };
}

export function clearRecordTiming(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return clearTimings(deck, slideIndex);
}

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

export function clearRecordInk(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      slideIndex === undefined || i === slideIndex
        ? { ...slide, recording: { ...slide.recording, strokes: [] } }
        : slide,
    ),
  };
}

/** Sentence cues timed across the narration (or ~150 wpm estimate). */
export function captionsFromTranscript(transcript: string, durationMs = 0): SlideCaptionCue[] {
  const sentences = transcript
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 1_000);
  if (!sentences.length) return [];
  const words = sentences.map((s) => Math.max(1, s.split(' ').length));
  const totalWords = words.reduce((a, b) => a + b, 0);
  const totalMs = durationMs > 0 ? durationMs : Math.round((totalWords / 150) * 60_000);
  let cursor = 0;
  return sentences.map((text, i) => {
    const span = Math.max(400, Math.round(((words[i] ?? 0) / totalWords) * totalMs));
    const cue = {
      startMs: cursor,
      endMs: Math.min(totalMs, cursor + span),
      text: text.slice(0, 500),
    };
    cursor = cue.endMs;
    return cue;
  });
}

export function setCaptions(
  deck: SlideDeck,
  slideIndex: number,
  captions: SlideCaptionCue[],
): SlideDeck {
  return mapSlide(deck, slideIndex, (slide) => ({
    ...slide,
    recording: { ...slide.recording, captions: captions.slice(0, 1_000) },
  }));
}

export function editCaption(
  deck: SlideDeck,
  slideIndex: number,
  cueIndex: number,
  text: string,
): SlideDeck {
  return mapSlide(deck, slideIndex, (slide) => ({
    ...slide,
    recording: {
      ...slide.recording,
      captions: slide.recording.captions.map((cue, i) =>
        i === cueIndex ? { ...cue, text: text.slice(0, 500) } : cue,
      ),
    },
  }));
}

function vttTime(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1_000);
  const milli = total % 1_000;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(milli, 3)}`;
}

export function captionsToWebVtt(cues: SlideCaptionCue[], offsetMs = 0): string {
  const body = cues
    .filter((c) => c.text.trim())
    .map(
      (c) =>
        `${vttTime(c.startMs + offsetMs)} --> ${vttTime(Math.max(c.endMs, c.startMs + 1) + offsetMs)}\n${c.text.trim()}`,
    )
    .join('\n\n');
  return `WEBVTT\n\n${body}${body ? '\n' : ''}`;
}

/** Teleprompter lines: notes split into readable chunks. */
export function teleprompterLines(notes: string): string[] {
  return notes
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter(Boolean);
}

export type RecordSessionState = 'idle' | 'recording' | 'paused';
export interface RecordSession {
  state: RecordSessionState;
  slideIndex: number;
  elapsedMs: number;
}

/** Pure session transitions; the panel drives MediaRecorder from these. */
export function recordSessionStep(
  session: RecordSession,
  action: 'start' | 'pause' | 'resume' | 'advance' | 'stop',
  slideCount: number,
  startIndex = 0,
): RecordSession {
  switch (action) {
    case 'start':
      return { state: 'recording', slideIndex: Math.min(startIndex, slideCount - 1), elapsedMs: 0 };
    case 'pause':
      return session.state === 'recording' ? { ...session, state: 'paused' } : session;
    case 'resume':
      return session.state === 'paused' ? { ...session, state: 'recording' } : session;
    case 'advance':
      return session.state === 'idle'
        ? session
        : {
            ...session,
            slideIndex: Math.min(session.slideIndex + 1, slideCount - 1),
            elapsedMs: 0,
          };
    case 'stop':
      return { state: 'idle', slideIndex: session.slideIndex, elapsedMs: 0 };
  }
}

export interface ExportSlidePlan {
  slideIndex: number;
  durationMs: number;
  startMs: number;
  hasNarration: boolean;
  captionOffsetMs: number;
}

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

export function recordSummary(deck: SlideDeck): string {
  const narrated = deck.slides.filter((s) => s.recording.narrationDataUrl).length;
  const timed = deck.slides.filter((s) => s.transition.advanceAfterMs > 0).length;
  const plan = exportVideoPlan(deck);
  return `${narrated}/${deck.slides.length} narrated, ${timed} timed, export ${plan.quality} ${plan.format} ${Math.round(plan.totalMs / 1000)}s`;
}
