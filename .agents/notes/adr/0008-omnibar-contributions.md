# ADR-0008: Omnibar as a contribution system

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

A single search/command surface should serve every panel (files, settings, DB tables, diagrams, browser address, keychain, chat send…) without per-panel search boxes.

## Decision

`useOmnibarContribution` mirrors the toolbar registry: the active panel drives the omnibar; Cmd+K is the global palette with mode chip + Escape to return; `mod+l` focuses. Placement (header/statusbar/sidebar/hidden/floating) and backdrop style (none default/blur/frosted/colour) are settings.

## Consequences

One muscle-memory surface; panels must implement contributions or feel broken. Omnibar flex/geometry bugs recur — spacing token (ADR-0009) governs its internals.

## Amendment (2026-12-29)

Current titlebar layout: host selector in the account menu; location selector + chevron are part of the omnibar in the titlebar after the separator, then the global toolbar. Omnibar placement and app search inputs are separate preferences and can both be used.
