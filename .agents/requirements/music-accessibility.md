# Music accessibility & input (slice 24) <!-- req:music-accessibility-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:music-accessibility-0002 -->

Scope: the Accessibility & input section of `.agents/requirements/music.md` <!-- req:music-accessibility-0003 -->
(9 boxes). No new dependencies; no profile special cases — every
surface below is general customisation/data usable by all profiles.

## Pure engine — `plugins/music/functions/music-accessibility.ts` <!-- req:music-accessibility-0004 -->

- `MusicAccessibilityPrefs` + `parseAccessibilityPrefs(raw)`: <!-- req:music-accessibility-0005 -->
  junk-tolerant localStorage prefs (`dockflow.music.accessibility`):
  `announceTrackChanges` (default on), `largeTargets` (off),
  `highContrastText` (off), `palette`
  (`artwork|accent|okabe-ito|tol-bright|monochrome`, default artwork),
  `motion` (`system|reduced|full`, default system),
  `captionsEnabled` (default on).
- Colour-blind-safe palettes as data: Okabe–Ito and Paul Tol bright <!-- req:music-accessibility-0006 -->
  (published colour-blind-safe qualitative sets) plus a monochrome
  luminance ramp; `paletteColourAt(palette, fraction)` samples them.
- Contrast maths (WCAG 2.x): `contrastRatio`, `bestTextOn`, <!-- req:music-accessibility-0007 -->
  `scrimOpacityForContrast` — the opacity of a black/white scrim over
  an artwork colour needed for text to reach a target ratio, so
  Now Playing text stays artwork-independent in high-contrast mode.
- Keyboard list model: `nextListIndex(current, key, count, pageSize)` <!-- req:music-accessibility-0008 -->
  (arrows/Home/End/PageUp/PageDown, clamped, no wrap) and
  `typeaheadIndex(labels, query, from)` (diacritics-folded prefix,
  wraps once).
- Voice commands: `parseVoiceCommand(text)` — deterministic <!-- req:music-accessibility-0009 -->
  EN/CS/SK, diacritics-folded: play/resume, pause, next, previous,
  shuffle, repeat, volume up/down/set N, seek ±N seconds,
  what's playing, and `play <query>` library search. Returns a
  structured command or `null`; never guesses.
- Captions: `parseCaptions(text)` for WebVTT, SRT, Podcasting 2.0 <!-- req:music-accessibility-0010 -->
  transcript JSON (`segments[]` with `startTime`/`endTime`/`body`/
  `speaker`) and plain text (one untimed cue); cues are
  `{startSec, endSec, text, speaker}` sorted, HTML stripped,
  capped. `activeCueIndex(cues, positionSec)` binary search.
- `reducedMotionDecision(pref, systemReduced)` → `{reduced, fpsCap}`. <!-- req:music-accessibility-0011 -->

## Server — `packages/server/src/music-accessibility.ts` (auto-MCP) <!-- req:music-accessibility-0012 -->

- `music.accessibilityCatalogue` — palettes, voice-command examples, <!-- req:music-accessibility-0013 -->
  keyboard map, prefs defaults.
- `music.episodeCaptions {episodeId}` — owned episode only; fetches <!-- req:music-accessibility-0014 -->
  the feed-declared `transcriptUrl` through the SSRF-guarded
  `fetchUpstream` (2 MiB cap), parses with the shared engine,
  returns `{format, cues, source}`; plain `NOT_FOUND` when the feed
  declares no transcript (never fabricated).
- `music.parseCaptions {text}` — same parser for pasted/uploaded <!-- req:music-accessibility-0015 -->
  caption text (music videos, local files).
- `music.voiceCommand {text}` — same parser agents/panel share. <!-- req:music-accessibility-0016 -->

## Panel <!-- req:music-accessibility-0017 -->

- New **Accessibility** sidebar section (customisable like the rest): <!-- req:music-accessibility-0018 -->
  prefs toggles, palette picker with swatches, motion select,
  voice-control button (Web Speech API where the browser provides
  it; stated plainly where it does not, typed command fallback runs
  the same parser), keyboard shortcut reference, contrast readout.
- MusicPanel: polite `aria-live` region announcing track changes <!-- req:music-accessibility-0019 -->
  (title — artist) when enabled; transport buttons get large-target
  sizing (`min-h-12 min-w-12`) when `largeTargets` is on; voice
  commands execute through the existing transport/queue handlers.
- Library track lists: roving-tabindex rows — arrows/Home/End/ <!-- req:music-accessibility-0020 -->
  PageUp/PageDown move, Enter/Space plays, typeahead jumps;
  play buttons carry `Play: <title> — <artist>` labels.
  Focus ring is the shell's global `:focus-visible` ring (no
  music-specific override).
- Now Playing: colour-blind palette drives the visualizer colours <!-- req:music-accessibility-0021 -->
  when chosen; high-contrast mode puts text on a scrim computed
  from the artwork dominant colour to ≥4.5:1 and drops the blurred
  artwork wash; motion pref overrides the system setting.
- Podcasts: episodes with a transcript get a Captions toggle — <!-- req:music-accessibility-0022 -->
  cues render under the episode, the active cue follows playback
  position when that episode is playing, clicking a cue seeks.
- Car mode (Devices, slice 18) remains the large-target surface; <!-- req:music-accessibility-0023 -->
  `largeTargets` extends the same sizing to the main transport.

## Honest scope <!-- req:music-accessibility-0024 -->

- Voice recognition quality/availability is the browser's <!-- req:music-accessibility-0025 -->
  (Chrome-family Web Speech API); the parser + typed fallback are
  Dockflow's. No wake word, no always-listening.
- Captions exist only where the feed/file provides them; no <!-- req:music-accessibility-0026 -->
  speech-to-text generation (that is a dependency decision).
- Music-video captions use the same parser via paste/upload; <!-- req:music-accessibility-0027 -->
  there is no bundled caption provider.
