# Plan + contract: Slide §8 Slide Show (slice 18)

Status: built (2026-12-28), stacked on slice 17.
Parity 212 checked / 385 open.
No new dependencies, no profile special cases.

## Scope

- Set Up Slide Show: show type (presented by speaker full screen /
  browsed by individual window / browsed at kiosk full screen loop
  Esc-only), loop continuously until Esc, show without narration,
  show without animation, disable hardware graphics acceleration
  (recorded), slides all / from-to range / custom show, advance
  manually / using timings, multiple monitors (show-on display,
  presenter-view toggle, resolution, swap views recorded).
- Custom Slide Show: create named show (subset/order), edit, copy,
  remove, show; builds on slice-12 `customShows`.
- Hide Slide honoured by the show sequence; hidden slides stay
  reachable by typed number / hyperlink jump.
- Rehearse Timings: per-slide timer model, pause/restart/next,
  slide + total time, keep (writes `advanceAfterMs`) / discard.
- Play narrations / use timings / show media controls toggles.
- Presenter View: current slide, next preview, notes, elapsed
  timer + clock, thumbnails grid (see all / return), pen / laser /
  highlighter / eraser, black/white screen, zoom magnifier,
  captions toggle + language + position, audience controls,
  end show.
- Slideshow navigation: click, arrows, PageUp/Down, space, Enter,
  mouse wheel, touch swipe; type slide number + Enter jump;
  right-click menu (next/previous, see all, zoom, pen, screen,
  captions, end); laser (Ctrl+click hold), pen Ctrl+P, highlighter,
  arrow Ctrl+A, eraser Ctrl+E, hide pointer Ctrl+H/U; black B/.,
  white W/,, pause S/+; ink annotations keep/discard on exit;
  media controls toggle recorded for hover controls.
- Captions bar from slide notes when captions on (live speech
  recognition, cameo live camera, Teams/online presenting and
  true second-screen output stay open, annotated).
- Accessibility: aria-live slide announcements, keyboard-only
  navigation throughout present mode.

## Model

Deck gains `showSettings` (defaulted): type, loop, withoutNarration,
withoutAnimation, disableHardwareAcceleration, slidesMode
(all/range/custom), rangeFrom, rangeTo, customShowName, advanceMode
(manual/timings), presenterView, showOnDisplay, resolution,
playNarrations, useTimings, showMediaControls, captions,
captionLanguage, spokenLanguage, captionPosition, captionFontSize.
Old decks parse unchanged.

## Engine / server / panel

Pure engine `packages/client/src/lib/slide-show.ts`: settings normalize, show
sequence resolution (hidden/range/custom), custom-show CRUD ops,
navigation key map, number-jump resolution, rehearse-timing
session + keep/discard application, presenter model
(current/next/notes), pointer-tool + ink stroke model with
keep/discard, captions text derivation, show summary. Server
procedures (auto-MCP): `presentations.showCatalogue`, `showOp`
(settings/customCreate/customEdit/customCopy/customRemove/
sequence/rehearseKeep/presenter). Panel: Slide Show inspector
section (setup, custom shows, rehearse entry, toggles) and
present-mode upgrades in SlidePanel (sequence/loop/kiosk,
presenter view, pointer tools + ink, black/white/pause, number
jump, wheel/swipe, context menu, captions, aria-live). EN/CS/SK.

## Verification

Unit tests for engine; slide-smoke checks (sequence hidden/range/
custom, custom CRUD, rehearse keep, key map, presenter model);
Biome on touched files; bun-build section + server. Full
tsc/headless under parallel load is integration debt.
