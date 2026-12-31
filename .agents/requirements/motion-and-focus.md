# Motion, micro-interactions and keyboard focus — requirements <!-- req:motion-and-focus-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Positive contract: what the system does. <!-- req:motion-and-focus-0002 -->

## Audit findings (2026-12-27) <!-- req:motion-and-focus-0003 -->

- First-party motion is CSS (`tw-animate-css` enter/exit utilities + <!-- req:motion-and-focus-0004 -->
  Tailwind transitions); the `motion` package serves vendor React Bits
  components. Durations were scattered literals (100/150/200/250/300/500ms,
  `ease-linear`, `ease-in-out`, one cubic-bezier in toast).
- Reduced motion was honoured by animated icons and the used Hairline chat <!-- req:motion-and-focus-0005 -->
  components only; menus/dialogs/sheets/sidebar/toast animated regardless.
- Hover states are consistent (accent fill); `transition-all` on buttons, <!-- req:motion-and-focus-0006 -->
  badges, switches, tabs and progress also transitioned layout properties.
- Keyboard: Base UI owns menus/dialogs/selects (arrows, Escape, focus <!-- req:motion-and-focus-0007 -->
  return). Tab-through of the shell reaches every control with a visible
  ring, at three widths (2px sidebar, 3px controls, browser-default 1px on
  unstyled buttons such as the omnibar and git sign-in). Tab order follows
  DOM order (sidebar, titlebar, main, status bar).
- Dockview tab/panel switches are instant by design (geometry never <!-- req:motion-and-focus-0008 -->
  transitions; latency budget).

## Contract <!-- req:motion-and-focus-0009 -->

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
