# UX phase 23 — notification preferences and quiet hours <!-- req:ux-phase23-0001 -->

Preserved contract detail (former plan: ux-phase23.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase23-0002 -->

Contract for the §13 P1 box in `.agents/requirements/ux.md`: "Notification <!-- req:ux-phase23-0003 -->
preferences per category; quiet hours; badge counts accurate and
clearable." It stacks on `agent/ux-phase22` (merging it lands phases
19–23). Phases 1–22 covered launchpad, palette/states,
cheat-sheet/offline/toast rules, help centre, motion, keybinding
conflicts, auth form, window title, dangerous settings, contextual
help, UI zoom, launchpad cards, i18n parity, onboarding profile
picker, progressive disclosure, settings synonyms, coach marks,
what's-new deep links, localised time/numbers, help search, and
feature-discovery tips.

## Problem <!-- req:ux-phase23-0004 -->

Every one of the ~314 `toast.add` call sites fires unconditionally. <!-- req:ux-phase23-0005 -->
A user who finds success confirmations noisy, or who works late and
wants silence overnight, has no control short of Zen mode's
all-or-nothing silent notifications. Toast type (`success`, `info`,
`warning`, `error`, `loading`, or untyped) is already the category
vocabulary every call site speaks, so preferences key off it with no
call-site changes.

## Contract <!-- req:ux-phase23-0006 -->

- **Settings** (General section, `settings.json`; persisted <!-- req:ux-phase23-0007 -->
  localStorage + Postgres per account like every setting, defaults
  reproduce stock behaviour exactly):
  - `general.notifySuccess` / `general.notifyInfo` / <!-- req:ux-phase23-0008 -->
    `general.notifyWarning` / `general.notifyError` — booleans,
    default `true`. Untyped and `loading` toasts count as `info`
    (the untyped default is the plain confirmation style).
  - `general.quietHours` — boolean, default `false`; <!-- req:ux-phase23-0009 -->
    `general.quietHoursStart` / `general.quietHoursEnd` — hour
    sliders 0–23, defaults 22 and 7. The window may wrap midnight;
    start equal to end means no quiet window.
  - Not theme-managed: notification behaviour is a personal <!-- req:ux-phase23-0010 -->
    preference, not part of a profile's look, so it stays with the
    account across profile switches (per-profile snapshots only carry
    theme-managed keys).
- **Pure engine** `packages/client/src/lib/notification-preferences/` (one function <!-- req:ux-phase23-0011 -->
  per file):
  - `notificationCategory(type)` maps a toast type to <!-- req:ux-phase23-0012 -->
    `success | info | warning | error` (unknown/untyped/loading →
    `info`).
  - `isQuietHour(hour, start, end)` — wrap-aware window test, <!-- req:ux-phase23-0013 -->
    junk hours clamped, start = end is never quiet.
  - `resolveNotificationPreferences(values)` — settings record → <!-- req:ux-phase23-0014 -->
    typed preferences, junk → stock defaults.
  - `shouldShowNotification(type, preferences, date)` — category <!-- req:ux-phase23-0015 -->
    toggle off hides; quiet hours hide `success`/`info` only.
    `warning` and `error` always break through quiet hours: silence
    must never swallow a problem. Turning the error category itself
    off is the user's explicit choice and is honoured.
  - `notification-gate.ts` — the live registry: `applySettings` <!-- req:ux-phase23-0016 -->
    (the single settings entry point) pushes resolved preferences
    in; the toast manager reads them. No import cycle: the gate
    imports nothing, `settings.ts` and `ui/toast.tsx` import it.
- **Enforcement** in `packages/client/src/components/ui/toast.tsx`, the one toast <!-- req:ux-phase23-0017 -->
  manager every call site shares: the exported `toast` wraps the
  Base UI manager. A suppressed `add` returns a synthetic id;
  `update`/`close` on a suppressed id are no-ops, and an `update`
  that moves a live toast into a disabled category closes it.
  `promise` passes through (its loading/success/error updates route
  through the same gate via `update`). Zen silent notifications keep
  working unchanged on top.
- **Copy**: settings labels/descriptions in `settings.json` (the <!-- req:ux-phase23-0018 -->
  existing pattern for setting copy); what's-new entry. No new i18n
  keys, no new dependencies, no profile special cases, no server
  procedure.
- **Badge counts** stay open: there is no notifications centre/bell <!-- req:ux-phase23-0019 -->
  on this base yet (it is built on the VS Code status-pickers
  branch), so the §13 box is annotated partial, not flipped.

## Verification <!-- req:ux-phase23-0020 -->

Unit tests (`.dev/tests/unit/notification-preferences.test.ts`): category <!-- req:ux-phase23-0021 -->
mapping incl. untyped/loading/unknown, quiet-window wrap and
start = end, junk preferences resolve to stock, category toggles,
quiet hours hide success/info but never warning/error, disabled
error category honoured. Settings schema/defaults suites stay green.
Biome clean on touched files; toast/settings bun-build syntax ok.
Headless screenshot under parallel load is the standing caveat; check
after merge + hard-reload: Settings → General, turn Success off and
save a document (no toast), turn it back on (toast returns), enable
quiet hours covering the current hour (confirmations silent, an
error toast still appears).
