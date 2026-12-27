# Video slice 23 — Interface & Customisation (§26)

Contract (2026-12-27). No new dependencies, no profile special cases:
every knob is a general `video.*` settings key (theme-managed, so a
profile `video.json` layer ships defaults as data) or general shell
systems (theme vars, context-menu contributions, omnibar).

## Settings keys (interface area, stock = current behaviour)

- `video.viewMode`: `normal` | `minimal` | `fullscreen-controller`
- `video.toolbarControls`: comma list, `-id` hides; order = render order
- `video.playlistColumns`: comma list `id[:widthPx]`, `-id` hides
- `video.dockedSections`: comma list, `-id` hides a sidebar section
- `video.statusReadout`: boolean (codec/bitrate/buffer/dropped/rate line)
- `video.reducedMotion`: `auto` | `on` | `off`
- `video.highContrast`: boolean
- `video.colourBlindSafe`: boolean (status = icon + label, never colour-only)

## Engine `src/lib/video-interface.ts` (pure)

Toolbar control catalogue + parse/serialise/move/toggle/reset;
playlist column catalogue + widths (clamped 48–480px); dockable
section catalogue; view-mode resolution (fullscreen controller only
in fullscreen, minimal hides sidebar+transport chrome); status
readout formatting with locale numbers; accessibility resolution
(reduced-motion auto follows media query input, high-contrast class
tokens, colour-blind-safe indicator descriptors); target-aware
context-menu item builder (surface / playlist item / library item).

## Server `src/server/video-interface.ts` (auto-MCP)

`video.interfaceCatalogue`, `video.interfaceResolve` (settings map +
runtime state → resolved layout, status line, context menus).
Protected, no media access.

## Panel

New **Interface** sidebar section: view-mode picker, toolbar control
show/hide + reorder, column chooser + width, docked-section toggles,
accessibility toggles, live status-readout preview. Panel consumes
view mode (minimal/fullscreen-controller), status line under the
transport, reduced-motion/high-contrast classes on the panel root.
EN/CS/SK `video.interface.*` strings, i18n parity gated.

Honest partials: transport-bar internal buttons keep their layout
(toolbar customisation drives the global toolbar contribution order/
visibility set + section editor); playlist table columns apply to the
section editor readout until the queue renders as a table.

Status: built slice 23 (2026-12-27), parity 235 → 242 checked.
