# UX phase 26 — notification centre accuracy (badge counts)

Contract for the §13 P1 remainder in `.agents/notes/requirements/ux.md`:
"Notification preferences per category; quiet hours; badge counts
accurate and clearable." Phases 23–25 delivered preferences, quiet
hours, sound cues and OS notifications; the bell/centre landed with
the VS Code status-items slice. This phase makes its badge honest.

## Problem

The centre recorded every toast `add` verbatim and nothing else:

- A promise toast recorded its **loading** title ("Saving…") as an
  unread notification; the success/error outcome arrived via
  `update`, which never recorded — so the badge counted work in
  progress and the centre never showed how it ended.
- Re-adding or updating a toast with a stable id created duplicate
  records, inflating the unread count.
- The centre menu rendered only the newest 12 records while opening
  it marked all (up to the 50 cap) read — records 13–50 were
  counted, cleared from the badge, and never visible.

## Contract

- **Pure upsert** in `packages/client/src/lib/notifications.ts`:
  `upsertNotification(list, record, cap)` keys records by toast id.
  A changed title/description/type replaces the existing record,
  moves it to the front and marks it unread again; an identical
  re-record is a no-op (list returned unchanged, read state kept).
  Records without a toast id always prepend. Cap trimming unchanged.
- **Loading never records.** `recordNotification` skips
  `type: 'loading'` — in-progress work is not a notification; its
  outcome records when the toast updates to success/error/info.
- **Toast manager records outcomes.** `add` records with the real
  toast id (including gate-suppressed adds — the centre is the
  mirror for suppressed toasts); `update` records the merged
  content/type on every path: suppressed-stays-suppressed,
  suppressed-revives, live type/content change, and update into a
  disabled category (closed visually, outcome still mirrored).
- **Centre shows everything it counts.** The bell menu renders all
  retained records (cap 50, scrollable) instead of the newest 12,
  so mark-read-on-open never hides an unseen record. Badge,
  aria-label, clear-all and do-not-disturb behaviour unchanged.
- No new settings, dependencies, i18n keys or profile special cases;
  session-scoped history exactly as before.

## Verification

Unit tests (`.dev/tests/unit/notifications.test.ts`): append/cap,
upsert replace + move-to-front + re-unread, identical re-record
no-op, distinct ids coexist, unread/mark-read/clear helpers,
loading skipped and outcome recorded through the store.
