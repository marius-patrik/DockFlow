# Diagram requirements (`flow`) <!-- req:flow-0001 -->

Status: partial (PRD §5.7); open gap: full Mermaid grammar <!-- req:flow-0002 -->
round-trip beyond flowcharts. Panel id `flow` in the `PANEL_IDS`
registry (`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope <!-- req:flow-0003 -->

Diagram is the visual diagram editor: an interactive React Flow <!-- req:flow-0004 -->
canvas and a Monaco Mermaid code view over one saved diagram, with a
per-account library, templates, and image export.

## User-visible behaviour <!-- req:flow-0005 -->

- Shape palette, drag-connect edges with labels and styles, grouping, <!-- req:flow-0006 -->
  alignment, minimap, and undo/redo on the canvas.
- Bidirectional canvas/code sync for the Mermaid flowchart subset; <!-- req:flow-0007 -->
  other Mermaid types edit as code with preview and a notice, and
  unparsed lines are preserved verbatim.
- Blank untitled start, templates, SVG/PNG export, lazy loading, and <!-- req:flow-0008 -->
  omnibar/toolbar/context-menu contribution for diagram actions,
  including focused node/edge actions in the global toolbar.

## API, data, and persistence <!-- req:flow-0009 -->

- Server procedures: the `diagrams` tRPC router; every procedure <!-- req:flow-0010 -->
  projects as an MCP tool with the same permissions.
- Diagrams persist per account in the `diagrams` Postgres table <!-- req:flow-0011 -->
  (name + Mermaid code) with a localStorage mirror, through the
  revisioned save queue (single-flight, coalescing, optimistic
  concurrency, account-epoch guards).

## Configuration <!-- req:flow-0012 -->

Preferences → Diagram: `diagram.*` (style preset, export scale and <!-- req:flow-0013 -->
background, resolved-comment visibility). Theme variables drive the
canvas and Mermaid rendering with the rest of the shell.

## Invariants and security <!-- req:flow-0014 -->

- Round-trip honesty: content the flowchart parser cannot represent <!-- req:flow-0015 -->
  stays in the code verbatim, and the UI states the editing mode.
- Saves are owner-scoped; a stale base surfaces as a conflict for <!-- req:flow-0016 -->
  resolution rather than an overwrite.
- Export renders from the saved diagram model, so exported output <!-- req:flow-0017 -->
  matches what the library holds.

## Verification <!-- req:flow-0018 -->

`.dev/scripts/client-smoke.ts`, `.dev/scripts/async-ownership-smoke.ts`, and <!-- req:flow-0019 -->
`bun run verify`; UI changes carry PR screenshots of the live client.

## Links <!-- req:flow-0020 -->

- [PRD §5.7](../PRD.md) <!-- req:flow-0021 -->
- Contracts: [async ownership / save queue](../requirements/async-ownership.md), <!-- req:flow-0022 -->
  [global toolbar](../requirements/global-toolbar.md)
- Decisions: [0021 interactive diagram (React Flow)](../decisions/0021-interactive-diagram-react-flow.md), <!-- req:flow-0023 -->
  [0027 save queue and account epoch](../decisions/0027-async-ownership-save-queue-account-epoch.md),
  [0007 hook/contribution systems](../decisions/0007-hook-contribution-systems.md)
