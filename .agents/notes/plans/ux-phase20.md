# UX phase 20 — localised numbers, percents and absolute dates

Contract for the remaining §19 P0 box in `.agents/notes/requirements/ux.md`:
"Dates/times/numbers/currency/file sizes localised; relative times
with absolute tooltip; timezone shown where ambiguous." Phase 19
closed relative/absolute time and file sizes and annotated the
number/currency audit across panels as the follow-up. This phase is
that audit. It stacks on `agent/ux-phase19` (merging it lands both).

## Problem

Every count in the app renders with `value.toLocaleString()` and no
locale argument, which formats in the **browser's** locale, not the
app language: a Slovak UI in an English browser shows `1,234,567`
grouping inside otherwise Slovak surfaces. Percents render with
`toFixed(1) + '%'` — always a dot decimal and never the space
Czech/Slovak put before `%`. Four absolute timestamps still use
`new Date(...).toLocaleString()` (browser locale, no timezone),
bypassing the phase-19 engine.

## Contract

- **Pure engine** `packages/client/src/lib/number-format/` (one function per file,
  locale is a parameter, never read from a singleton):
  - `formatCount(value, locale)` — `Intl.NumberFormat` grouping in
    the app locale; fractional counts round to whole units;
    non-finite input returns `—` rather than `NaN` in a sentence.
  - `formatPercentPoints(value, locale, fractionDigits = 1)` —
    input is percent points (42.5 means 42.5 %), rendered with
    `Intl` percent style so the decimal separator and the
    pre-`%` space follow the locale; non-finite returns `—`.
- **Migration**: every non-vendor `toLocaleString()` count site
  (chat token usage, Repository stars/search totals/log size,
  database row estimates/counts, location switcher) delegates to
  `formatCount` with `i18n.language`, the same pattern phase 19
  used in `github/shared.tsx`. Percent readouts (PCB connectivity,
  CAD nesting utilisation, Image ink/gamut/clipping) delegate to
  `formatPercentPoints`. The four absolute-timestamp sites
  (GitHub rate-limit expiry, Music play history ×2, Keychain record
  date) delegate to phase 19's `formatAbsoluteDateTime`, so the
  timezone is explicit.
- **Out of scope, stated**: currency — no money surface exists in
  the app yet (chat cost display is §20 P0 and unbuilt), so no
  formatter is added speculatively; the first money surface uses
  `Intl.NumberFormat` currency style with the app locale.
  Technical measurements (mm, dB, EV, coordinates) keep dot
  decimals by engineering convention and are not migrated.
  Vendor components (Hairline/React Bits) are untouched.
- No new i18n keys (Intl carries the formatting), no new
  dependencies, no profile special cases. What's-new entry names
  the surfaces.

## Verification

- Unit tests `.dev/tests/unit/number-format.test.ts`: grouping differs
  en vs cs/sk, fractional rounding, non-finite placeholder,
  percent decimal separator + pre-`%` space in cs/sk, fraction
  digit control, negative/zero handling.
- Grep gate: no non-vendor `toLocaleString()` without a locale
  remains in `packages/client/src/`.
- i18n parity untouched (no keys added); Biome clean on touched
  files; bun build syntax check on migrated components.
- Headless screenshot pending (same caveat as phases 3–19); the
  §19 box stays annotated partial — currency awaits a money
  surface, pluralisation/gender audit and per-locale screenshot
  pass remain.
