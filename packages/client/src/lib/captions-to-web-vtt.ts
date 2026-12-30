import type { SlideCaptionCue } from '@dockflow/plugin-slide/functions/slide-model';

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
