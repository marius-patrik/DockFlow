# Document requirements — Accessibility (§17) <!-- req:document-accessibility-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-accessibility-0002 -->
parity state and open clauses live in [document.md](document.md)
(§17 Accessibility). No profile special cases.

Requirements for §17 Accessibility of [document.md](document.md): the accessibility engine, the Accessibility bar, <!-- req:document-accessibility-0003 -->
`document.accessibility` procedures and their docs/tests. No new
dependencies, no profile special cases (layer data only).

Base it builds on: alt text already lives on pictures <!-- req:document-accessibility-0004 -->
(`picture-format.ts` `altText`/`decorative`), shapes, charts, SmartArt
and ink drawings (model `altText`, rendered as `aria-label`); heading
outline + Immersive Reader / Read Aloud exist in the View bar (§10);
the Arrange engine (§6) inventories objects with wrap/z-order.

## Engine — `packages/client/src/lib/document/accessibility.ts` (pure, server-usable) <!-- req:document-accessibility-0005 -->

- Metadata/settings: `normalizeA11yMetadata` (title, BCP-47 language, <!-- req:document-accessibility-0006 -->
  author), `normalizeA11ySettings` (check-on-save, check-on-export,
  high contrast, announcements), `isValidLanguageTag`.
- Alt text: `AltText { title, description, decorative }`, <!-- req:document-accessibility-0007 -->
  `normalizeAltText`, `collectAltTextTargets(doc)` over pictures,
  shapes/text boxes, charts, SmartArt, ink drawings, tables,
  equations and generic media/model nodes (`video`, `audio`,
  `documentModel3d`, …) with document-order index + node path,
  `applyAltText(doc, target, alt)` writing back to each node kind's
  own storage (picture format, model `altText`, table/media attrs)
  and returning a new doc.
- Generated description: `generateAltDescription(target, context)` <!-- req:document-accessibility-0008 -->
  derives a description server-side from kind, file name, chart data
  summary, shape text and neighbouring caption text, with a
  confidence marker. A vision-model provider plugs into the same
  procedure contract when an AI key is configured (§17 partial).
- Checker: `checkAccessibility(doc, metadata)` → <!-- req:document-accessibility-0009 -->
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
- Structure: `headingTree(doc)` (nested, screen-reader navigation), <!-- req:document-accessibility-0010 -->
  `readingOrder(doc)` (announced sequence: headings, text, alt text,
  decorative skipped, floating flagged),
  `designateTableHeader(doc, tableIndex)` (first row →
  `tableHeader` cells + `repeatHeaderRow` attr),
  `structureTree(doc, metadata)` — tagged-PDF-ready structure
  manifest (Document/H1–H9/P/Figure+alt/Table/TR/TH/TD/Link, title +
  language); binary tagged-PDF writing stays with §18/§22 export.
- Captions: `parseWebVtt`, `validateCaptions` (cue timing/order, <!-- req:document-accessibility-0011 -->
  coverage) for embedded media caption tracks.
- Announcements: `announcementFor(event)` text for selection, <!-- req:document-accessibility-0012 -->
  formatting, comment, revision and field-result events (aria-live).
- Gate: `accessibilityGate(report, settings, 'save' | 'export')` <!-- req:document-accessibility-0013 -->
  reminder decision for the check-on-save/export options.
- `accessibilityCatalogue()` — rules with severity + guidance, <!-- req:document-accessibility-0014 -->
  language presets, defaults (auto-MCP discovery).

## Server — `document.accessibility` (auto-MCP) <!-- req:document-accessibility-0015 -->

`catalogue`, `check` (doc + metadata → report + heading tree + <!-- req:document-accessibility-0016 -->
reading order + structure manifest), `altTargets`, `applyAlt`,
`generateAlt`, `fixTableHeader`, `captions` (WebVTT validation),
`announce`. Pure computation, bounded inputs.

## UI — Accessibility bar (Review menu) <!-- req:document-accessibility-0017 -->

New `DocumentAccessibilityBar`, opened from Review → Accessibility: <!-- req:document-accessibility-0018 -->
run check with errors/warnings/tips grouped + fix guidance +
jump-to-block; document title/language fields; alt-text editor
(target picker, title, description, decorative, generate, apply);
heading-structure navigation list; reading-order list; Read Aloud
(speech synthesis over the reading order); settings toggles
(check on save/export, high contrast, announcements) persisted in
localStorage; aria-live announcements of results and actions;
high-contrast + focus-indicator CSS in `document.css`. All controls
are native buttons/inputs/selects (keyboard operable). EN/CS/SK.

## Honest partials (boxes stay open, annotated) <!-- req:document-accessibility-0019 -->

- Alt-text generation is deterministic server-side derivation, not a <!-- req:document-accessibility-0020 -->
  vision model (needs the AI provider key decision).
- Tagged PDF: structure manifest built; tagged binary export is <!-- req:document-accessibility-0021 -->
  §18/§22 work.
- Keyboard-only operation of *every* ribbon/dialog and <!-- req:document-accessibility-0022 -->
  screen-reader announcements for *every* editor event are app-wide
  programmes; this slice covers the Accessibility bar + announcer.
- Captions: WebVTT model/validation/checker rule; no embedded-video <!-- req:document-accessibility-0023 -->
  node exists yet to attach tracks to in the editor.
- Check-on-save/export: option + gate + in-bar reminder; wiring the <!-- req:document-accessibility-0024 -->
  gate into DocumentPanel save/export paths is a follow-up.
- Title/language metadata persists per-browser (localStorage) until <!-- req:document-accessibility-0025 -->
  §1 document properties land in the document state.

## Verification <!-- req:document-accessibility-0026 -->

`.dev/tests/unit/document-accessibility.test.ts`, document smoke checks, <!-- req:document-accessibility-0027 -->
Biome on touched files, bun build of touched entry points; full
tsc/headless noted honestly if load prevents it.
