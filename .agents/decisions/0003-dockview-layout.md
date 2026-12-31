# ADR-0003: Dockview for the dockable workspace

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

The shell needs VS Code-style split/float/tab-group window management with serialisable layouts.

## Decision

Dockview 8.11 (`dockview-react`) owns the workspace grid, including the secondary panel as a native edge group. Layouts persist localStorage + Postgres per account; corrupt/unknown panels are pruned on restore.

## Consequences

Mature docking semantics for free; we inherit its CSS/DOM quirks (sash geometry, fractional-grid rounding — see ADR-0009) and HMR api-reset gotcha (api on globalThis + `ensureLayoutWiring()`).
