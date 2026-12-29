# KiCad design-rule settings depth — slice 36 contract

Status: built (2026-12-27), parity 400/131. Parity: `.agents/notes/requirements/kicad.md` §5
"Design rules and constraints" remainder — global constraints
(clearance/track/via and hole-to-hole/copper-to-edge/silk), net class
colours and visibility, teardrop settings (global, per net class, per
pad/via), tuning profile definitions (delay per unit length per
layer), via protection (tenting/covering/plugging/filling).

## Model

Settings live on the board design setup, all optional so old saves
stay valid:

- `NetClass.colour` (existing) + `NetClass.visible?: boolean`
  (absent = visible). Colour is a `#rrggbb` hex; junk normalises away.
- `BoardDesignSetup.designRules?: DesignRuleSettings`:
  - `teardrops`: global `{ enabled, pads, vias, lengthRatio,
    widthRatio, maxLengthMm, curved }`, `perNetClass` partial
    overrides keyed by class name, `perPad` / `perVia` boolean
    overrides keyed by `REF.pad` / via uuid.
  - `tuningProfiles`: `[{ name, netClasses, defaultDelayPsPerMm,
    layerDelayPsPerMm }]` — delay per unit length, per layer with a
    profile default for unlisted layers.
  - `viaProtection`: `{ front, back }` each
    `{ tenting, covering, plugging, filling }` booleans, plus
    `perNetClass` partial overrides keyed by class name.

## Engine (`packages/client/src/lib/kicad/design-rule-settings.ts`, pure)

- `normalizeDesignRuleSettings(raw)` — junk-tolerant: unknown keys
  dropped, ratios/delays clamped, caps on profile/override counts.
- `validateDesignRuleSettings(setup)` — duplicate tuning profile
  names, unknown net-class override keys, non-positive delays.
- `resolveNetDisplay(setup, net)` — net class colour + visibility
  for a net (membership/pattern resolution from board-setup).
- `resolveTeardropSettings(setup, net, target?)` — precedence
  per-pad/per-via override > per-net-class > global; returns the
  effective shape parameters plus which level decided.
- `teardropPlan(board, setup)` — every pad/via with a connected
  track end gets a teardrop polygon (tip along the track, width
  from the resolved ratio, length capped), honouring resolved
  on/off per target. Deterministic order.
- `resolveTuningProfile(setup, net)` + `netDelayPs(board, setup,
  net)` — per-layer track length × profile delay (layer value or
  profile default); no profile = stackup-free fallback delay stated
  in the result, never silently zero.
- `resolveViaProtection(setup, net)` — front/back protection with
  per-net-class overrides merged field-wise.
- `designRuleSettingsReport(board, setup)` — teardrop count/plan,
  per-net delay table, via protection counts, hidden net classes.

## Server (`kicad.setup.*`, auto-MCP)

- `designRulesCatalogue` — defaults, protection fields, fallback
  delay, limits.
- `designRulesResolve` — setup + net (+ optional pad/via target) →
  display, teardrop, tuning profile, via protection.
- `designRulesReport` — board + setup → full report above.
- `setupInput.designRules` + `netClasses[].visible` carry the data
  through every setup procedure; `validate` reports settings
  problems alongside setup problems.

## Panel

Board Setup section: constraint fields completed (via diameter/
drill, annular ring, silk clearance, text height/thickness join
clearance/track/edge/hole), net class rows gain a colour swatch
picker (palette + hex) and visibility toggle, and a **Design rule
settings** block edits teardrops (global toggles + ratios, per-class
enable), tuning profiles (add/remove, default + per-layer delay),
and via protection (front/back toggles, per-class override).
Strings EN/CS/SK under `kicadDesignRules.*`. No profile special
cases; ordinary panel content.

## Verification

- `.dev/tests/unit/kicad-design-rule-settings.test.ts`: normalisation
  junk/clamps, teardrop precedence + plan geometry, tuning delay
  maths per layer + fallback, via protection merge, net display,
  validation problems.
- `.dev/scripts/kicad-smoke.ts` slice-36 checks + MCP tool names.
- Biome clean on touched files; bun-build panel + server.
