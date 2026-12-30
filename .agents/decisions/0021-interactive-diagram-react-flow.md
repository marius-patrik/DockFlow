# ADR-0021: Interactive Diagram editor on React Flow

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

'The diagram editor shouldn't rely on editing code it should have full tools for interactive diagraming.' React Flow is already in the stack (no new dependency).

## Decision

Visual-first editor (lazy chunk): shape palette, drag-connect edges, styling, grouping, alignment, minimap, undo/redo; bidirectional sync with Mermaid source in `packages/client/src/lib/diagram-model.ts` (flowchart subset); persisted source of truth stays Mermaid code with layout in a trailing `%% dockflow:visual` comment; non-flowchart types code+preview; unparsed lines preserved + warned.

## Consequences

Direct manipulation without losing code view or existing data. Full Mermaid grammar round-trip beyond flowcharts is the known gap.
