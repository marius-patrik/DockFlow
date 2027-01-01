# KiCad board setup completion (slice 33) <!-- req:kicad-board-setup-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §5. <!-- req:kicad-board-setup-0002 -->

## Model (optional fields on `BoardDesignSetup`, absent = defaults) <!-- req:kicad-board-setup-0003 -->

- `appearance`: `{ themeId, customColours: Record<layer,hex>, <!-- req:kicad-board-setup-0004 -->
  opacity: Record<layer,0..1>, highContrast: boolean,
  soloLayer: string|null, favourites: string[] }`
- `layerPresets`: `{ name, visible: string[] }[]` (user layer sets) <!-- req:kicad-board-setup-0005 -->
- `grid`: `{ presetId, xMm, yMm, magnetic: { pads, trackEnds, <!-- req:kicad-board-setup-0006 -->
  graphics, origin } }`

Existing fields gain panel editors: `layerTypes`, `userLayerNames`, <!-- req:kicad-board-setup-0007 -->
`disabledTechnicalLayers`, stackup entries (material/thickness/
epsilonR/lossTangent), `copperFinish`, `maskColour`, `silkColour`,
`origin`, `auxOrigin`, `gridOrigin`.

## Engine `plugins/pcb/functions/board-appearance.ts` (pure) <!-- req:kicad-board-setup-0008 -->

- `BOARD_THEMES` catalogue (KiCad default, dark, light, high-contrast, <!-- req:kicad-board-setup-0009 -->
  colourblind-safe) + `exportBoardTheme` / `parseBoardTheme` JSON
  round-trip (junk-tolerant, hex-validated).
- `resolveLayerDisplay(setup, layer, {hidden, activeLayer})` → <!-- req:kicad-board-setup-0010 -->
  `{ visible, opacity, colour }`: solo wins, disabled technical
  hidden, high-contrast dims inactive layers to grey at low opacity.
- `BUILTIN_LAYER_PRESETS` (all, copper, outer, inner, technical, <!-- req:kicad-board-setup-0011 -->
  silkscreen) + `applyLayerPreset` → hidden set; user presets saved
  in setup.
- `GRID_PRESETS` (mm/mil ladder + custom) and <!-- req:kicad-board-setup-0012 -->
  `magneticSnap(board, setup, point, radiusMm)` → nearest pad centre /
  track end / graphic endpoint / origin within radius, priority
  pad > track end > graphic > origin, honouring magnetic toggles.
- Stackup ops: `updateStackupEntry`, `addDielectricPair` (keeps copper <!-- req:kicad-board-setup-0013 -->
  count = setup), `removeStackupEntry` (refuses copper), finish/mask/
  silk catalogues.
- `normalizeAppearance` / `normalizeGrid` clamp junk input. <!-- req:kicad-board-setup-0014 -->

## Server (`kicad.setup.*`, auto-MCP) <!-- req:kicad-board-setup-0015 -->

`appearanceCatalogue`, `resolveDisplay`, `layerPreset`, <!-- req:kicad-board-setup-0016 -->
`magneticSnap`, `themeExport`, `themeImport`, `stackupOp`.
`setupInput` gains the optional fields above.

## Panel <!-- req:kicad-board-setup-0017 -->

Board Setup section becomes the one-place dialog equivalent: layers <!-- req:kicad-board-setup-0018 -->
(type, user name, technical toggle, opacity, solo, favourite),
appearance (theme, high contrast, custom colour, theme export/import),
layer presets (builtin + save current), stackup entry editor +
finish/mask/silk, origins, grid preset + magnetic toggles.
BoardEditor honours solo/high-contrast/custom colours and magnetic
snap on cursor placement.

## Verification <!-- req:kicad-board-setup-0019 -->

Unit tests `.dev/tests/unit/kicad-board-appearance.test.ts` and `.dev/tests/unit/kicad-board-setup.test.ts`; smoke checks in `.dev/scripts/kicad-smoke.ts`. <!-- req:kicad-board-setup-0020 -->

## Preserved contract detail (former plan: kicad-board-setup.md; disposition: preserved) <!-- req:kicad-board-setup-0021 -->

Contract detail from the former plan that the rows above do not carry <!-- req:kicad-board-setup-0022 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### KiCad board setup completion (PCB slice 33) <!-- req:kicad-board-setup-0023 -->

Contract for §5 Board setup and stackup remainder. No new dependencies, <!-- req:kicad-board-setup-0024 -->
no profile special cases: appearance is general board data.
