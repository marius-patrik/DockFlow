# Slide Record (§9, slice 19) <!-- req:slide-record-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [slide.md](slide.md) §9. Old decks parse unchanged (all fields defaulted). No new dependencies, no profile special cases. <!-- req:slide-record-0002 -->

## Model (`plugins/slide/functions/slide-model.ts`) <!-- req:slide-record-0003 -->

- Per slide `recording` (prefault): narration data URL + mime + duration + <!-- req:slide-record-0004 -->
  recorded-at, ink/laser strokes with per-point `tMs`, caption cues
  (`startMs`/`endMs`/`text`), cameo on/off + corner.
- Deck `recordSettings` (prefault): export quality (1080p/720p/480p), <!-- req:slide-record-0005 -->
  format (mp4/wmv/webm), use recorded timings/narrations, seconds per
  slide, camera/mic toggles, teleprompter speed + font size, publish
  target name (recorded only).

## Engine (`plugins/slide/functions/slide-record.ts`, pure) <!-- req:slide-record-0006 -->

- `recordCatalogue`, `normalizeRecordSettings`, `recordSummary`. <!-- req:slide-record-0007 -->
- Narration: `setNarration` (retake replaces; writes slide timing from <!-- req:slide-record-0008 -->
  duration), `clearNarration` (slide / all), timing clear slide/all.
- Ink: `addRecordStroke` (junk-tolerant, capped), `clearRecordInk`. <!-- req:slide-record-0009 -->
- Captions: `captionsFromTranscript` (sentence split, timed by duration <!-- req:slide-record-0010 -->
  or speaking rate), `editCaption`, `captionsToWebVtt`.
- Teleprompter: `teleprompterLines` from speaker notes. <!-- req:slide-record-0011 -->
- Session state machine: `recordSessionStep` (idle/recording/paused, <!-- req:slide-record-0012 -->
  advance, stop) — pure, UI drives MediaRecorder from it.
- Export: `exportVideoPlan` — per-slide durations (timing → narration → <!-- req:slide-record-0013 -->
  seconds-per-slide), resolution from quality + deck aspect, total,
  cameo overlay rect, caption track offset per slide, mime/extension.

## Server (`packages/server/src/presentations.ts`, auto-MCP) <!-- req:slide-record-0014 -->

- `presentations.recordCatalogue`, `presentations.recordOp` <!-- req:slide-record-0015 -->
  (settings / setNarration / clearNarration / clearAllNarration /
  clearTiming / clearAllTimings / addInk / clearInk / captions /
  editCaption / exportPlan / summary).

## Panel (`SlideRecordSection`, inspector after Slide Show) <!-- req:slide-record-0016 -->

- Record from beginning / from current slide; studio: camera preview <!-- req:slide-record-0017 -->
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
- EN/CS/SK keys for every label. <!-- req:slide-record-0018 -->

## Verification <!-- req:slide-record-0019 -->

Unit tests `.dev/tests/unit/slide-record.test.ts`; smoke checks in `.dev/scripts/slide-smoke.ts`. <!-- req:slide-record-0020 -->
