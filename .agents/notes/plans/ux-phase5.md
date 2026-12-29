# UX programme phase 5 — motion honoured everywhere

Contract for the phase-5 slice of `.agents/notes/requirements/ux.md` (§9 P0:
"`prefers-reduced-motion` + in-app toggle honoured everywhere (icons,
dock magnification, panel transitions, chat streaming)"). Positive
statements of what the system does. Styling/UX is the priority
programme; everything works through the shared
systems (settings, theme vars) with no profile special cases.

## One resolver for every motion decision

- `appearance.motion` (`system` | `full` | `reduced` | `off`, default
  `system`) plus the OS `prefers-reduced-motion` query resolve through
  one pure function, `resolveMotionPreference(setting, osReduced)` in
  `packages/client/src/lib/motion-preference.ts`, returning `full` | `reduced` |
  `off`: `full` overrides the OS, `reduced`/`off` always still motion,
  `system` (and any unknown value) follows the OS.
- CSS motion already keys off the `html[data-motion]` stamp the
  settings applier writes, with the OS query winning unless the
  setting is `full` (`packages/client/src/index.css` motion block). JS-driven motion
  uses the same resolver via `useMotionPreference()` /
  `useReducedMotion()`, so CSS and JS can never disagree.
- The OS query is one shared `matchMedia` listener
  (`useSyncExternalStore`), live in both directions.

## Consumers

- Animated icons (`useIconAnimationEnabled`): `appearance.animateIcons`
  toggle AND resolved preference `full`.
- Dock magnification: hover scaling is JS transform motion, so the
  floating dock magnifies only when the resolved preference is `full`;
  the `general.pinnedDockMagnification` setting and its context-menu
  toggle keep their meaning (the preference gates, never rewrites the
  setting).
- Panel transitions, menus, dialogs, skeleton shimmer and the chat
  streaming caret are CSS animation/transition and are stilled by the
  global `index.css` motion block under `reduced`/`off`/OS-reduced.

## Verification

- `.dev/tests/unit/motion-preference.test.ts`: full resolver truth table
  (every setting × OS state, unknown setting values) and the
  animation-allowed predicate.
- Biome clean on touched files; dock magnification and icon behaviour
  checked by reading the wired code paths (headless screenshot pending
  a quieter VM, same caveat as phases 3–4).
- The §9 box flips only with that evidence named in the same change;
  the frame-time-trace half of the neighbouring §9 P0 stays open.
