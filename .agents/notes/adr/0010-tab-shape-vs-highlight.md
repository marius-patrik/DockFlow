# ADR-0010: Tab style = shape only; highlight style = active indication

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Active-tab indication was inconsistent across the UI (thick black sidebar bar vs pill fill vs lines), and tab style conflated shape with highlight.

## Decision

`appearance.tabStyle` (pill/molded/filled/flat) chooses shape only. `appearance.highlightStyle` (fill default/bottom-line/top-line/side-line/border/dot/glow) owns active/selected indication UI-wide via `html[data-highlight-style]` + `--highlight-*` vars; surfaces opt in with `data-highlight-active`. Legacy line tab styles migrate to flat + that highlight. Pill: solid button vars, button radius, equal internal gaps.

## Consequences

Consistent active state everywhere; new surfaces must opt in or they won't highlight. Geometry is invariant across styles (paint/radius only).
