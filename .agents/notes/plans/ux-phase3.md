# UX programme phase 3 — help, shortcuts & connection state

Contract for the phase-3 slice of `.agents/notes/UX-IMPROVEMENTS.md` (§8 P1
shortcut cheat sheet, §16 P0 help surface, §3 P0 offline/degraded,
§13 P0 toast rules). Positive statements of what the system does.
Styling/UX is the priority programme (Patrik 2026-12-27); every piece
works through the shared systems (keybinding registry, theme vars,
i18n EN/CS/SK, shell layout) with no profile special cases.

## Keyboard shortcuts cheat sheet (§8 P1, §16 P0)

- `help.shortcuts` is a registered keybinding-registry command
  (category Help, default `shift+/` — the `?` key) so it is rebindable
  in Settings, listed in the command palette, and never fires while
  typing in an input/Monaco (registry typing guard).
- The overlay is generated from the live registry: every registered
  command with a non-empty current binding, grouped by category,
  showing the current (possibly user-overridden) binding label.
  Commands without a binding are omitted; overridden bindings are
  marked. A search field filters by label/category/binding text
  (diacritics-insensitive, reusing the palette normaliser).
- The dialog is lazy-loaded on first open (shell chunk budget),
  focus-trapped by the shared Dialog primitive, Esc closes and focus
  returns to the invoker.
- Pure grouping/filter logic lives in `src/lib/shortcut-sheet.ts`
  (one function per file convention for the grouper) with unit tests.

## Connection banner (§3 P0 offline/degraded)

- One shell-level banner appears when the browser reports offline
  (`navigator.onLine` + online/offline events, same source as the
  sync-status element): it states what still works (local panels,
  drafts and settings are saved on this device) and that sync resumes
  automatically on reconnect. It is dismissible for the current
  offline episode and reappears on the next one; reconnecting shows a
  quiet "Back online" confirmation toast.
- The banner is a polite live region (`role="status"`), uses theme
  vars only, and sits above the status bar without shifting panel
  layout (overlay, pointer-events only on its own controls).

## Toast rules (§13 P0)

- The shared Toaster caps the visible stack, pauses auto-dismiss on
  hover/focus, and announces via its live region (Base UI toast
  primitive behaviour, configured in `src/components/ui/toast.tsx`).

## Verification

- `tests/unit/shortcut-sheet.test.ts`: grouping order, unbound
  omission, override marking, diacritics-insensitive filter.
- Headless screenshot: cheat sheet open via `?`, offline banner via
  emulated offline, against the dev server
  (`~/workspace/tools/pwtest/ux-phase3.mjs`, slot dev port 5540).
  Status 2026-12-27: unit tests pass (3/3) and the worktree dev
  build compiles; the headless run and full typecheck are pending a
  quieter VM (Chrome launch and heavy-gate both timed out under
  parallel load), so the parent §3/§8/§13 boxes stay open until the
  screenshot evidence lands.
- Boxes in `.agents/notes/UX-IMPROVEMENTS.md` flip only for the verified
  sub-items, with the evidence named in the same change.
