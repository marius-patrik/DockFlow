# packages/client/src/components — agent notes

Root rules: [`../../../../.agents/AGENTS.md`](../../../../.agents/AGENTS.md) (binding).
This file adds only component-local gotchas; keep it short.

Form follows function.

- No secondary headers/toolbars inside panels; tools go through the titlebar hook systems (global toolbar registry, context-menu contributions, keybinding registry, custom tooltips — never native `title=`). When the global toolbar is not placed/visible, panels render the same registry through `PanelToolbar` (`general.panelToolbar` auto|always|never).
- No profile special cases: no `if (profile === …)` branches. Dimensions/colours/icons/menus are layer data over shared components; inexpressible looks become a general customisation capability for all profiles.
- One spacing token, measured equal everywhere; gap junctions are half-gap padding inside touching group boxes — measure card borders, not group boxes.
- Base UI trigger wrappers overwrite `data-slot` (target `[data-sidebar="menu-button"]` etc.); variants are `data-horizontal:`, not `data-orientation`. cmdk selected state is `data-[selected=true]`.
- Button-based cards/rows inherit `whitespace-nowrap shrink-0` — override `min-w-0 shrink whitespace-normal`; bare `grid` columns size to min-content, use `minmax(0,1fr)`.
- Sidebar sizing: fixed elements intrinsic-height shrink-0, growing section flex-basis 0% + internal scroll; list rows min-w-0 + truncate. Derive file highlighting from active panel id, never the never-cleared `selectedFile`.
- Vendor dirs (`hairline/`, `react-bits/`) are lint-exempt; edit them only for exact-optional widening / token colours / RTL logical-property conversion (physical Tailwind utilities to `ms/me/ps/pe/start/end/text-start/border-s/e/rounded-s/e` where the mechanism mirrors; JS-geometry, physical side APIs and axis surfaces stay physical per the exact per-file allowances in `.dev/tests/unit/logical-properties-audit.test.ts`).
- `animateOnHover` belongs to the AnimatedIcon wrapper only; never spread it into static lucide-react glyphs (DOM prop warning).
