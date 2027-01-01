# UX phase 25 — opt-in OS notifications <!-- req:ux-phase25-0001 -->

Preserved contract detail (former plan: ux-phase25.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase25-0002 -->

Contract for the §13 P2 box in `.agents/requirements/ux.md`: "OS <!-- req:ux-phase25-0003 -->
notifications (Tauri/browser permission) for long tasks, opt-in, with
in-app mirror." Phases 1–24 covered launchpad, palette/states,
cheat-sheet/offline/toast rules, help centre, motion, keybinding
conflicts, auth form, window title, dangerous settings, contextual
help, UI zoom, launchpad cards, i18n parity, onboarding profile
picker, progressive disclosure, settings synonyms, coach marks,
what's-new deep links, localised time/numbers, help search,
feature-discovery tips, notification preferences with quiet hours,
and opt-in sound cues.

## Problem <!-- req:ux-phase25-0004 -->

A long import, export, build or agent run finishes while Dockflow is <!-- req:ux-phase25-0005 -->
behind another window and the toast expires unseen. The notification
centre keeps the record (the in-app mirror), but nothing reaches the
user at the moment it matters. Phases 23–24 gave every toast one
gate, a category and an optional sound; OS notifications hang off
that same gate so they can never announce a suppressed notification.

## Contract <!-- req:ux-phase25-0006 -->

- **Settings** (General section, `settings.json`; persisted <!-- req:ux-phase25-0007 -->
  localStorage + Postgres per account, defaults reproduce stock
  silence exactly):
  - `general.osNotificationsEnabled` — boolean, default `false` <!-- req:ux-phase25-0008 -->
    (opt-in). Turning it on asks the browser/OS for permission on
    the next user gesture (browsers require one); a denied
    permission is honoured silently and never re-asked in a loop.
  - `general.osNotificationsOnlyWhenAway` — boolean, default <!-- req:ux-phase25-0009 -->
    `true`: only notify when the Dockflow window is hidden or
    unfocused, so looking at the app never double-notifies (toast +
    OS banner for the same event). Turning it off notifies always.
  - Not theme-managed: a personal preference, like phases 23–24. <!-- req:ux-phase25-0010 -->
- **Pure engine** `packages/client/src/lib/os-notifications/` (one function per <!-- req:ux-phase25-0011 -->
  file):
  - `os-notification-preferences.ts` — types + stock defaults <!-- req:ux-phase25-0012 -->
    (off, only-when-away, no quiet window).
  - `resolve-os-notification-preferences(values)` — settings <!-- req:ux-phase25-0013 -->
    record → typed preferences, junk → stock; carries the phase-23
    quiet window.
  - `should-show-os-notification(input, preferences, date)` — the <!-- req:ux-phase25-0014 -->
    one decision: master off, permission not granted, `loading`
    type, empty/non-string title, inside quiet hours (every
    category — a warning breaks through visually, it does not
    banner at 3am, same rule as sound), or window visible+focused
    while only-when-away is on all stay silent. Category toggles
    and quiet-hour suppression of success/info already happened at
    the phase-23 toast gate before this is consulted.
  - `os-notification-payload(input)` — title/body/tag for the OS: <!-- req:ux-phase25-0015 -->
    whitespace-collapsed, title capped at 120 chars, body at 240
    (ellipsis on truncation), stable tag per toast id so an update
    replaces rather than stacks, `silent: true` because the
    phase-24 cue system owns sound.
  - `os-notification-gate.ts` — live registry fed by <!-- req:ux-phase25-0016 -->
    `applySettings`; the toast manager calls
    `announceOsNotification({id,type,title,description})` only for
    toasts that pass the phase-23 gate (allowed add,
    suppressed→allowed revive, live type change — the promise
    loading → success/error path is exactly the long-task case).
    Permission is requested lazily on the first user gesture after
    enabling. Clicking an OS notification focuses the window and
    closes the banner; the in-app mirror is the existing
    notification-centre record every toast already writes.
  - No new dependencies, no profile special cases, no server <!-- req:ux-phase25-0017 -->
    procedure. Tauri uses the same Web Notification API surface in
    its webview; where the API is absent everything is a no-op.
- **Copy**: settings labels/descriptions in `settings.json`; <!-- req:ux-phase25-0018 -->
  what's-new entry. No new i18n keys (settings copy follows the
  existing schema pattern).

## Verification <!-- req:ux-phase25-0019 -->

Unit tests (`.dev/tests/unit/os-notifications.test.ts`): stock defaults <!-- req:ux-phase25-0020 -->
silent, junk resolves to stock, permission states, loading/empty
title silence, quiet hours silence every category (wrap-aware),
only-when-away vs always, payload truncation/tag stability/silent.
Settings schema/defaults + i18n-parity suites stay green. Biome
clean on touched files; toast/settings bun-build syntax ok. Check
after merge + hard-reload: Settings → General, turn OS
notifications on (permission prompt on next click), start a long
task, switch away — banner appears on completion, click returns to
Dockflow and the bell history holds the same entry; with the window
focused no banner; quiet hours covering now suppress the banner.
