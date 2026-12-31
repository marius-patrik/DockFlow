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
- **Focus**: one visible ring everywhere — 2px `var(--ring)`. Controls with <!-- req:motion-and-focus-0014 -->
  a `focus-visible:ring-*` utility keep it; every other focusable element
  gets the global `:focus-visible` outline in index.css (Dockview tabs,
  Monaco and xterm keep their own focus rendering). Focus indication is
  instant (never transitioned in).
- **Motion package**: first-party adoption wraps the subtree in <!-- req:motion-and-focus-0015 -->
  `MotionConfig reducedMotion="user"` and uses the token durations/easings
  as transition values, so JS and CSS motion match.
