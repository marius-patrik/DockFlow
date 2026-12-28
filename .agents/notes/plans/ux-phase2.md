# UX programme phase 2 — states & discoverability

Contract for the phase-2 slice of `.agents/notes/UX-IMPROVEMENTS.md` (§2 P0
discoverability, §3 P0 states). Positive statements of what the system does.

## Command palette discoverability

- Every palette entry (panel actions, panels, layout, profiles, git,
  account, settings fields, files) matches by fuzzy subsequence over
  diacritics-normalised text: exact and prefix matches rank first, then
  word-boundary and consecutive-character matches.
- Ranking blends match score with frecency: each selection records
  `{ count, lastUsedAt }` per stable entry id in localStorage
  (`dockflow.paletteUsage.v1`, capped at 200 entries); recent/frequent
  entries rise within their group, and the empty-query panel list is
  frecency-ordered so the palette opens on what the user actually uses.
- Settings fields are palette entries grouped under "Settings", matched on
  label, key, section title and description; selecting one opens the
  Settings panel and jumps to that exact field (scroll + highlight ring)
  via a pending-field request (`sessionStorage` + `dockflow:settings-field`
  event, consumed by the Settings panel on mount and on event).
- Shortcut hints render beside entries that have a live keybinding.

## Error state

- `PanelError` shows a plain-language title and message, a Retry action
  when the caller supplies one, a "Details" disclosure with the technical
  message, and a "Copy report" action that copies title + technical
  message + timestamp for bug reports. The panel error boundary offers
  the same details/copy/retry surface, so a crashed panel is recoverable
  without reloading the shell.
- `PanelEmpty` accepts a shortcut hint rendered as a keyboard chip under
  the actions, so empty states teach the fast path.

## Verification

- `tests/unit/palette.test.ts`: fuzzy ranking (exact/prefix/boundary/
  subsequence/diacritics), frecency ordering and decay, settings-field
  request round-trip.
- Headless screenshot of palette with a fuzzy query + settings results,
  and of the error state with details open.
