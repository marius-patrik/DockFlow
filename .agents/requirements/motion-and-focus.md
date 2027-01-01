# Motion, micro-interactions and keyboard focus — requirements <!-- req:motion-and-focus-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Positive contract: what the system does. <!-- req:motion-and-focus-0002 -->

## Contract <!-- req:motion-and-focus-0003 -->

- **Tokens** (`packages/client/src/index.css` `:root`): `--motion-duration-fast` (120ms, <!-- req:motion-and-focus-0010 -->
  menus/popovers/tooltips), `--motion-duration-base` (180ms, dialogs,
  sheets, sidebar, panel fade), `--motion-duration-slow` (260ms, toast);
  `--motion-ease-standard`, `--motion-ease-emphasized`. New first-party
  transitions/animations use the tokens; literal durations stay in vendor
  code only.
- **Setting** `appearance.motion`: `system` (default, follows the OS <!-- req:motion-and-focus-0011 -->
  `prefers-reduced-motion`), `full`, `reduced`, `off`. `applySettings`
  stamps `html[data-motion]`; it is a theme-managed key, so profile layers
  set it. Animated icons honour `reduced`/`off` in addition to
  `appearance.animateIcons`.
- **Reduced/off**: `html[data-motion="reduced"|"off"]` and the OS media <!-- req:motion-and-focus-0012 -->
  query (under `system`) collapse every animation/transition duration to
  ~0 and disable smooth scrolling, app-wide, vendor included. State changes
  stay instant and complete (enter/exit utilities land on their end state).
  Loading spinners keep rotating slowly under `reduced` (progress signal),
  and stop under `off`.
- **Micro-interactions**: colour/opacity/transform only, never layout <!-- req:motion-and-focus-0013 -->
  geometry in the shell. Tab activation fades colour over
  `--motion-duration-fast`; panel switches stay instant (latency budget,
  Dockview keeps panels mounted); menus/dialogs/popovers/selects/tooltips share
  the fast token; sheets/sidebar share the base token.
- **Focus**: one visible ring everywhere — `--ring-width` of `--ring` at <!-- req:motion-and-focus-0014 -->
  50% over a `--ring` border, painted as a box-shadow so it always
  follows the control's border radius (an outline paints square corners
  around rounded fields in WebKit-class renderers). Controls with a
  `focus-visible:ring-*` utility keep it; every other focusable element
  gets the same shadow ring from `focus-ring.css` (Dockview tabs,
  Monaco and xterm keep their own focus rendering; forced colors keeps
  a real outline). Focus indication is instant (never transitioned in).
- **Motion package**: first-party adoption wraps the subtree in <!-- req:motion-and-focus-0015 -->
  `MotionConfig reducedMotion="user"` and uses the token durations/easings
  as transition values, so JS and CSS motion match.

## One resolver for every motion decision <!-- req:motion-and-focus-0016 -->

- `appearance.motion` (`system` | `full` | `reduced` | `off`, default <!-- req:motion-and-focus-0017 -->
  `system`) plus the OS `prefers-reduced-motion` query resolve through
  one pure function, `resolveMotionPreference(setting, osReduced)` in
  `packages/client/src/lib/motion-preference.ts`, returning `full` |
  `reduced` | `off`:

<!-- req:motion-and-focus-0018 -->

  | Setting | OS reduced | OS not reduced |
  | --- | --- | --- |
  | `full` | `full` | `full` | <!-- req:motion-and-focus-0023 -->
  | `reduced` | `reduced` | `reduced` | <!-- req:motion-and-focus-0024 -->
  | `off` | `off` | `off` | <!-- req:motion-and-focus-0025 -->
  | `system` or unknown | `reduced` | `full` | <!-- req:motion-and-focus-0026 -->

  So `full` overrides the OS, `reduced`/`off` always still motion, <!-- req:motion-and-focus-0019 -->
  and `system` (and any unknown value) follows the OS.
- CSS motion keys off the `html[data-motion]` stamp the settings <!-- req:motion-and-focus-0020 -->
  applier writes, with the OS query winning unless the setting is
  `full` (`packages/client/src/index.css` motion block). JS-driven
  motion uses the same resolver via `useMotionPreference()` /
  `useReducedMotion()`, so CSS and JS never disagree. The OS query is
  one shared `matchMedia` listener (`useSyncExternalStore`), live in
  both directions.
- Consumers: animated icons (`useIconAnimationEnabled`: <!-- req:motion-and-focus-0021 -->
  `appearance.animateIcons`, default `true`, AND resolved preference
  `full`); dock magnification (hover scaling is JS transform motion,
  so the floating dock magnifies only when the resolved preference is
  `full`; `general.pinnedDockMagnification` and its context-menu
  toggle keep their meaning — the preference gates, never rewrites
  the setting); panel transitions, menus, dialogs, skeleton shimmer
  and the chat streaming caret (CSS animation/transition, stilled by
  the global `index.css` motion block under `reduced`/`off`/OS
  reduced).
- Verification: `.dev/tests/unit/motion-preference.test.ts` covers the <!-- req:motion-and-focus-0022 -->
  full resolver truth table (every setting × OS state, unknown
  setting values) and the animation-allowed predicate.
