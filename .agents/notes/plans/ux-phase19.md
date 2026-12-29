# UX phase 19 — localised relative/absolute time and file sizes

Contract for the §19 P0 box in `.agents/notes/requirements/ux.md`: "Dates/
times/numbers/currency/file sizes localised; relative times with
absolute tooltip; timezone shown where ambiguous."

## Problem

The one relative-time formatter in the app
(`packages/client/src/components/github/shared.tsx`) hard-codes English compact
strings ("just now", "3h ago", "2mo ago") and the one file-size
formatter hard-codes English unit labels with a dot decimal, so
Czech/Slovak users read English fragments inside otherwise
translated surfaces (phase 13 closed key parity; these strings
never went through i18n at all). Relative times also carry no
absolute value: "3d ago" cannot be checked, copied or compared,
and no timezone is ever shown.

## Contract

- **Pure engine** `packages/client/src/lib/date-time/` (one function per file):
  - `formatRelativeTime(value, locale, now?)` — `Intl.
    RelativeTimeFormat` (numeric auto, so "now"/"yesterday"/
    "tomorrow" where the locale has them), unit chosen by
    magnitude (second→minute→hour→day→week→month→year), future
    values supported, null/invalid input returns `''`.
  - `formatAbsoluteDateTime(value, locale)` — `Intl.
    DateTimeFormat` medium date + short time + short timezone
    name, so the zone is always explicit; invalid returns `''`.
  - `formatFileSize(bytes, locale)` — `Intl.NumberFormat` unit
    style (byte/kilobyte/megabyte/…), locale decimal separator
    and grouping; negative/non-finite input clamps to 0 B.
  Locale is a parameter, never read from a singleton in the pure
  layer, so tests pin exact output per locale.
- **Component** `RelativeTime` (`packages/client/src/components/RelativeTime.tsx`):
  renders `<time dateTime>` with the relative label and the
  shared custom tooltip carrying the absolute localised
  date-time with timezone (never native `title=`). Locale from
  `useTranslation`. Semantic tokens only; every profile restyles
  it as data, no profile special cases.
- **Migration**: GitHub `relativeTime`/`formatBytes` in
  `shared.tsx` delegate to the engine with the active i18n
  language, so every existing call site localises with no churn;
  standalone timestamp spans adopt `<RelativeTime>` for the
  absolute tooltip. Remaining string-interpolated call sites keep
  the localised label and are annotated as the follow-up.
- No new i18n keys (Intl carries the copy), no new dependencies.
  What's-new entry names the surface.

## Verification

- Unit tests `.dev/tests/unit/date-time.test.ts`: unit thresholds,
  now/yesterday/tomorrow, future, invalid/null, CS/SK output
  differs from EN and uses locale forms, absolute format carries
  a timezone, file-size units + locale decimal separator, clamps.
- i18n parity untouched (no keys added); Biome clean on touched
  files; bun build syntax check.
- Headless screenshot pending (same caveat as phases 3–18); the
  §19 box is annotated partial — currency/number audit across
  panels and tooltip adoption at interpolated call sites remain.
