# UX phase 13 — EN/CS/SK key parity enforced

Contract for the §19 P0 box in `.agents/notes/UX-IMPROVEMENTS.md`: "EN/CS/SK
complete: no missing keys, no English leakage … accept: key-parity
check in verify + screenshot pass per locale."

## Problem

Nothing checked that the three locales carry the same keys, and they
had already drifted: Slovak was missing all 34 `music.*` listening
statistics/history keys (the Slovak text had been pasted into the
Czech object as duplicate keys, silently overwritten by the Czech
text that followed), and `slide.search` / `slide.saved` /
`sheet.saved` were untranslated English in both CS and SK. A missing
key falls back to English at runtime, so the drift is invisible
until a Slovak user opens Music statistics.

## Contract

- **Pure parity logic** in `src/lib/i18n-parity/` (one function per
  file): `flattenTranslations` (nested resource → dotted keys) and
  `findI18nParityIssues` (per locale: keys missing vs the union of
  all locales, empty/whitespace values, and `{{placeholder}}` sets
  that differ from English).
- **The real resources are the test input**: `src/i18n/index.ts`
  exports `resources`, and the `html lang` sync is guarded for
  non-DOM environments so the module imports under `bun test`.
- **Enforced in verify**: `tests/unit/i18n-parity.test.ts` runs the
  checker over the shipped resources; `bun run verify` already runs
  `tests/unit`, so a slice that adds a key to one locale only fails
  verification instead of leaking English.
- **Drift fixed in the same change**: the 34 Slovak music keys
  restored to `sk` (reusing the orphaned Slovak text), the duplicate
  Slovak block removed from `cs`, and `slide.search` / `slide.saved`
  / `sheet.saved` translated in CS and SK. Remaining
  identical-to-English values are proper nouns / cognates (Dockflow,
  Percy, GitHub, Album, Export, …), verified by audit, not leakage.
- No profile special cases, no new dependencies. What's-new entry
  names the surface.

## Verification

- Unit tests `tests/unit/i18n-parity.test.ts`: flattening, missing /
  empty / placeholder-mismatch detection on fixtures, and zero
  issues over the shipped EN/CS/SK resources (818 keys each).
- Biome clean on touched files; bun build syntax check.
- Screenshot pass per locale remains open (same headless caveat as
  phases 3–12); the §19 box is annotated partial until then.
