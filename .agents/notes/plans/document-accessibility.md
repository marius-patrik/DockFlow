# Document — Accessibility (§17)

Contract for the §17 Accessibility slice of
`.agents/notes/requirements/document.md`. Stacked on
`agent/document-equations` (§16, 318 checked / 471 open on branch).
Disjoint from the merge-pending §5 Design, §7 References, §8 Mailings,
§12 Sections, §13 Style Sets, §14 Tables and §15 Lists stacks: this
slice touches only the accessibility engine, a new Accessibility bar,
`document.accessibility` procedures and their docs/tests. No new
dependencies, no profile special cases (layer data only).

Existing base: alt text already lives on pictures
(`picture-format.ts` `altText`/`decorative`), shapes, charts, SmartArt
and ink drawings (model `altText`, rendered as `aria-label`); heading
outline + Immersive Reader / Read Aloud exist in the View bar (§10);
the Arrange engine (§6) inventories objects with wrap/z-order.

## Engine — `packages/client/src/lib/document/accessibility.ts` (pure, server-usable)

- Metadata/settings: `normalizeA11yMetadata` (title, BCP-47 language,
  author), `normalizeA11ySettings` (check-on-save, check-on-export,
  high contrast, announcements), `isValidLanguageTag`.
- Alt text: `AltText { title, description, decorative }`,
  `normalizeAltText`, `collectAltTextTargets(doc)` over pictures,
  shapes/text boxes, charts, SmartArt, ink drawings, tables,
  equations and generic media/model nodes (`video`, `audio`,
  `documentModel3d`, …) with document-order index + node path,
  `applyAltText(doc, target, alt)` writing back to each node kind's
  own storage (picture format, model `altText`, table/media attrs)
  and returning a new doc.
- Generated description: `generateAltDescription(target, context)`
  derives a description server-side from kind, file name, chart data
  summary, shape text and neighbouring caption text, with a
  confidence marker. A vision-model provider plugs into the same
  procedure contract when an AI key is configured (§17 partial).
- Checker: `checkAccessibility(doc, metadata)` →
  `{ issues, summary { errors, warnings, tips, score } }`. Every
  issue: rule id, severity (error/warning/tip), message, fix
  guidance, target label + block index for jump-to. Rules:
  missing alt text, filename-like / over-long alt text, missing
  table header row, merged/split cells, blank table rows/columns,
  heading order skips, empty headings, missing document title,
  missing/invalid language, vague/empty/URL link text, low colour
  contrast (`contrastRatio`, WCAG relative luminance, 4.5:1 text),
  repeated blank characters / empty-paragraph runs, floating
  objects, reading-order risk (floating/z-order vs document order),
  missing media captions.
- Structure: `headingTree(doc)` (nested, screen-reader navigation),
  `readingOrder(doc)` (announced sequence: headings, text, alt text,
  decorative skipped, floating flagged),
  `designateTableHeader(doc, tableIndex)` (first row →
  `tableHeader` cells + `repeatHeaderRow` attr),
  `structureTree(doc, metadata)` — tagged-PDF-ready structure
  manifest (Document/H1–H9/P/Figure+alt/Table/TR/TH/TD/Link, title +
  language); binary tagged-PDF writing stays with §18/§22 export.
- Captions: `parseWebVtt`, `validateCaptions` (cue timing/order,
  coverage) for embedded media caption tracks.
- Announcements: `announcementFor(event)` text for selection,
  formatting, comment, revision and field-result events (aria-live).
- Gate: `accessibilityGate(report, settings, 'save' | 'export')`
  reminder decision for the check-on-save/export options.
- `accessibilityCatalogue()` — rules with severity + guidance,
  language presets, defaults (auto-MCP discovery).

## Server — `document.accessibility` (auto-MCP)

`catalogue`, `check` (doc + metadata → report + heading tree +
reading order + structure manifest), `altTargets`, `applyAlt`,
`generateAlt`, `fixTableHeader`, `captions` (WebVTT validation),
`announce`. Pure computation, bounded inputs.

## UI — Accessibility bar (Review menu)

New `DocumentAccessibilityBar`, opened from Review → Accessibility:
run check with errors/warnings/tips grouped + fix guidance +
jump-to-block; document title/language fields; alt-text editor
(target picker, title, description, decorative, generate, apply);
heading-structure navigation list; reading-order list; Read Aloud
(speech synthesis over the reading order); settings toggles
(check on save/export, high contrast, announcements) persisted in
localStorage; aria-live announcements of results and actions;
high-contrast + focus-indicator CSS in `document.css`. All controls
are native buttons/inputs/selects (keyboard operable). EN/CS/SK.

## Honest partials (boxes stay open, annotated)

- Alt-text generation is deterministic server-side derivation, not a
  vision model (needs the AI provider key decision).
- Tagged PDF: structure manifest built; tagged binary export is
  §18/§22 work.
- Keyboard-only operation of *every* ribbon/dialog and
  screen-reader announcements for *every* editor event are app-wide
  programmes; this slice covers the Accessibility bar + announcer.
- Captions: WebVTT model/validation/checker rule; no embedded-video
  node exists yet to attach tracks to in the editor.
- Check-on-save/export: option + gate + in-bar reminder; wiring the
  gate into DocumentPanel save/export paths is a follow-up.
- Title/language metadata persists per-browser (localStorage) until
  §1 document properties land in the document state.

## Verification

`.dev/tests/unit/document-accessibility.test.ts`, document smoke checks,
Biome on touched files, bun build of touched entry points; full
tsc/headless noted honestly if load prevents it.
