# Styling §B/§J — per-region density override

Status: built 2026-12-27 (branch `agent/styling-region-density`).
Checklist: `.agents/notes/requirements/styling-engine.md` §B (per-region density override:
compact sidebar, comfortable content).

## Contract

General customisation, no profile special cases. Per-surface density
(§J: chrome/lists/forms/chat) rewrites var subsets globally; this adds
the orthogonal axis — shell **regions** — so one region can be compact
while another stays comfortable, whatever the global/surface presets say.

- Settings (select, theme-managed, default `inherit`):
  `appearance.densitySidebar`, `appearance.densityTitlebar`,
  `appearance.densityStatusbar`, `appearance.densityMain`.
  Values `inherit | compact | comfortable | spacious`; junk inherits.
  Profiles ship them as data like the surface densities.
- Engine: `packages/client/src/lib/density/resolve-region-density.ts` —
  `DENSITY_REGIONS`, `regionDensityKey`, `resolveRegionDensity`
  (reuses the §J `SurfaceDensity` type/resolver semantics).
- Stamping: `applySettings` writes
  `html[data-density-region-<region>]`, patches omitting a key keep
  the live choice, same as surface density.
- CSS (`index.css`, after the per-surface blocks): an explicit region
  choice rewrites the full `--density-*` bundle **scoped to that
  region's container** (`[data-shell-region-container="<region>"]`,
  main = `.dockflow-main-card`), so rows/controls/padding inside the
  region follow it and nothing outside changes. Region blocks sit
  after global + surface blocks: region wins inside its region,
  surface/global still govern everywhere else. Bar-height vars are
  not rewritten per-region (bar geometry stays global/chrome-owned,
  spacing contract untouched); `--chrome-control-height` is, so bar
  controls follow their region.
- Explicit theme-var values (inline on `<html>`) still win over the
  region bundle for vars they pin, same as global density.

## Verification

Unit tests pin region keys/resolution, settings schema + defaults +
theme-managed membership, and the CSS blocks (each region × preset
present, scoped selector, after surface blocks). Biome + bun-build.
