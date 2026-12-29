# ADR-0022: Office parity via exhaustive checklists

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

The maintainer: 'what exactly cant you have full parity bro just write down all the features and make sure they are all implemented' — for Sheet (Excel), Slide (PowerPoint), Document (Word).

## Decision

`.agents/notes/requirements/{sheet,slide,document}.md`: 854 + 596 + 789 = 2,239 checkboxes grouped by ribbon area incl. file-format round-trip, collaboration, accessibility, printing, macros/VBA status. Parity = every box checked + verified; implementation top-down; boxes flip only after verification, no partial/stub checks. Server-processing architecture stated in each doc.

## Consequences

Parity becomes measurable instead of argued. Counts are reported by `bun run verify`; a rising checked count is the only progress claim allowed.

## Amendment (2026-12-29)

Parity checklists now cover every parity programme in `.agents/notes/requirements/`, not only Office. Parity is deferred under the freeze until PLAN TODO is zero and the maintainer has tested the client; counts are measured from the checklists, not restated here.
