# CAD accessibility & internationalisation — contract (Fusion parity §18 + §19 core, slice 17) <!-- req:cad-accessibility-i18n-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-accessibility-i18n-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §§18–19. §18 Accessibility
is complete; §19 is the locale foundation (number/date/plural
formatting, terminology, shortcut help, localised diagnostics).

## Model (persisted with the design document, no db:push) <!-- req:cad-accessibility-i18n-0003 -->

`CadDesign.accessibility?: CadAccessibilityState` <!-- req:cad-accessibility-i18n-0004 -->

<!-- req:cad-accessibility-i18n-0005 -->

```ts
interface CadAccessibilityState {
  prefs: {
    announce: boolean;            // screen-reader announcements on
    highContrastViewport: boolean;
    colourMap: 'viridis' | 'cividis' | 'monochrome';
    motion: 'system' | 'reduced' | 'full';
    largeTargets: boolean;        // 44px minimum in the CAD sidebar
    textScale: number;            // 1 | 1.125 | 1.25 (clamped 1..1.5)
  };
  designAltText: string;
  componentAltText: Record<string, string>; // instance id -> text
  renderAltText: Record<string, string>;    // gallery entry id -> text
}
```

Bounded zod in `packages/server/src/cad-input.ts` (`accessibilityInput`), so the <!-- req:cad-accessibility-i18n-0006 -->
state survives document save/load. Junk-tolerant normalisation in the
pure engine repairs unknown palettes/motion, clamps text scale, trims
and caps alt text, drops non-string record values.

## Pure engine —  <!-- req:cad-accessibility-i18n-0007 -->

No DOM; panel, server procedures and tests share it. Contrast maths, <!-- req:cad-accessibility-i18n-0008 -->
colour-blind palettes and the roving-list keyboard model are reused
from `packages/client/src/lib/music-accessibility.ts` (one implementation app-wide).

- State descriptors: every modelling state (fully/under-constrained, <!-- req:cad-accessibility-i18n-0009 -->
  redundant, conflicting, error, warning, suppressed, hidden, driven)
  carries icon name + pattern + EN/CS/SK text, so state is never
  colour-only.
- Sequential colour maps for simulation/draft/thickness: viridis, <!-- req:cad-accessibility-i18n-0010 -->
  cividis, monochrome luminance; sampled by interpolation, legend
  stops carry localised value labels.
- Viewport contrast check: WCAG ratios for edge/face/highlight vs <!-- req:cad-accessibility-i18n-0011 -->
  background (graphics ≥ 3:1, text ≥ 4.5:1) plus the high-contrast
  viewport palette the toggle applies.
- Announcements: feature created/deleted/suppressed, recompute <!-- req:cad-accessibility-i18n-0012 -->
  ok/error, solver state, selection — `{ politeness, text }` in
  EN/CS/SK, values intact.
- Accessible tree model: browser tree + timeline as flat treeitems <!-- req:cad-accessibility-i18n-0013 -->
  (level, position-in-set, state text) for `role="tree"` rendering
  with arrow/Home/End/Page/typeahead keyboard operation.
- Locale formatting: `Intl.NumberFormat` (decimal comma CS/SK, unit <!-- req:cad-accessibility-i18n-0014 -->
  symbols), `Intl.DateTimeFormat`, `Intl.PluralRules` counts
  (bodies/features/versions/components), dimension labels with units
  for assistive tech.
- Terminology catalogue EN/CS/SK (sketch/feature/joint/…), localised <!-- req:cad-accessibility-i18n-0015 -->
  keyboard-shortcut help with layout-independent key labels, and
  localised diagnostic messages with parameter values intact.
- Motion decision (system/reduced/full) and touch-target/text-scale <!-- req:cad-accessibility-i18n-0016 -->
  resolution from prefs + shell density/touch inputs.

## Server (auto-MCP, same API for agents) <!-- req:cad-accessibility-i18n-0017 -->

`cad.accessibilityCatalogue` (palettes, states, terminology, keyboard <!-- req:cad-accessibility-i18n-0018 -->
help, defaults), `cad.accessibilityNormalize`,
`cad.accessibilityTree` (design → treeitems),
`cad.accessibilityAnnounce` (event → announcement),
`cad.accessibilityFormat` (number/date/count/dimension in a locale),
`cad.accessibilityContrast` (viewport colour check).

## Panel <!-- req:cad-accessibility-i18n-0019 -->

Accessibility sidebar section (customisable like the rest): <!-- req:cad-accessibility-i18n-0020 -->
announce/high-contrast/large-targets toggles, colour-map picker with
labelled legend, motion select, text scale, design/component/render
alt-text editors, accessible tree (roving tabindex, typeahead),
keyboard reference, contrast readout. CadPanel gains polite +
assertive live regions fed by the announcement engine (feature count
changes, recompute errors), viewport `aria-label` carries the design
alt text, sidebar honours large targets + text scale. Section strings
in i18next EN/CS/SK (`cadA11y.*`); language switch is live (engine
formatting follows `i18n.language`, no design reload).

## Preserved contract detail (former plan: cad-accessibility-i18n.md; disposition: preserved) <!-- req:cad-accessibility-i18n-0021 -->

Contract detail from the former plan that the rows above do not carry <!-- req:cad-accessibility-i18n-0022 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### CAD accessibility & internationalisation (parity §18 + §19 core) <!-- req:cad-accessibility-i18n-0023 -->

Slice 17 contract. §18 Accessibility complete; §19 locale foundations <!-- req:cad-accessibility-i18n-0024 -->
(number/date/plural formatting, terminology, shortcut help, localised
diagnostics) that the remaining full-string translation builds on.

### Pure engine — `packages/client/src/lib/cad/accessibility.ts` <!-- req:cad-accessibility-i18n-0025 -->

from `plugins/music/functions/music-accessibility.ts` (one implementation app-wide). <!-- req:cad-accessibility-i18n-0026 -->

§19 full-string translation of every CAD surface, drawing title-block <!-- req:cad-accessibility-i18n-0027 -->
localisation, material/tool library name localisation and exported
report language remain open boxes; this slice lands the locale engine,
terminology and the section's own strings they build on.
