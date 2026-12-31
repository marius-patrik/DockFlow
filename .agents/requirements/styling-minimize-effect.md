# Styling §H/§N — window minimize effect + minimise into icon <!-- req:styling-minimize-effect-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:styling-minimize-effect-0002 -->

## Contract <!-- req:styling-minimize-effect-0003 -->

General customisation, no profile special cases. Desktop minimize <!-- req:styling-minimize-effect-0004 -->
(`minimizePanelById` / `restoreMinimizedPanel` in `packages/client/src/lib/layout.ts`)
gains a motion choice; every profile and user sets it as data.

- Setting `appearance.windowMinimizeEffect` (select, theme-managed): <!-- req:styling-minimize-effect-0005 -->
  `scale` (default) | `genie` | `none`. Junk values resolve to
  `scale`. Applies to tiled and floating windows alike; restore
  plays the same effect in reverse.
- Setting `general.pinnedDockMinimizeIntoIcon` (boolean, default <!-- req:styling-minimize-effect-0006 -->
  true, theme-managed): when on and the panel has a button on a
  pinned surface (floating dock, activity bars, sidebar pinned
  list), the window animates into that button's rect; when off or
  no button exists, it animates in place toward its own centre.
- Theme vars (Motion group, registry + `index.css` defaults): <!-- req:styling-minimize-effect-0007 -->
  `--motion-duration-minimize` (320ms), `--window-minimize-scale`
  (final in-place scale, 0.08), `--window-minimize-genie-skew`
  (max genie skew in degrees, 12). Easing reuses
  `--motion-ease-emphasized`.
- Engine: pure keyframe geometry in <!-- req:styling-minimize-effect-0008 -->
  `packages/client/src/lib/window-minimize/minimize-keyframes.ts` (source rect,
  optional target rect, effect, direction → WAAPI keyframes;
  genie squeezes horizontally first with skew toward the target,
  scale shrinks uniformly). DOM driver
  `packages/client/src/lib/window-minimize/animate-window-minimize.ts` finds the
  pinned button (`[data-ctx-panel-id]` inside a pinned surface),
  reads duration/easing vars, runs `element.animate`, and always
  calls its completion callback (cancel/error included) so window
  state can never strand mid-animation.
- Motion preference wins: `appearance.motion` reduced/off or OS <!-- req:styling-minimize-effect-0009 -->
  `prefers-reduced-motion` (same resolver as dock magnification)
  makes minimize/restore instant, as does effect `none` or a zero
  duration var.
- State stays synchronous: minimized metadata, store sync and <!-- req:styling-minimize-effect-0010 -->
  layout save happen immediately; only the hide/show of the
  floating element waits for the animation. Restoring during a
  minimize animation (or vice versa) cancels the running one.
- Profile data: macOS ships `genie` + minimise-into-icon on; <!-- req:styling-minimize-effect-0011 -->
  Windows ships `scale`; VS Code ships `none`. Any profile/user
  can do the same.
- No new dependencies, no server change, no MCP surface (window <!-- req:styling-minimize-effect-0012 -->
  motion is client presentation; the minimize/restore commands
  already exist).

## Verification <!-- req:styling-minimize-effect-0013 -->

Unit tests `.dev/tests/unit/window-minimize.test.ts`: effect junk <!-- req:styling-minimize-effect-0014 -->
repair, keyframe geometry (scale to target centre, in-place
fallback, genie non-uniform squeeze + skew sign, restore is the
exact reverse, degenerate rects stay finite), settings
schema/defaults/theme-managed, profile data, theme vars
registered with CSS defaults, layout wiring present, no
profile-identity branch in the engine/driver.
