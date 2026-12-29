---
title: Illustrator (Vector) contract
status: partial
updated: 2026-12-29
---

# Illustrator (Vector)

Status: partial (PRD §5.15). The Illustrator-parity vector editor
(panel id `illustrator`, display name Vector) is live through slice
10 of its plan; parity stands at 491/718 in
[requirements/illustrator.md](../requirements/illustrator.md) and
resumes after the freeze (PRD §10). Open gaps include Live Paint /
Shape Builder depth, compound shapes as live operands, and the
remaining checklist clauses.

## Purpose

The `illustrator` panel edits vector artwork at Illustrator parity —
artboards, Bézier drawing, appearance stacks, live type, brushes,
symbols, masks, effects, print and web export — with a WebGPU
renderer (Canvas2D fallback) in the client and geometry, shaping, and
format work on the server.

## Behaviour and interfaces

- Tab params carry exactly one of `path` (workspace file) or
  `documentId` (account-stored document); untitled artwork starts as a
  `documentId` draft. `.ai`/`.ait`/`.svg`/`.svgz`/`.eps`/`.dxf`/`.dwg`
  route here; `.pdf` gains an "Open as artwork" action and `.svg` an
  "Open as code" inverse.
- Appearance stacks with multiple fills/strokes, solid/gradient/
  pattern paints, global/spot swatches with tints, graphic styles;
  pen/shape/text/eyedropper, pencil/curvature/shaper/scissors tools;
  path operations and the full Pathfinder set over Clipper2; type
  depth (area type, wrap, composer, hyphenation, OpenType features,
  text variables) with HarfBuzz shaping; brushes/symbols/masks;
  effects/envelopes/blends/repeats; artboards and layers; selection,
  colour/gradient, and align depth; trace/perspective/data/automation;
  3D and web export; formats and print/prepress depth; a view system
  (rulers/grid/guides/zoom/navigator).
- Canvas, Tools palette, and inspector sidebars are panel content;
  menus, tool options, and status register through the global
  toolbar, focused-target actions (`vector-object`, `vector-anchor`,
  `vector-text`, `vector-artboard`, `vector-layer`, `vector-swatch`),
  context menus, omnibar, and rebindable `illustrator.*` keybindings
  with the Illustrator default set. EN/CS/SK throughout.

## API, data and persistence

- Scene model `src/lib/illustrator/` (document version 2; version-1
  documents migrate on load). One evaluated form
  (`src/lib/illustrator/evaluate.ts`) feeds the WebGPU renderer, the
  Canvas2D fallback, and SVG export, so all three agree.
- tRPC `illustrator.*`: document CRUD, Clipper2 boolean/offset and
  Pathfinder, HarfBuzz shaping and text layout, SVG import/export with
  gradient/pattern definitions and metadata round-trip, recolor/
  remap/harmony, brush and symbol operations. Every procedure is an
  MCP tool automatically (ADR-0028).
- Account documents persist in Postgres `illustrator_documents` (per
  account, scene JSON) with a localStorage mirror; workspace files
  save back to their path through the workspace-path guard.

## Configuration

The `illustrator.*` settings namespace (units, keyboard increment,
constrain angle, selection tolerance, anchor/handle display,
smart-guide toggles, grid/guide colours, type increments, default
colour mode/profile, raster-effects resolution, clipboard format,
autosave interval, GPU-preview toggle, canvas colour) is the contract
surface, persisted per account; wiring every key into `settings.yaml`
is remaining work. Profile layers carry workspace layout, shortcut
sets, context-menu config, swatch/brush/symbol/style libraries, and
print/export presets as portable files. Document-level state (colour
mode, profiles, artboards, guides, view) lives in the document, never
in settings.

## Invariants and security

- Geometry, text shaping, and format conversion run on the server
  (ADR-0017); the client renders the evaluated scene and sends
  operations. Latency tiers in the master plan keep drawing immediate
  while server results reconcile.
- Every procedure requires a session and is scoped to the owning
  account; file paths pass the workspace-path guard (`.env*`, `.git`,
  `.postgres-data`, and escapes refused).
- Format fidelity states its limits plainly in the plan (`.ai`/`.eps`/
  `.pdf` subsets); unmodelled content is reported, never silently
  faked as round-tripped.

## Verification

`.dev/scripts/illustrator-smoke.ts` exercises the scene model, Pathfinder,
shaping, and SVG round-trip; `bun run verify` gates unit tests,
format, and UI screenshots. Parity boxes flip only on end-to-end
verification (ADR-0022).

## Links

- Product: [PRD §5.15](../PRD.md); requirements:
  [requirements/illustrator.md](../requirements/illustrator.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0024 stacking themes/profiles](../decisions/0024-stacking-themes-profiles.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: [illustrator-editor](../notes/plans/illustrator-editor.md)
  (master plan + contract) and the `vector-*.md` slice contracts in
  [notes/plans/](../notes/plans/) (core engine, path operations,
  selection/canvas, colour system, appearance styles, type, align,
  view system, preferences, print)
- Sibling contracts: [shell.md](shell.md), [image.md](image.md)
