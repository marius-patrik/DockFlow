# Slide §8 Slide Show (slice 18) <!-- req:slide-show-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:slide-show-0002 -->

## Scope <!-- req:slide-show-0003 -->

- Set Up Slide Show: show type (presented by speaker full screen / <!-- req:slide-show-0004 -->
  browsed by individual window / browsed at kiosk full screen loop
  Esc-only), loop continuously until Esc, show without narration,
  show without animation, disable hardware graphics acceleration
  (recorded), slides all / from-to range / custom show, advance
  manually / using timings, multiple monitors (show-on display,
  presenter-view toggle, resolution, swap views recorded).
- Custom Slide Show: create named show (subset/order), edit, copy, <!-- req:slide-show-0005 -->
  remove, show; builds on slice-12 `customShows`.
- Hide Slide honoured by the show sequence; hidden slides stay <!-- req:slide-show-0006 -->
  reachable by typed number / hyperlink jump.
- Rehearse Timings: per-slide timer model, pause/restart/next, <!-- req:slide-show-0007 -->
  slide + total time, keep (writes `advanceAfterMs`) / discard.
- Play narrations / use timings / show media controls toggles. <!-- req:slide-show-0008 -->
- Presenter View: current slide, next preview, notes, elapsed <!-- req:slide-show-0009 -->
  timer + clock, thumbnails grid (see all / return), pen / laser /
  highlighter / eraser, black/white screen, zoom magnifier,
  captions toggle + language + position, audience controls,
  end show.
- Slideshow navigation: click, arrows, PageUp/Down, space, Enter, <!-- req:slide-show-0010 -->
  mouse wheel, touch swipe; type slide number + Enter jump;
  right-click menu (next/previous, see all, zoom, pen, screen,
  captions, end); laser (Ctrl+click hold), pen Ctrl+P, highlighter,
  arrow Ctrl+A, eraser Ctrl+E, hide pointer Ctrl+H/U; black B/.,
  white W/,, pause S/+; ink annotations keep/discard on exit;
  media controls toggle recorded for hover controls.
- Captions bar from slide notes when captions on (live speech <!-- req:slide-show-0011 -->
  recognition, cameo live camera, Teams/online presenting and
  true second-screen output stay open, annotated).
- Accessibility: aria-live slide announcements, keyboard-only <!-- req:slide-show-0012 -->
  navigation throughout present mode.

## Model <!-- req:slide-show-0013 -->

Deck gains `showSettings` (defaulted): type, loop, withoutNarration, <!-- req:slide-show-0014 -->
withoutAnimation, disableHardwareAcceleration, slidesMode
(all/range/custom), rangeFrom, rangeTo, customShowName, advanceMode
(manual/timings), presenterView, showOnDisplay, resolution,
playNarrations, useTimings, showMediaControls, captions,
captionLanguage, spokenLanguage, captionPosition, captionFontSize.
Old decks parse unchanged.

## Engine / server / panel <!-- req:slide-show-0015 -->

Pure engine `plugins/slide/functions/slide-show.ts`: settings normalize, show <!-- req:slide-show-0016 -->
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

## Verification <!-- req:slide-show-0017 -->

Unit tests for engine; slide-smoke checks (sequence hidden/range/ <!-- req:slide-show-0018 -->
custom, custom CRUD, rehearse keep, key map, presenter model);
Biome on touched files; bun-build section + server. Full
tsc/headless under parallel load is integration debt.
