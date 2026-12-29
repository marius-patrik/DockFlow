# UX phase 17 — first-use coach marks

Contract for the §1 P1 box in `.agents/notes/requirements/ux.md`: "First-use
coach marks for omnibar, context menus, global toolbar, pinned
placement — one at a time, dismiss forever, respect reduced motion."

## Contract

- **One at a time, in order**: omnibar → global toolbar → pinned
  placement → context menus. A mark whose anchor element is not in
  the current shell layout (profile hid it) is skipped for now, not
  marked seen, so it can still appear if the element returns.
- **Anchors are shell data**: marks point at
  `[data-shell-element="omnibar"|"toolbar-actions"|"pinned-list"]`
  — the same element ids every profile places — so no profile gets
  a special case; the card and highlight ring use semantic theme
  tokens and restyle per profile. Context menus have no single
  element, so that mark is a centred card saying right-click works
  everywhere.
- **Dismiss forever**: "Got it"/Next marks that one seen; "Skip
  tour" marks all seen; Escape dismisses the current mark. Seen
  state is localStorage (`dockflow-coach-marks-v1`), per browser,
  consistent with other first-use state. Marks never show in zen
  mode or shell-layout edit mode, and never block the shell (the
  highlight ring is pointer-events-none; only the card takes input).
- **Reduced motion**: no enter animation when
  `useReducedMotion()` (OS setting or `appearance.motion` off);
  otherwise a short fade using the motion tokens.
- **Pure logic** in `packages/client/src/lib/coach-marks/` (one function per file):
  registry, `parseSeenCoachMarks` (junk/unknown tolerant),
  `markCoachMarkSeen` (immutable, deduped, canonical order),
  `nextCoachMark` (first unseen with an available anchor),
  `placeCoachMark` (card position clamped to the viewport, above
  or below the anchor by available space).
- Copy is i18n `coachMark.*` EN/CS/SK (parity-enforced, phase 13).
  What's-new entry names the surface. No new dependencies.

## Verification

- Unit tests `.dev/tests/unit/coach-marks.test.ts`: registry order,
  parse junk, mark seen canonical, next skips seen/unavailable,
  placement clamping above/below.
- i18n parity green with new keys in all locales.
- Biome clean on touched files; bun build syntax check.
- Headless screenshot pending (same caveat as phases 3–16); the §1
  box is flipped with that caveat noted.
