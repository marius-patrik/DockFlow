# UX programme phase 8 — window title, favicon, unsaved-work guard

Contract for the phase-8 slice of `.agents/notes/requirements/ux.md` (§20 Shell
window title/favicon, §12 P0 no silent data loss, §2 P1 "where am I").
Positive statements of what the system does. No new dependencies, no
profile special cases: the title is built from the same active-panel,
workspace and dirty-file state every other surface reads.

## Window title

- Pure logic in `packages/client/src/lib/window-title/` (one function per file):
  `buildWindowTitle`, `countDirtyFiles`, `buildFaviconSvg`.
- Format: `[● ]<active panel> — <workspace> — Dockflow`. The dirty dot
  appears only while at least one editor file has unsaved changes, so a
  browser tab strip / OS window list answers "which window, where, and
  is anything unsaved" at a glance. Empty or duplicate segments drop
  out (no active panel → `Dockflow`; workspace already named by the
  panel → named once).
- The shell hook `useWindowTitle` subscribes to the app store
  (`activePanelId`, `dirtyFiles`, `activeRepo.label`) and re-resolves
  the panel title through the shared `panelTitle` on language change,
  so EN/CS/SK titles follow the UI language.

## Favicon

- `buildFaviconSvg(dirty, colours)` returns an inline SVG data URI: a
  rounded square in the theme accent with the app initial, plus a
  contrasting dot in the corner while dirty. Colours come from the
  live `--primary` / `--primary-foreground` theme vars, so profiles
  recolour the favicon with the rest of the chrome. The hook owns one
  `<link rel="icon">` element and updates it only when the dirty state
  or theme colours change.

## Unsaved-work guard

- While any editor file is dirty, a `beforeunload` handler asks the
  browser to confirm reload/close (the standard prompt; custom text is
  not shown by modern browsers). Clean state installs no prompt, so
  normal reloads stay frictionless. This complements the existing
  per-tab and per-group close confirmations: closing the whole window
  is no longer the one path that loses edits silently.

## Verification

- `.dev/tests/unit/window-title.test.ts`: title composition (dirty dot,
  empty/duplicate segments), dirty counting (false flags ignored),
  favicon SVG (dirty dot present/absent, colour injection escaped).
- Biome clean on touched files; bun build syntax check.
- Boxes flip only for the verified sub-items, evidence named in the
  same change.

Status 2026-12-27: built and unit-tested; headless screenshot and full
typecheck pending a quieter VM, as with phases 3–7.
