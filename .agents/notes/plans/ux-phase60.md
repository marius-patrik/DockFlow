# UX phase 60 — form-error adoption wave 18 (music playlist import/merge)

Contract for the §18 Forms TODO remainder in
`.agents/notes/UX-IMPROVEMENTS.md`. Claim-checked 2026-12-28:
`VideoNetworkSection.tsx` (6), `image/CollaborationSection.tsx`
(5, wave 15), `github/settings.tsx` (4, wave 16) and
`document/DocumentSymbolsBar.tsx` (4, wave 17) are claimed;
next unclaimed file is `music/music-playlist-io-view.tsx` (3
silent-disabled submits, untouched by every open `agent/*` branch).

## Problem

Preview matches, Import matched tracks and Merge selected sat
silently disabled while playlist content / merged name was blank
or fewer than two playlists were picked, with placeholder-only
inputs and no explanation. Enter in the merge name did nothing.

## Contract

- Visible associated labels + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` to an inline error after a
  failed submit, `FormErrorSummary`, failed submit focuses the
  field (`focusFormField`), submit never disabled for blank input
  (pending still disables), typing a valid value clears the error
  live, shared `formFieldRequired`. Fewer than two merge picks
  explains via `music.playlistMergePickTwo` (EN/CS/SK).
- Field ids: `music-playlist-content`,
  `music-playlist-merge-name`, `music-playlist-merge-pick`.
  Enter in merge name and Merge button share one submit path.
- Silent-disabled count in this file: 3 → 0.
- No new dependencies or profile special cases. Client-only;
  hard-reload to see it.

## Verification

- `bun run preflight`; form-adoption/form-errors unit tests.
- Manual: Music → Playlist tools → Preview/Import empty
  (explained, focus) → paste tracklist → submits; Merge with
  fewer than two picked / blank name (explained, focus) → pick
  two, type name, Enter merges.
