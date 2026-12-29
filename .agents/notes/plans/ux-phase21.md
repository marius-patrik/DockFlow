# UX phase 21 — in-app help search from the omnibar

Contract for the §16 P1 box in `.agents/notes/requirements/ux.md`: "In-app
docs search over PRD/help content from omnibar; offline-available."
It stacks on `agent/ux-phase20` (merging it lands phases 19–21).
Phases 1–20 covered launchpad, palette/states, cheat-sheet/offline/
toast, help centre, motion, keybinding conflicts, auth form, window
title, dangerous settings, contextual help, UI zoom, launchpad
cards, i18n parity, onboarding profile picker, progressive
disclosure, settings synonyms, coach marks, what's-new deep links,
and localised time/numbers.

## Problem

The Help centre (phase 4) and contextual topics (phase 10) are only
reachable by opening Help and browsing. A user who knows the words
("vault", "ssh host", "report a problem") but not the location has
no search path: the command palette searches panels, commands,
settings and files, never help content. The PRD is a repo document,
not shipped UI copy, so the searchable corpus is the help content
the app already ships — which is also what makes it offline by
construction.

## Contract

- **Pure engine** `packages/client/src/lib/help-search/` (one function per file):
  - `buildHelpSearchIndex(translate)` assembles entries from shipped
    content only: the six Help sections (with English keyword
    synonyms, so "bug" finds Report a problem in any locale), the
    contextual topics (title, summary and every point), the guided
    tour steps, the what's-new entries, and the keyboard-shortcuts
    cheat sheet. `translate` is a parameter, so the index is built
    in the active locale and tests inject a fixture.
  - `searchHelpEntries(entries, query, limit)` ranks with the
    palette's existing `fuzzyScore` (diacritics-insensitive) over
    title + body + keywords, title matches weighted above body
    matches; empty/whitespace queries return no entries (help never
    floods the palette's resting state).
  - An entry carries its destination: a Help section, plus the
    panel id for contextual topics, or `shortcuts` for the cheat
    sheet. Selecting one dispatches the existing `dockflow:help`
    event (or `help.shortcuts` command) — no new navigation path.
- **Palette wiring**: a Help group in `CommandPalette` below
  Settings and above Files, shown only for a non-empty query,
  capped at 6, each row showing the entry title and its section.
  Frecency recording reuses `recordPaletteUse` like every group.
- **Copy**: group heading localised EN/CS/SK (`help.searchGroup`);
  entry titles/bodies are the existing localised help strings.
  No new dependencies, no profile special cases — results are data
  over the shared palette component.
- **Offline**: the index is built from bundled strings; no network,
  no server procedure, works signed out.

## Verification

Unit tests (`.dev/tests/unit/help-search.test.ts`): index covers
sections/topics/tour/what's-new/shortcuts, keyword synonym finds
Report, diacritics-folded query finds a topic, title outranks body,
empty query returns nothing, limit respected, destinations carry
section/panel. i18n parity green with the new key. Biome clean on
touched files; palette bun-build syntax ok. Headless screenshot
under parallel load is the standing caveat; check after merge +
hard-reload: Cmd+K "vault" → Keychain vault help, "bug" → Report a
problem, "ssh" → tour step, Enter opens Help at that section.
