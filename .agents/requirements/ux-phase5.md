# UX programme phase 5 — motion honoured everywhere <!-- req:ux-phase5-0001 -->

Preserved contract detail (former plan: ux-phase5.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase5-0002 -->

Contract for the phase-5 slice of `.agents/requirements/ux.md` (§9 P0: <!-- req:ux-phase5-0003 -->
"`prefers-reduced-motion` + in-app toggle honoured everywhere (icons,
dock magnification, panel transitions, chat streaming)"). Positive
statements of what the system does. Styling/UX is the priority
programme; everything works through the shared
systems (settings, theme vars) with no profile special cases.

## One resolver for every motion decision <!-- req:ux-phase5-0004 -->

- `appearance.motion` (`system` | `full` | `reduced` | `off`, default <!-- req:ux-phase5-0005 -->
  `system`) plus the OS `prefers-reduced-motion` query resolve through
  one pure function, `resolveMotionPreference(setting, osReduced)` in
  `packages/client/src/lib/motion-preference.ts`, returning `full` | `reduced` |
  `off`: `full` overrides the OS, `reduced`/`off` always still motion,
  `system` (and any unknown value) follows the OS.
- CSS motion already keys off the `html[data-motion]` stamp the <!-- req:ux-phase5-0006 -->
  settings applier writes, with the OS query winning unless the
  setting is `full` (`packages/client/src/index.css` motion block). JS-driven motion
  uses the same resolver via `useMotionPreference()` /
  `useReducedMotion()`, so CSS and JS can never disagree.
- The OS query is one shared `matchMedia` listener <!-- req:ux-phase5-0007 -->
  (`useSyncExternalStore`), live in both directions.

## Consumers <!-- req:ux-phase5-0008 -->

- Animated icons (`useIconAnimationEnabled`): `appearance.animateIcons` <!-- req:ux-phase5-0009 -->
  toggle AND resolved preference `full`.
- Dock magnification: hover scaling is JS transform motion, so the <!-- req:ux-phase5-0010 -->
  floating dock magnifies only when the resolved preference is `full`;
  the `general.pinnedDockMagnification` setting and its context-menu
  toggle keep their meaning (the preference gates, never rewrites the
  setting).
- Panel transitions, menus, dialogs, skeleton shimmer and the chat <!-- req:ux-phase5-0011 -->
  streaming caret are CSS animation/transition and are stilled by the
  global `index.css` motion block under `reduced`/`off`/OS-reduced.

## Verification <!-- req:ux-phase5-0012 -->

- `.dev/tests/unit/motion-preference.test.ts`: full resolver truth table <!-- req:ux-phase5-0013 -->
  (every setting × OS state, unknown setting values) and the
  animation-allowed predicate.
- Biome clean on touched files; dock magnification and icon behaviour <!-- req:ux-phase5-0014 -->
  checked by reading the wired code paths (headless screenshot pending
  a quieter VM, same caveat as phases 3–4).
- The §9 box flips only with that evidence named in the same change; <!-- req:ux-phase5-0015 -->
  the frame-time-trace half of the neighbouring §9 P0 stays open.
