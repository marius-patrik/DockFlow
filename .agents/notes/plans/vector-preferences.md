# Vector preferences depth (parity §23, slice 29)

Status: built slice 29 (442 checked / 272 open). No new dependencies, no profile special cases.

## Problem

`VectorPreferences` (slice 9) has the section schema + defaults, but
the Workspace panel exposes ~10 of ~70 fields, `normalizeVectorPreferences`
spread-merges junk straight through (wrong types, out-of-range numbers,
unknown keys), and there is no catalogue, search, reset, export/import,
or server procedure — so preferences are neither fully customisable
nor reachable over MCP.

## Contract

- Engine `packages/client/src/lib/illustrator/preferences.ts`, pure:
  - `PREFERENCE_CATALOGUE`: every section/field as data — section id +
    label, field key, label, kind (`boolean|number|select|color|text`),
    select options, number min/max/step, search keywords. Catalogue is
    the single source the panel renders from.
  - Schema completion in `workspace.ts`: missing §23 fields added
    optional-with-defaults (anchor/handle style, smart-guide extras,
    transform-tool/anchor/measurement/spacing/glyph labels, hyphenation
    language, plug-ins folder, real-time/animated already present,
    linked-file + clipboard extras). Old stored blobs normalize.
  - `normalizePreferencesStrict(input)`: junk-tolerant — unknown
    sections/keys dropped, wrong types fall back to defaults, numbers
    clamped to catalogue range, selects validated, colours validated
    hex. `normalizeVectorPreferences` delegates to it.
  - `preferenceDiff(prefs)` vs defaults (changed fields only),
    `resetPreferences(prefs, section?)`, `exportPreferences` /
    `importPreferences` (JSON envelope, strict-normalised on import),
    `searchPreferences(query)` (diacritics-folded over labels/keywords).
  - Derived behaviour: `nudgeDistance(prefs, shift)`,
    `constrainSnapAngle(prefs, angle)`, `isGreeked(prefs, fontSizePt)`,
    `historyCap(prefs)`, `richBlack(prefs, mode)` CMYK values,
    `convertUnit(value, from, to)` for the units prefs,
    `scratchQuotaCheck(prefs, usedMb)`.
- Procedures (auto-MCP, `packages/server/src/illustrator-preferences.ts`, spread
  into the illustrator router): `preferencesCatalogue`,
  `preferencesOp` (normalize/diff/reset/export/import/search/derived).
  Pure computation over supplied JSON; no host/DB access.
- Panel: Workspace **Preferences** section renders the whole catalogue
  (search box filters fields, per-section headings, bool/number/select/
  colour/text controls), changed-field count, Reset all / per-section,
  Export/Import via clipboard. Persists in the existing localStorage
  state; load path strict-normalises.
- i18n: panel strings follow the existing illustrator convention
  (English literals; §25 remains its own slice).

## Verification

Unit tests `.dev/tests/unit/illustrator-preferences.test.ts`, illustrator
smoke checks, Biome error-level on touched files, bun-build panel +
server router. Full tsc/headless under parallel load is the standing
caveat; check after merge + hard-reload via Workspace → Preferences.
