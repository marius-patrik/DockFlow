# UX phase 16 — settings search by synonym

Contract for the §2 P1 box in `.agents/notes/requirements/ux.md`: "Settings
discoverability: every setting searchable by synonym ("dark", "font
size", "dock"), deep-linkable, "changed from default" indicator +
per-setting reset." Deep links (palette → field, omnibar → field),
the changed-from-default dot and per-setting reset already exist
(settings cleanup, phase 2 palette); this phase adds the synonym
search so a user who thinks "dark mode" or "taskbar" finds the
setting without knowing Dockflow's vocabulary.

## Problem

Settings search (panel filter, omnibar suggestions, command palette)
matched only label, key and description substrings. "dark" found
nothing useful (the setting is "Theme"), "taskbar" missed the dock
and activity bar, "text size" missed font size, and Czech/Slovak
users typing "tmavý" or "veľkosť písma" got nothing at all.
Multi-word queries also had to match verbatim.

## Contract

- **One matcher everywhere**: pure logic in
  `packages/client/src/lib/settings-search/` (one function per file) —
  the palette's `normalizeSearchText` (lowercase + diacritics stripped),
  `SETTING_SYNONYMS` / `SECTION_SYNONYMS` (curated concept terms per
  setting key / section id, EN + CS/SK headline terms),
  `settingSearchHaystack`, `matchesSettingQuery`,
  `matchesSectionQuery`, `scoreSettingMatch`.
- **Multi-token AND**: every query token must appear somewhere in
  the haystack (label, key, description, option labels, section
  title, synonyms), so "dock size" and "font terminal" narrow
  instead of failing. Empty query matches everything.
- **Synonyms are data, not profile branches**: the map names
  concepts users bring from other apps — dark/light mode → Theme,
  taskbar → activity bar + dock, text size → font sizes, wallpaper
  → material, notifications → toasts/zen silent, password manager
  → keychain, and so on. Unknown keys simply have no synonyms;
  a stale synonym entry for a removed key is inert.
- **Ranking**: `scoreSettingMatch` puts exact label matches first,
  then label prefixes, synonym hits, then description hits, so the
  omnibar/palette top result is the setting the user meant.
- **Wired into all three search surfaces**: Settings panel filter,
  Settings omnibar suggestions + submit (best-ranked field), and
  command-palette settings results (synonyms join the fuzzy
  haystack). No new dependencies, no new copy to translate —
  synonyms are search data, never rendered.

## Verification

- Unit tests `.dev/tests/unit/settings-search.test.ts`: the three
  contract examples ("dark", "font size", "dock"), taskbar,
  diacritics-insensitive CS/SK terms, multi-token narrowing,
  option-label matching, ranking order, empty query, no-match.
- Biome clean on touched files; bun build syntax check.
- Headless screenshot pending (same caveat as phases 3–15); the
  §2 box is flipped with that caveat noted.
