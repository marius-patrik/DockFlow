# CAD accessibility & internationalisation (parity §18 + §19 core)

Slice 17 contract. §18 Accessibility complete; §19 locale foundations
(number/date/plural formatting, terminology, shortcut help, localised
diagnostics) that the remaining full-string translation builds on.

## Model (persisted with the design document, no db:push)

`CadDesign.accessibility?: CadAccessibilityState`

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

Bounded zod in `packages/server/src/cad-input.ts` (`accessibilityInput`), so the
state survives document save/load. Junk-tolerant normalisation in the
pure engine repairs unknown palettes/motion, clamps text scale, trims
and caps alt text, drops non-string record values.

## Pure engine — `packages/client/src/lib/cad/accessibility.ts`

No DOM; panel, server procedures and tests share it. Contrast maths,
colour-blind palettes and the roving-list keyboard model are reused
from `plugins/music/functions/music-accessibility.ts` (one implementation app-wide).

- State descriptors: every modelling state (fully/under-constrained,
  redundant, conflicting, error, warning, suppressed, hidden, driven)
  carries icon name + pattern + EN/CS/SK text, so state is never
  colour-only.
- Sequential colour maps for simulation/draft/thickness: viridis,
  cividis, monochrome luminance; sampled by interpolation, legend
  stops carry localised value labels.
- Viewport contrast check: WCAG ratios for edge/face/highlight vs
  background (graphics ≥ 3:1, text ≥ 4.5:1) plus the high-contrast
  viewport palette the toggle applies.
- Announcements: feature created/deleted/suppressed, recompute
  ok/error, solver state, selection — `{ politeness, text }` in
  EN/CS/SK, values intact.
- Accessible tree model: browser tree + timeline as flat treeitems
  (level, position-in-set, state text) for `role="tree"` rendering
  with arrow/Home/End/Page/typeahead keyboard operation.
- Locale formatting: `Intl.NumberFormat` (decimal comma CS/SK, unit
  symbols), `Intl.DateTimeFormat`, `Intl.PluralRules` counts
  (bodies/features/versions/components), dimension labels with units
  for assistive tech.
- Terminology catalogue EN/CS/SK (sketch/feature/joint/…), localised
  keyboard-shortcut help with layout-independent key labels, and
  localised diagnostic messages with parameter values intact.
- Motion decision (system/reduced/full) and touch-target/text-scale
  resolution from prefs + shell density/touch inputs.

## Server (auto-MCP, same API for agents)

`cad.accessibilityCatalogue` (palettes, states, terminology, keyboard
help, defaults), `cad.accessibilityNormalize`,
`cad.accessibilityTree` (design → treeitems),
`cad.accessibilityAnnounce` (event → announcement),
`cad.accessibilityFormat` (number/date/count/dimension in a locale),
`cad.accessibilityContrast` (viewport colour check).

## Panel

New Accessibility sidebar section (customisable like the rest):
announce/high-contrast/large-targets toggles, colour-map picker with
labelled legend, motion select, text scale, design/component/render
alt-text editors, accessible tree (roving tabindex, typeahead),
keyboard reference, contrast readout. CadPanel gains polite +
assertive live regions fed by the announcement engine (feature count
changes, recompute errors), viewport `aria-label` carries the design
alt text, sidebar honours large targets + text scale. Section strings
in i18next EN/CS/SK (`cadA11y.*`); language switch is live (engine
formatting follows `i18n.language`, no design reload).

## Honest scope

§19 full-string translation of every CAD surface, drawing title-block
localisation, material/tool library name localisation and exported
report language remain open boxes; this slice lands the locale engine,
terminology and the section's own strings they build on.
