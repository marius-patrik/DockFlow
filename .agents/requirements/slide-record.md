# Slide Record (§9, slice 19)

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [slide.md](slide.md) §9. Old decks parse unchanged (all fields defaulted). No new dependencies, no profile special cases.

## Model (`packages/client/src/lib/slide-model.ts`)

- Per slide `recording` (prefault): narration data URL + mime + duration +
  recorded-at, ink/laser strokes with per-point `tMs`, caption cues
  (`startMs`/`endMs`/`text`), cameo on/off + corner.
- Deck `recordSettings` (prefault): export quality (1080p/720p/480p),
  format (mp4/wmv/webm), use recorded timings/narrations, seconds per
  slide, camera/mic toggles, teleprompter speed + font size, publish
  target name (recorded only).

## Engine (`packages/client/src/lib/slide-record.ts`, pure)

- `recordCatalogue`, `normalizeRecordSettings`, `recordSummary`.
- Narration: `setNarration` (retake replaces; writes slide timing from
  duration), `clearNarration` (slide / all), timing clear slide/all.
- Ink: `addRecordStroke` (junk-tolerant, capped), `clearRecordInk`.
- Captions: `captionsFromTranscript` (sentence split, timed by duration
  or speaking rate), `editCaption`, `captionsToWebVtt`.
- Teleprompter: `teleprompterLines` from speaker notes.
- Session state machine: `recordSessionStep` (idle/recording/paused,
  advance, stop) — pure, UI drives MediaRecorder from it.
- Export: `exportVideoPlan` — per-slide durations (timing → narration →
  seconds-per-slide), resolution from quality + deck aspect, total,
  cameo overlay rect, caption track offset per slide, mime/extension.

## Server (`packages/server/src/presentations.ts`, auto-MCP)

- `presentations.recordCatalogue`, `presentations.recordOp`
  (settings / setNarration / clearNarration / clearAllNarration /
  clearTiming / clearAllTimings / addInk / clearInk / captions /
  editCaption / exportPlan / summary).

## Panel (`SlideRecordSection`, inspector after Slide Show)

- Record from beginning / from current slide; studio: camera preview
  (`getUserMedia`), mic via `MediaRecorder`, speaker notes +
  teleprompter (auto-scroll, speed/size), pause/resume/stop, advance
  slide while recording (segment saved per slide), retake, clear
  narration/timings slide/all, ink pad capturing timed strokes,
  captions from transcript (speech recognition when the browser offers
  it, else typed/pasted) + cue editing, export video (canvas +
  MediaRecorder, quality/format/use-timings/seconds-per-slide,
  progress + cancel, narration audio mixed when present, cameo camera
  overlay drawn in), screenshot/screen-recording entry
  (`getDisplayMedia`), audio-record insert entry (narration saved on
  slide), publish target recorded.
- EN/CS/SK keys for every label.

## Verification

Unit tests `.dev/tests/unit/slide-record.test.ts`; smoke checks in `.dev/scripts/slide-smoke.ts`.
