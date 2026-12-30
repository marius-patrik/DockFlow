import type { SlideCaptionCue } from '@dockflow/plugin-slide/functions/slide-model';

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
