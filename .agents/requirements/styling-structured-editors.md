# Styling: structured theme-var editors + where-used <!-- req:styling-structured-editors-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:styling-structured-editors-0002 -->

## Contract <!-- req:styling-structured-editors-0003 -->

Every registered theme variable (`packages/client/src/lib/theme-registry.ts`) is edited <!-- req:styling-structured-editors-0004 -->
in Settings → Theme through a structured control matched to its value
shape. Free text remains available for every variable behind a Raw
toggle, so no value the CSS accepts becomes inexpressible
(ultracustomizable rule). Defaults reproduce stock: opening an editor
and changing nothing writes nothing; structured edits serialise to the
same CSS value shapes the registry defaults already use.

### Classification (pure, `packages/client/src/lib/theme-var-editor/`) <!-- req:styling-structured-editors-0005 -->

`classifyThemeVar(variable)` derives the editor kind from the <!-- req:styling-structured-editors-0006 -->
registered type + name conventions only — general mechanism, no
profile branches:

- `shadow` — type `shadow` or name ends `-shadow`: layer list, each <!-- req:styling-structured-editors-0007 -->
  layer inset / x / y / blur / spread / colour; `none` and whole-value
  `var(--…)` references stay expressible (reference picker + Raw).
- `font-stack` — type `font`: ordered family list, add/remove/reorder, <!-- req:styling-structured-editors-0008 -->
  generic-family presets, live preview in the stack.
- `enum` — keyword vars by suffix: `-transform`/`-text-transform`, <!-- req:styling-structured-editors-0009 -->
  `-border-style`, `-align`/`-align-self`, `-display`, `-font-weight`.
  A current value outside the option list (e.g. a `var()` chain) is
  shown as-is and preserved until the user picks an option.
- `easing` — name contains `-ease-` or value is `cubic-bezier(…)`: <!-- req:styling-structured-editors-0010 -->
  preset curves + four numeric control points.
- `font-features` — `--font-feature-settings`: toggles for common <!-- req:styling-structured-editors-0011 -->
  OpenType features, serialised as `"liga" 1, …`; `normal` when empty.
- `filter` — name ends `-filter`: single-function filter <!-- req:styling-structured-editors-0012 -->
  (brightness/contrast/saturate/opacity/grayscale/sepia/invert/blur)
  with amount slider.
- `length-expression` — remaining `text` vars: number+unit, <!-- req:styling-structured-editors-0013 -->
  `var(--…[, fallback])` reference picker over registered vars,
  `calc(var(--…) * n)` multiplier, keyword (`none`/`normal`/…), with
  Raw fallback for anything else.
- `free-text` — anything unclassifiable keeps the text input. <!-- req:styling-structured-editors-0014 -->

Parse/serialise pairs are pure functions, one per file, unit-tested <!-- req:styling-structured-editors-0015 -->
for round-trip on every registry default of the relevant kinds.

### Where used <!-- req:styling-structured-editors-0016 -->

`.dev/scripts/theme-var-usage.ts` scans `packages/client/src/` (vendor dirs excluded) for <!-- req:styling-structured-editors-0017 -->
`var(--name)` consumptions and writes the generated index
`packages/client/src/lib/theme-var-usage-data.ts`: per variable, consumption counts by
area (top-level `packages/client/src/` segment or `packages/client/src/index.css`). A unit test
re-scans and fails when the index is stale, so it stays current;
regenerate with `bun .dev/scripts/theme-var-usage.ts`. The theme editor
row shows the total + areas in a tooltip, plus registry chaining:
variables whose defaults reference this one (`referencedBy`, derived
live from the registry). ThemeEditor is lazy-loaded, so the index
stays out of the initial bundle.

### Search <!-- req:styling-structured-editors-0018 -->

Existing search (label/name/group) gains diacritics folding via the <!-- req:styling-structured-editors-0019 -->
palette normaliser and matches the editor kind, so "shadow" / "font"
find every structured editor of that kind.

## Non-goals <!-- req:styling-structured-editors-0020 -->

- No new settings keys, no profile data changes, no server change. <!-- req:styling-structured-editors-0021 -->
- Colour/length/number editors already structured; untouched except <!-- req:styling-structured-editors-0022 -->
  where-used display.
