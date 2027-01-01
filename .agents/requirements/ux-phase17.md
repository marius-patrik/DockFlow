# UX phase 17 — first-use coach marks <!-- req:ux-phase17-0001 -->

Preserved contract detail (former plan: ux-phase17.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase17-0002 -->

Contract for the §1 P1 box in `.agents/requirements/ux.md`: "First-use <!-- req:ux-phase17-0003 -->
coach marks for omnibar, context menus, global toolbar, pinned
placement — one at a time, dismiss forever, respect reduced motion."

## Contract <!-- req:ux-phase17-0004 -->

- **One at a time, in order**: omnibar → global toolbar → pinned <!-- req:ux-phase17-0005 -->
  placement → context menus. A mark whose anchor element is not in
  the current shell layout (profile hid it) is skipped for now, not
  marked seen, so it can still appear if the element returns.
- **Anchors are shell data**: marks point at <!-- req:ux-phase17-0006 -->
  `[data-shell-element="omnibar"|"toolbar-actions"|"pinned-list"]`
  — the same element ids every profile places — so no profile gets
  a special case; the card and highlight ring use semantic theme
  tokens and restyle per profile. Context menus have no single
  element, so that mark is a centred card saying right-click works
  everywhere.
- **Dismiss forever**: "Got it"/Next marks that one seen; "Skip <!-- req:ux-phase17-0007 -->
  tour" marks all seen; Escape dismisses the current mark. Seen
  state is localStorage (`dockflow-coach-marks-v1`), per browser,
  consistent with other first-use state. Marks never show in zen
  mode or shell-layout edit mode, and never block the shell (the
  highlight ring is pointer-events-none; only the card takes input).
- **Reduced motion**: no enter animation when <!-- req:ux-phase17-0008 -->
  `useReducedMotion()` (OS setting or `appearance.motion` off);
  otherwise a short fade using the motion tokens.
- **Pure logic** in `packages/client/src/lib/coach-marks/` (one function per file): <!-- req:ux-phase17-0009 -->
  registry, `parseSeenCoachMarks` (junk/unknown tolerant),
  `markCoachMarkSeen` (immutable, deduped, canonical order),
  `nextCoachMark` (first unseen with an available anchor),
  `placeCoachMark` (card position clamped to the viewport, above
  or below the anchor by available space).
- Copy is i18n `coachMark.*` EN/CS/SK (parity-enforced, phase 13). <!-- req:ux-phase17-0010 -->
  What's-new entry names the surface. No new dependencies.

## Verification <!-- req:ux-phase17-0011 -->

- Unit tests `.dev/tests/unit/coach-marks.test.ts`: registry order, <!-- req:ux-phase17-0012 -->
  parse junk, mark seen canonical, next skips seen/unavailable,
  placement clamping above/below.
- i18n parity green with new keys in all locales. <!-- req:ux-phase17-0013 -->
- Biome clean on touched files; bun build syntax check. <!-- req:ux-phase17-0014 -->
- Headless screenshot pending (same caveat as phases 3–16); the §1 <!-- req:ux-phase17-0015 -->
  box is flipped with that caveat noted.
