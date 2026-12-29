# ADR-0009: Unified chrome + single spacing token

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Repeated visual bugs: gaps differing per side, elements off-centre in bars, pill margins uneven. Root causes found: fractional px (0.25rem at 14px root = 3.5px; Dockview rounds grid up, eating 0.5px from right/bottom) and margin+padding+flex-gap stacking (the maintainer's diagnosis).

## Decision

Sidebar/titlebar/statusbar are one shell surface, no borders between; main area is a rounded inset card. One token `--shell-spacing` (= `--main-gap`, snapped even px via `round()`) governs card gaps, bar padding, element margins, sibling gaps, sidebar margin, tab strip, omnibar internals; `--tab-spacing` = 1.5x is the one documented multiple. One spacing owner per container (padding OR gap, never stacked). Bar heights derived: element height + 2x spacing. Density scales element heights, never the token.

## Consequences

Every margin/gap measures equal (verified headlessly: 4px at default inset across densities/tab styles/highlight styles). New shell CSS must use the token and declare its spacing owner; ownership table lives in index.css 'Shell spacing' block.
