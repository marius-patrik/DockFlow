---
title: Slide contract
status: partial
updated: 2026-12-29
---

# Slide

Status: partial (PRD §5.13). The canvas presentation editor is live;
PowerPoint parity stands at 267/596 in
[requirements/slide.md](../requirements/slide.md) and resumes after
the freeze (PRD §10). Open gaps include handwriting recognition for
ink-to-text/math (awaiting an OCR dependency decision) and the
remaining checklist clauses.

## Purpose

The `slide` panel builds and presents decks — slides, shapes, tables,
charts, ink, transitions, animations — with PPTX import/export on the
server, so a deck round-trips between Dockflow and PowerPoint files.

## Behaviour and interfaces

- Slide list and sorter, drag/resize shapes, text/shape/image/table/
  chart/ink insertion, layouts, themes, slide sizes, transitions,
  entrance animations, hidden slides/shapes, find and replace,
  undo/redo, a format inspector, notes, templates, and present mode
  with click-stepped animations, auto-advance, hidden-slide skipping,
  and black/white screen.
- File depth: document properties, recent presentations with pinning,
  rename, Save a Copy / Save As (.pptx or server-rendered PDF), mark
  as final (read-only until unmarked), a Document Inspector report,
  and AutoRecover snapshots while dirty.
- Coordinates are inches, origin top-left — the PPTX unit. Tools
  register through the global toolbar, focused-target actions,
  omnibar, context menus, and rebindable keybindings (F5/Shift+F5
  present); EN/CS/SK throughout.

## API, data and persistence

- Deck model `src/lib/slide-model.ts`, shared client/server and
  zod-validated: `SlideDeck` (title, size, theme, footer options,
  properties, final flag, slides), `Slide` (background, notes, layout,
  hidden, transition, shapes), `SlideShape` (kind, geometry in inches,
  text and format fields, table/chart/image/ink payloads). Fields
  added after slice 1 carry zod defaults, so older decks parse
  unchanged.
- tRPC `presentations.*` (`src/server/presentations.ts`):
  list/get/create/update/delete, duplicate, templates, statistics,
  `exportPptx` (PptxGenJS plus transition/animation/hidden/alt-text
  XML injection), `importPptx` (PresentationML parse: shapes, tables,
  charts, notes, transitions, animations), and PDF export. Every
  procedure is an MCP tool automatically (`dockflow_presentations_*`).
- Decks persist in Postgres `presentations` (per account, deck JSON,
  optimistic concurrency via `baseUpdatedAt`) with a localStorage
  mirror; AutoRecover snapshots live in localStorage while dirty.

## Configuration

Deck-level configuration (theme, layout set, slide size, footer/date/
slide-number, properties) lives in the deck model; panel behaviour
follows the shell settings, theme registry, and profile layers. There
is no dedicated `slide` namespace in `settings.yaml` today; adding
one follows the schema-driven settings contract when panel-level
preferences land.

## Invariants and security

- Import, export, and PDF rendering run on the server (ADR-0017); the
  client edits the validated deck model and sends whole-deck saves
  with optimistic concurrency, so a stale save never overwrites a
  newer deck silently.
- A deck marked final rejects content updates server-side except
  unmarking. Every procedure requires a session and is scoped to the
  owning account.
- PPTX round-trip preserves the modelled subset (geometry, format,
  tables, charts, notes, transitions, animations, ink as freeform);
  unmodelled PresentationML stays out rather than being faked.

## Verification

`.dev/scripts/slide-smoke.ts` verifies deck operations and PPTX
round-trips (notes, hyperlink, chart, table, transition, animation,
ink); `bun run verify` gates unit tests, format, and UI screenshots.
Parity boxes flip only on end-to-end verification (ADR-0022).

## Links

- Product: [PRD §5.13](../PRD.md); requirements:
  [requirements/slide.md](../requirements/slide.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: [slide-app](../notes/plans/slide-app.md) (master plan +
  contract), [slide-show](../notes/plans/slide-show.md),
  [slide-transitions](../notes/plans/slide-transitions.md),
  [slide-review](../notes/plans/slide-review.md),
  [slide-record](../notes/plans/slide-record.md)
- Sibling contracts: [shell.md](shell.md), [sheet.md](sheet.md),
  [document.md](document.md)
