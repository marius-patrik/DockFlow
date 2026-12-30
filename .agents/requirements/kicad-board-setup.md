# KiCad board setup completion (slice 33)

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §5.

## Model (optional fields on `BoardDesignSetup`, absent = defaults)

- `appearance`: `{ themeId, customColours: Record<layer,hex>,
  opacity: Record<layer,0..1>, highContrast: boolean,
  soloLayer: string|null, favourites: string[] }`
- `layerPresets`: `{ name, visible: string[] }[]` (user layer sets)
- `grid`: `{ presetId, xMm, yMm, magnetic: { pads, trackEnds,
  graphics, origin } }`

Existing fields gain panel editors: `layerTypes`, `userLayerNames`,
`disabledTechnicalLayers`, stackup entries (material/thickness/
epsilonR/lossTangent), `copperFinish`, `maskColour`, `silkColour`,
`origin`, `auxOrigin`, `gridOrigin`.

## Engine `packages/client/src/lib/kicad/board-appearance.ts` (pure)

- `BOARD_THEMES` catalogue (KiCad default, dark, light, high-contrast,
  colourblind-safe) + `exportBoardTheme` / `parseBoardTheme` JSON
  round-trip (junk-tolerant, hex-validated).
- `resolveLayerDisplay(setup, layer, {hidden, activeLayer})` →
  `{ visible, opacity, colour }`: solo wins, disabled technical
  hidden, high-contrast dims inactive layers to grey at low opacity.
- `BUILTIN_LAYER_PRESETS` (all, copper, outer, inner, technical,
  silkscreen) + `applyLayerPreset` → hidden set; user presets saved
  in setup.
- `GRID_PRESETS` (mm/mil ladder + custom) and
  `magneticSnap(board, setup, point, radiusMm)` → nearest pad centre /
  track end / graphic endpoint / origin within radius, priority
  pad > track end > graphic > origin, honouring magnetic toggles.
- Stackup ops: `updateStackupEntry`, `addDielectricPair` (keeps copper
  count = setup), `removeStackupEntry` (refuses copper), finish/mask/
  silk catalogues.
- `normalizeAppearance` / `normalizeGrid` clamp junk input.

## Server (`kicad.setup.*`, auto-MCP)

`appearanceCatalogue`, `resolveDisplay`, `layerPreset`,
`magneticSnap`, `themeExport`, `themeImport`, `stackupOp`.
`setupInput` gains the optional fields above.

## Panel

Board Setup section becomes the one-place dialog equivalent: layers
(type, user name, technical toggle, opacity, solo, favourite),
appearance (theme, high contrast, custom colour, theme export/import),
layer presets (builtin + save current), stackup entry editor +
finish/mask/silk, origins, grid preset + magnetic toggles.
BoardEditor honours solo/high-contrast/custom colours and magnetic
snap on cursor placement.

## Verification

Unit tests `.dev/tests/unit/kicad-board-appearance.test.ts` and `.dev/tests/unit/kicad-board-setup.test.ts`; smoke checks in `.dev/scripts/kicad-smoke.ts`.
