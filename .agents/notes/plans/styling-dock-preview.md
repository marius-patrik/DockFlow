# Styling §X — dock/rail preview in Settings

Contract (2026-12-27). Status: implemented 2026-12-27
(branch `agent/styling-dock-preview`). Checklist: `.agents/notes/STYLING-ENGINE.md` §X
("Dock/rail preview in settings (miniature surface)").

## Behaviour

Settings → Pinned panels gains a **live miniature preview** of the
pinned-apps surface, directly under the Placement picker. The preview
is a scaled window stage (shell background, inset main card) with the
surface rendered where the real one sits, using the real pinned panel
icons in their real order and the real theme vars for the surface
(`--dock-*` for the floating dock, `--activitybar-*` for activity
bars, sidebar vars for the sidebar strip). Changing any
`general.pinnedDock*` / `general.activityBar*` setting, the placement,
the pinned list, or the theme re-renders the preview immediately —
it reads the same settings snapshot the live surfaces read, so what
the preview shows is what the shell does. No profile identity is
consulted; every placement previews through the same model.

Per placement:

- **Floating dock**: positioned at the dock position edge
  (bottom/left/right/top) with the configured alignment and scaled
  edge offset; button/icon size from `general.pinnedDockSize` scaled
  to the stage; labels, running indicator and the settings button
  follow their toggles; hover magnification works in the preview
  with the configured scale (gated by the motion preference, like
  the real dock); auto-hide is reported in the caption and shown as
  a dashed edge hint rather than hiding the preview surface.
- **Activity bar (side)**: vertical strip at the configured side,
  account/settings buttons at the foot.
- **Activity bar (top/bottom)**: horizontal strip at that edge with
  the configured alignment, optional start button and labels — the
  bottom + centred form is the taskbar look, previewed as data.
- **Sidebar**: a sidebar strip with pinned rows (icon + label).
- **Hidden**: the bare stage; the caption states the surface is
  hidden.

A caption under the stage reads out the effective configuration
(placement, position/align/offset/size, magnification, auto-hide,
labels) so the miniature is legible even at small size. The preview
is presentational (`aria-hidden` stage, caption carries the facts);
it never opens panels or mutates settings.

## Pure logic

`src/lib/dock-preview/` (one function per file):

- `dock-preview-types.ts` — input snapshot + resolved model types.
- `resolve-dock-preview.ts` — raw settings values in (junk-tolerant,
  same clamps/defaults as the live dock: size 16–128 default 44,
  offset 0–64 default 4, magnification scale 1–2.5 default 1.55),
  miniature model out: surface, orientation, edge, alignment,
  scaled offset/button/icon pixels for a stage scale factor,
  label/indicator/settings/start-button visibility, magnification
  scale (1 when off), auto-hide.
- `dock-preview-caption.ts` — model in, ordered caption facts out
  (stable keys + values; the component localises the labels).

## Wiring

`src/components/settings/DockRailPreview.tsx` reads the settings via
`useSetting` (per-key subscriptions, no shell re-render), the pinned
list + active panel from the app store, and renders the stage.
`PinnedPanelsEditor` mounts it under the Placement picker. New
EN/CS/SK strings under `settings.dockPreview.*`. No new settings,
no new dependencies, no server procedure (UI state only).
