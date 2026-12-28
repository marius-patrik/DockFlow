# Styling slice: profile-identity gate completion + checklist dedupe

Contract (2026-12-28). §Y of STYLING-ENGINE.md.

## Problem

- The `profileIdentityBranches` ratchet (baseline 0) covers
  comparisons/membership for six profile ids but misses
  `windows-xp` (a shipped built-in profile) and the switch/case and
  lookup-table branch forms. A profile special case could land
  through those holes while verify stays green.
- STYLING-ENGINE.md carries stale duplicate `- [ ]` lines whose
  checked twins already exist later in the same section (contrast
  warnings ×3, tree vars, sidebar material, density, touch mode,
  taskbar previews/labels, panel vars, theme import, dock preview,
  colour-format/alpha, spacing scale, section header, sidebar
  footer, collapsed rail, profile grep gate). Parity count reads
  239/36; the duplicates inflate "open" and hide the real remainder.

## Slice

1. Extend the ratchet pattern: all shipped built-in profile ids
   (`vscode|macos|windows|windows-xp|claude|chatgpt|dockflow|zed`),
   switch/case on a profile-ish receiver, and profile-id-keyed
   lookup tables indexed by a profile-ish receiver. Window-controls
   style enum and `p.id ===` lookups stay legal (existing tests).
2. Unit tests for every new form + legal forms.
3. Remove stale duplicate open lines only where a checked twin in
   the same section covers the same item; keep genuinely open
   items (CSS-default generation, Tauri resize zone, headless
   geometry gate, headless screenshot diff, rail-overflow menu
   already merge-pending on its branch).
4. Docs same-change: STYLING-ENGINE §Y note, what's-new, changelog,
   TODO row 4 counts.

No new dependencies. No profile special cases (this slice enforces
that). Baseline stays 0 — the extended pattern must still measure 0
on the current tree, proven by running the ratchet.
