# Plan + contract: Slide §3.6 Media (slice 14)

Status: built (2026-12-27), merge-pending stacked on slice 13.
Parity 141 checked / 455 open.
No new dependencies, no profile special cases.

## Scope

- Video/audio from device (file picker, embedded data URL) and
  online embed (YouTube/Vimeo/direct media URL classified, unsafe
  schemes refused); stock video catalogue + search (provider
  acquisition status-only, same honesty rule as stock images).
- Audio record in-place (MediaRecorder), screen recording
  (getDisplayMedia, pointer/audio toggles recorded), cameo live
  camera placeholder (getUserMedia preview, shape/format/effects
  recorded on the shape).
- Playback controls on slide (native controls: play/pause, seek,
  volume, mute, fullscreen), trim start/end, fade in/out, poster
  frame (image/reset), playback options (start on click /
  automatically / in click sequence, loop, rewind after playing,
  hide when not playing, play across slides, volume).
- Captions: WebVTT parse (cues, cue-at-time), show/hide toggle,
  caption track on the media element.
- Alt text for media (existing shape field, surfaced in section).
- Animated GIF insert + playback; SVG insert + convert to shapes
  (rect/circle/ellipse/line/text basics from SVG markup).
- Linked vs embedded management: deck media inventory with size
  estimates, break-link (drops source, keeps poster/placeholder).

## Model

New shape kinds `video`, `audio`, `cameo`. Defaulted fields:
`mediaSource` (data URL / URL / embed id), `mediaKind`
(embedded/linked/online/recorded/screen/cameo), `mediaMime`,
`mediaDurationSec`, `mediaTrimStartSec`, `mediaTrimEndSec`
(0 = to end), `mediaFadeInSec`, `mediaFadeOutSec`,
`mediaPosterDataUrl`, `mediaStart`
(onClick/automatically/inClickSequence), `mediaLoop`,
`mediaRewind`, `mediaHideWhenNotPlaying`, `mediaPlayAcrossSlides`,
`mediaVolume`, `mediaMuted`, `mediaCaptionsVtt`,
`mediaCaptionsShown`, `mediaCaptionLabel`, `cameoShape`,
`cameoEffect`. Old decks parse unchanged.

## Engine / server / panel

Pure engine `src/lib/slide-media.ts`: format catalogue, source
classification (YouTube/Vimeo/direct/unsafe), stock catalogue +
diacritics-folded search, trim/fade validation + effective
duration, playback plan, WebVTT parse + cue-at, media inventory +
size estimate + break-link, SVG→shapes, shape factories.
Server procedures (auto-MCP): `presentations.mediaCatalogue`,
`insertMedia`, `mediaOp`.
Panel: Media inspector section (insert file/URL/stock/record/
screen/cameo/GIF/SVG; selected-media trim/fade/poster/playback/
captions/alt/link management). Canvas renders real
`<video>`/`<audio>` with controls, poster, loop, captions track.
EN/CS/SK strings. PPTX: media exports as poster/placeholder shape
named for the media with its source link; embedded bytes stay in
the deck model (round-trip fidelity §23).

## Verification

Unit tests for engine; slide-smoke checks (media shapes survive
deck parse + PPTX export, captions/trim/inventory); Biome on
touched files; bun-build section + server. Full tsc/headless
under parallel load is integration debt.
