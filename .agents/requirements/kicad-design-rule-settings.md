# KiCad design-rule settings depth — slice 36 contract <!-- req:kicad-design-rule-settings-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:kicad-design-rule-settings-0002 -->

## Model <!-- req:kicad-design-rule-settings-0003 -->

Settings live on the board design setup, all optional so old saves <!-- req:kicad-design-rule-settings-0004 -->
stay valid:

- `NetClass.colour` (existing) + `NetClass.visible?: boolean` <!-- req:kicad-design-rule-settings-0005 -->
  (absent = visible). Colour is a `#rrggbb` hex; junk normalises away.
- `BoardDesignSetup.designRules?: DesignRuleSettings`: <!-- req:kicad-design-rule-settings-0006 -->
  - `teardrops`: global `{ enabled, pads, vias, lengthRatio, <!-- req:kicad-design-rule-settings-0007 -->
    widthRatio, maxLengthMm, curved }`, `perNetClass` partial
    overrides keyed by class name, `perPad` / `perVia` boolean
    overrides keyed by `REF.pad` / via uuid.
  - `tuningProfiles`: `[{ name, netClasses, defaultDelayPsPerMm, <!-- req:kicad-design-rule-settings-0008 -->
    layerDelayPsPerMm }]` — delay per unit length, per layer with a
    profile default for unlisted layers.
  - `viaProtection`: `{ front, back }` each <!-- req:kicad-design-rule-settings-0009 -->
    `{ tenting, covering, plugging, filling }` booleans, plus
    `perNetClass` partial overrides keyed by class name.

## Engine (`packages/client/src/lib/kicad/design-rule-settings.ts`, pure) <!-- req:kicad-design-rule-settings-0010 -->

- `normalizeDesignRuleSettings(raw)` — junk-tolerant: unknown keys <!-- req:kicad-design-rule-settings-0011 -->
  dropped, ratios/delays clamped, caps on profile/override counts.
- `validateDesignRuleSettings(setup)` — duplicate tuning profile <!-- req:kicad-design-rule-settings-0012 -->
  names, unknown net-class override keys, non-positive delays.
- `resolveNetDisplay(setup, net)` — net class colour + visibility <!-- req:kicad-design-rule-settings-0013 -->
  for a net (membership/pattern resolution from board-setup).
- `resolveTeardropSettings(setup, net, target?)` — precedence <!-- req:kicad-design-rule-settings-0014 -->
  per-pad/per-via override > per-net-class > global; returns the
  effective shape parameters plus which level decided.
- `teardropPlan(board, setup)` — every pad/via with a connected <!-- req:kicad-design-rule-settings-0015 -->
  track end gets a teardrop polygon (tip along the track, width
  from the resolved ratio, length capped), honouring resolved
  on/off per target. Deterministic order.
- `resolveTuningProfile(setup, net)` + `netDelayPs(board, setup, <!-- req:kicad-design-rule-settings-0016 -->
  net)` — per-layer track length × profile delay (layer value or
  profile default); no profile = stackup-free fallback delay stated
  in the result, never silently zero.
- `resolveViaProtection(setup, net)` — front/back protection with <!-- req:kicad-design-rule-settings-0017 -->
  per-net-class overrides merged field-wise.
- `designRuleSettingsReport(board, setup)` — teardrop count/plan, <!-- req:kicad-design-rule-settings-0018 -->
  per-net delay table, via protection counts, hidden net classes.

## Server (`kicad.setup.*`, auto-MCP) <!-- req:kicad-design-rule-settings-0019 -->

- `designRulesCatalogue` — defaults, protection fields, fallback <!-- req:kicad-design-rule-settings-0020 -->
  delay, limits.
- `designRulesResolve` — setup + net (+ optional pad/via target) → <!-- req:kicad-design-rule-settings-0021 -->
  display, teardrop, tuning profile, via protection.
- `designRulesReport` — board + setup → full report above. <!-- req:kicad-design-rule-settings-0022 -->
- `setupInput.designRules` + `netClasses[].visible` carry the data <!-- req:kicad-design-rule-settings-0023 -->
  through every setup procedure; `validate` reports settings
  problems alongside setup problems.

## Panel <!-- req:kicad-design-rule-settings-0024 -->

Board Setup section: constraint fields completed (via diameter/ <!-- req:kicad-design-rule-settings-0025 -->
drill, annular ring, silk clearance, text height/thickness join
clearance/track/edge/hole), net class rows gain a colour swatch
picker (palette + hex) and visibility toggle, and a **Design rule
settings** block edits teardrops (global toggles + ratios, per-class
enable), tuning profiles (add/remove, default + per-layer delay),
and via protection (front/back toggles, per-class override).
Strings EN/CS/SK under `kicadDesignRules.*`. No profile special
cases; ordinary panel content.

## Verification <!-- req:kicad-design-rule-settings-0026 -->

- `.dev/tests/unit/kicad-design-rule-settings.test.ts`: normalisation <!-- req:kicad-design-rule-settings-0027 -->
  junk/clamps, teardrop precedence + plan geometry, tuning delay
  maths per layer + fallback, via protection merge, net display,
  validation problems.
- `.dev/scripts/kicad-smoke.ts` slice-36 checks + MCP tool names. <!-- req:kicad-design-rule-settings-0028 -->
- Biome clean on touched files; bun-build panel + server. <!-- req:kicad-design-rule-settings-0029 -->
