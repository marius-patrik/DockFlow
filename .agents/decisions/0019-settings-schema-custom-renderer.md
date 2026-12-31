# ADR-0019: Preferences/Appearance: settings schema + custom renderer

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Settings must cover everything, be editable as a file, and render rich controls (colour pickers, sliders, shell-layout editor, theme editor). RJSF considered.

## Decision

Schema in repo-root `settings.json`; custom renderer with shadcn field components + zod validation; values localStorage + Postgres per account, every field wired live; in-panel section nav + JSON view. Lazy sections so Settings opens instantly.

## Consequences

Full control of control types/layout; renderer is ours to maintain. Schema edits must keep defaults/migrations (`mergeWithDefaults`) correct.

## Amendment (2026-12-29)

Superseded in part: the canonical schema is repo-root `settings.yaml` (`settings.json` is a stale duplicate; keys defined only there are dead). User-visible surfaces are Appearance (all appearance settings, no duplication) and Preferences. Everything configurable through general mechanisms.
