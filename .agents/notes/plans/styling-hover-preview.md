# Styling §N — pinned hover preview + jump list

Status: done 2026-12-27 (branch `agent/styling-hover-preview`).
Checklist: `.agents/notes/requirements/styling-engine.md` §N (taskbar thumbnail previews /
jump lists on hover).

## Contract

General customisation, no profile special cases; defaults reproduce
stock exactly (hover shows the plain title tooltip).

- Setting `general.pinnedHoverPreview` (select, theme-managed, in
  pinned-list `settingsKeys`): `off` (default) | `preview` |
  `jump-list` | `both`. Applies to every pinned surface (floating
  dock, activity bars, sidebar pinned list) because all of them render
  the shared pinned-app button. Junk values resolve to `off`.
- Setting `general.pinnedHoverDelay` (number, ms, default 600,
  0–3000, theme-managed): hover dwell before the card opens, so
  sweeping across the dock does not flash cards. The plain tooltip
  keeps `appearance.tooltipDelay`.
- Hover card (Base UI PreviewCard, new `ui/preview-card.tsx`
  primitive in the popover style): replaces the title tooltip while
  the mode is not `off` and tooltips are enabled.
  - Preview: schematic miniature of the panel surface — icon,
    title, open/active state, badge count. It is a schematic, not a
    live DOM thumbnail (no html-to-image dependency); state is real.
  - Jump list: real actions — Open/Focus, Close panel (when open),
    Pin/Unpin — wired to the same layout/settings calls as the
    context menu.
- Theme vars (Dock group, registry + `index.css` defaults):
  `--pinned-hover-width`, `--pinned-hover-radius`,
  `--pinned-hover-padding`, `--pinned-hover-gap`,
  `--pinned-hover-thumbnail-height`,
  `--pinned-hover-thumbnail-background`,
  `--pinned-hover-thumbnail-foreground`.
- Profile data: Windows ships `both` (taskbar thumbnail + jump
  list); macOS ships `preview`. Any profile/user can do the same.
- Context menu: Dock submenu gains a Hover preview choice.

## Verification

Unit tests `.dev/tests/unit/pinned-hover.test.ts`: mode junk repair,
card state/action matrix (closed/open/active × pinned/unpinned ×
badge), delay clamping, settings schema/defaults/theme-managed +
shell-layout keys, profile data, theme vars registered with CSS
defaults, no profile-identity branch in the button.
