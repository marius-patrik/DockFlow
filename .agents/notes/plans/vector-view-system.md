# Vector View System — plan + contract (slice 28, parity §18)

Status: built slice 28 (431 checked / 283 open). No new dependencies, no profile special cases.

## Scope

§18 depth: rulers/guides/grid rendering + prefs, snap-to-pixel/pixel
preview, trim/presentation, outline/GPU/CPU preview status, zoom tool
math (click/Alt/marquee/scrubby/animated), hand pan, view rotation,
navigator thumbnail mapping, Info readout (cursor/selection/colour under
cursor), Define Perspective Grid validation, perspective presets +
lock/station-point, vanishing-point/horizon moves, in-plane move/scale
for perspective-attached artwork.

## Contract

- Engine `packages/client/src/lib/illustrator/view-system.ts`, pure functions over the
  document model; junk-tolerant numeric inputs (clamped, never NaN out).
- Model: `viewPrefs` gains `gridColor`, `gridInFront`, `guideStyle`,
  `pixelPreview`, `alignNewObjectsToPixelGrid`, `presentationMode`,
  `previewMode` (`gpu|cpu|outline`), `animatedZoom`, `scrubbyZoom`;
  document gains optional `perspectivePresets` (name + grid snapshot).
  All defaulted in `createDocument`; old documents normalize unchanged
  (viewPrefs spread-merge already in `normalizeDocument`).
- Procedures (auto-MCP, `packages/server/src/illustrator-view.ts`, spread into the
  illustrator router): `viewCatalogue`, `viewOp` (guides make/release/
  clear, pixel-align selection, perspective preset save/apply/delete,
  vanishing-point/horizon move, in-plane move/scale), `viewInfo`
  (info readout + ruler/grid geometry for a viewport).
- Panel: new **View** sidebar tab (`ViewPanel.tsx`) — rulers/unit/origin,
  grid, guides, snap/pixel, trim/presentation, preview mode, zoom
  controls + navigator thumbnail, rotation, Info readout, Define
  Perspective Grid fields, presets, locks. Canvas overlay renders
  rulers, grid, trim mask, outline paths; wheel zoom anchors at cursor;
  Shift+P / Ctrl+Shift+I toggle perspective grid.
- i18n: panel strings follow the existing illustrator panel convention
  (English literals in panel components; §25 remains its own slice).

## Verification

Unit tests `.dev/tests/unit/illustrator-view-system.test.ts`, illustrator
smoke checks, Biome error-level on touched files, bun-build of panel +
server router. Full tsc/headless under parallel load is the standing
caveat; check after merge + hard-reload via the View tab.
