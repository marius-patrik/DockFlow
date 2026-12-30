# Diagram requirements (`flow`)

Status: partial (PRD §5.7); open gap: full Mermaid grammar
round-trip beyond flowcharts. Panel id `flow` in the `PANEL_IDS`
registry (`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope

Diagram is the visual diagram editor: an interactive React Flow
canvas and a Monaco Mermaid code view over one saved diagram, with a
per-account library, templates, and image export.

## User-visible behaviour

- Shape palette, drag-connect edges with labels and styles, grouping,
  alignment, minimap, and undo/redo on the canvas.
- Bidirectional canvas/code sync for the Mermaid flowchart subset;
  other Mermaid types edit as code with preview and a notice, and
  unparsed lines are preserved verbatim.
- Blank untitled start, templates, SVG/PNG export, lazy loading, and
  omnibar/toolbar/context-menu contribution for diagram actions,
  including focused node/edge actions in the global toolbar.

## API, data, and persistence

- Server procedures: the `diagrams` tRPC router; every procedure
  projects as an MCP tool with the same permissions.
- Diagrams persist per account in the `diagrams` Postgres table
  (name + Mermaid code) with a localStorage mirror, through the
  revisioned save queue (single-flight, coalescing, optimistic
  concurrency, account-epoch guards).

## Configuration

Preferences → Diagram: `diagram.*` (style preset, export scale and
background, resolved-comment visibility). Theme variables drive the
canvas and Mermaid rendering with the rest of the shell.

## Invariants and security

- Round-trip honesty: content the flowchart parser cannot represent
  stays in the code verbatim, and the UI states the editing mode.
- Saves are owner-scoped; a stale base surfaces as a conflict for
  resolution rather than an overwrite.
- Export renders from the saved diagram model, so exported output
  matches what the library holds.

## Verification

`.dev/scripts/client-smoke.ts`, `.dev/scripts/async-ownership-smoke.ts`, and
`bun run verify`; UI changes carry PR screenshots of the live client.

## Links

- [PRD §5.7](../../PRD.md)
- Plans: [async ownership / save queue](../requirements/async-ownership.md),
  [global toolbar](../requirements/global-toolbar.md)
- Decisions: [0021 interactive diagram (React Flow)](../decisions/0021-interactive-diagram-react-flow.md),
  [0027 save queue and account epoch](../decisions/0027-async-ownership-save-queue-account-epoch.md),
  [0007 hook/contribution systems](../decisions/0007-hook-contribution-systems.md)
